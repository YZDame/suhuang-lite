import { setTimeout as delay } from 'node:timers/promises';
import { RequestError } from './run.js';
import { buildGradingPrompt, parseGradeDecision } from './spec.js';

const MODEL = 'deepseek-flash';
const ACCOUNT_PROVIDER = 'deepseek-account';
const OFFICIAL_API = 'https://api.deepseek.com/chat/completions';
const CREDENTIAL = 'dsh-suhuang-lite/deepseek-api';
const MAX_TOKENS = 2500;
const EXPANDED_MAX_TOKENS = 6000;
const RETRY_DELAY_MS = 1_000;
const TIMEOUT_MS = 75_000;
const NON_RETRYABLE_ACCOUNT_CODES = new Set([
  'ACCOUNT_SIGN_IN_REQUIRED',
  'ACCOUNT_TOKEN_INVALID',
  'ACCOUNT_QUOTA',
  'QUOTA',
  'CLIENT_UPGRADE_REQUIRED',
]);

const apiErrors = {
  401: 'DeepSeek API Key 无效或已失效。',
  402: 'DeepSeek 账户余额或模型额度不足。',
  403: '该 DeepSeek 账户无权调用 DeepSeek Flash。',
  429: 'DeepSeek 请求被限流，请稍后重新启动。',
};

function accountError(code) {
  if (['ACCOUNT_SIGN_IN_REQUIRED', 'ACCOUNT_TOKEN_INVALID'].includes(code)) {
    return new RequestError(422, '请在 DeepSeek Harness 中重新登录 DeepSeek 账户。');
  }
  if (['ACCOUNT_QUOTA', 'QUOTA'].includes(code)) return new RequestError(422, 'Harness 的 DeepSeek 账户额度不足。');
  if (code === 'RATE_LIMIT') return new RequestError(429, 'DeepSeek 请求被限流，请稍后重新启动。');
  if (code === 'CLIENT_UPGRADE_REQUIRED') return new RequestError(422, '请升级 DeepSeek Harness 后再使用账户模型。');
  return new RequestError(502, 'Harness 的 DeepSeek Flash 调用未完成。请检查账户和可用模型。');
}

export async function describeModels({ credentials, account }) {
  const api = await credentials.describeRecord(CREDENTIAL);
  let accountStatus = 'unavailable';
  if (account) {
    try {
      const providers = account.llm.listProviders();
      if (providers.some(provider => provider.id === ACCOUNT_PROVIDER)) {
        accountStatus = (await account.deepseekAccount.getState()).status === 'credential-stored' ? 'ready' : 'signed-out';
      }
    } catch {
      // An unavailable account route leaves the standalone API option usable.
    }
  }
  return { apiKeySet: api.configured, accountStatus };
}

export async function saveApiKey(credentials, value) {
  const key = typeof value === 'string' ? value.trim() : '';
  if (!/^[!-~]{12,512}$/.test(key)) throw new RequestError(422, '请输入有效的 DeepSeek API Key。');
  await credentials.modifyRecord(CREDENTIAL, async () => ({ kind: 'grant', payload: { key } }));
}

export async function clearApiKey(credentials) {
  await credentials.deleteRecord(CREDENTIAL);
}

function isTransientStatus(status) {
  return status === 429 || (status >= 500 && status < 600);
}

async function waitBeforeRetry(ms, signal) {
  signal.throwIfAborted();
  if (ms > 0) await delay(ms, undefined, { signal });
}

async function gradeWithApi(credentials, prompt, image, signal, fetchImpl, retryDelayMs) {
  const record = await credentials.readRecord(CREDENTIAL);
  const key = record?.kind === 'grant' ? record.payload?.key : undefined;
  if (typeof key !== 'string' || !key) throw new RequestError(422, '请先保存自己的 DeepSeek API Key。');

  let maxTokens = MAX_TOKENS;
  let transientRetries = 0;
  let lengthExpanded = false;

  while (true) {
    signal.throwIfAborted();
    let result;
    try {
      const response = await fetchImpl(OFFICIAL_API, {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: MODEL,
          thinking: { type: 'disabled' },
          response_format: { type: 'json_object' },
          temperature: 0,
          max_tokens: maxTokens,
          messages: [{ role: 'user', content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: image.dataUrl } },
          ] }],
        }),
      });
      if (!response.ok) {
        const status = response.status;
        await response.body?.cancel?.().catch(() => {});
        if (isTransientStatus(status) && transientRetries < 1 && !signal.aborted) {
          transientRetries += 1;
          await waitBeforeRetry(retryDelayMs, signal);
          continue;
        }
        throw new RequestError(502, apiErrors[status] ?? `DeepSeek API 请求失败（HTTP ${status}）。`);
      }
      result = await response.json();
    } catch (error) {
      if (error instanceof RequestError || signal.aborted) throw error;
      if (transientRetries < 1) {
        transientRetries += 1;
        await waitBeforeRetry(retryDelayMs, signal);
        continue;
      }
      throw error;
    }

    const choice = result?.choices?.[0];
    if (choice?.finish_reason === 'length' && !lengthExpanded && !signal.aborted) {
      lengthExpanded = true;
      maxTokens = EXPANDED_MAX_TOKENS;
      continue;
    }
    if (choice?.finish_reason !== 'stop') throw new RequestError(502, 'DeepSeek API 未返回完整的评分结果。');
    return choice.message?.content;
  }
}

async function gradeWithAccount(account, prompt, image, signal, retryDelayMs) {
  let maxTokens = MAX_TOKENS;
  let transientRetries = 0;
  let lengthExpanded = false;
  let attachment = null;

  while (true) {
    signal.throwIfAborted();
    try {
      const call = await account.llm.prepareCall({
        provider: ACCOUNT_PROVIDER,
        model: MODEL,
        maxTokens,
        reasoningEffort: 'off',
      }, signal);
      if (!call.inputModalities?.includes('image')) {
        throw new RequestError(422, '此 Harness 账户的 DeepSeek Flash 路由未提供图片输入。');
      }
      signal.throwIfAborted();
      if (!attachment) {
        attachment = await account.attachments.saveImage({
          data: image.bytes,
          mediaType: image.mediaType,
          name: 'suhuang-lite-answer',
        });
        signal.throwIfAborted();
      }
      const blocks = new Map();
      let finishKind = null;
      let finishCode = null;
      for await (const chunk of call.stream({
        ...call.config,
        signal,
        messages: [{ role: 'user', content: [
          { type: 'text', text: prompt },
          { type: 'image', attachment },
        ] }],
      })) {
        if (chunk.type === 'block-end' && chunk.block.type === 'text') blocks.set(chunk.index, chunk.block.text);
        if (chunk.type === 'finish') {
          finishKind = chunk.reason?.kind ?? null;
          finishCode = chunk.reason?.failure?.code ?? null;
          break;
        }
      }
      if (finishKind === 'stop') {
        return [...blocks.entries()].sort(([left], [right]) => left - right).map(([, text]) => text).join('');
      }
      if (finishKind === 'length' || finishKind === 'max-tokens') {
        if (!lengthExpanded && !signal.aborted) {
          lengthExpanded = true;
          maxTokens = EXPANDED_MAX_TOKENS;
          continue;
        }
        throw accountError(finishCode);
      }
      if ((finishKind === null || finishKind === 'error' || finishCode === 'RATE_LIMIT')
        && !NON_RETRYABLE_ACCOUNT_CODES.has(finishCode)
        && transientRetries < 1
        && !signal.aborted) {
        transientRetries += 1;
        await waitBeforeRetry(retryDelayMs, signal);
        continue;
      }
      throw accountError(finishCode);
    } catch (error) {
      if (error instanceof RequestError || signal.aborted) throw error;
      const code = error?.code;
      if (!NON_RETRYABLE_ACCOUNT_CODES.has(code) && transientRetries < 1 && !signal.aborted) {
        transientRetries += 1;
        await waitBeforeRetry(retryDelayMs, signal);
        continue;
      }
      throw accountError(code);
    }
  }
}

export async function prepareGrader({ credentials, account, mode, fetchImpl = fetch, retryDelayMs = RETRY_DELAY_MS }) {
  const models = await describeModels({ credentials, account });
  if (mode === 'api' && !models.apiKeySet) throw new RequestError(422, '请先保存自己的 DeepSeek API Key。');
  if (mode === 'harness' && models.accountStatus !== 'ready') {
    throw new RequestError(422, '请先在 Harness 登录 DeepSeek 账户，并确认账户模型可用。');
  }
  if (mode !== 'api' && mode !== 'harness') throw new RequestError(400, '请选择模型连接方式。');

  return async ({ spec, image, signal }) => {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
    const prompt = buildGradingPrompt(spec);
    let text;
    try {
      text = mode === 'harness'
        ? await gradeWithAccount(account, prompt, image, deadline, retryDelayMs)
        : await gradeWithApi(credentials, prompt, image, deadline, fetchImpl, retryDelayMs);
    } catch (error) {
      if (deadline.aborted && !signal.aborted) throw new RequestError(504, 'DeepSeek Flash 评分超时。');
      if (error instanceof RequestError || signal.aborted) throw error;
      throw new RequestError(502, '无法从 DeepSeek API 读取评分结果，请检查网络和账户。');
    }
    try {
      return parseGradeDecision(text, spec);
    } catch {
      throw new RequestError(422, 'DeepSeek Flash 的评分结构或分值不符合 Spec。');
    }
  };
}
