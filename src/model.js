import { setTimeout as delay } from 'node:timers/promises';
import { GradeDecisionError, RequestError } from './run.js';
import { buildGradingPrompt, parseGradeDecision } from './spec.js';

const API_MODEL = 'deepseek-flash';
const ACCOUNT_PROVIDER = 'deepseek-account';
const DEEPSEEK_API_ORIGIN = 'https://api.deepseek.com';
const CREDENTIAL = 'dsh-suhuang-lite/deepseek-api';
const MAX_TOKENS = 4000;
const EXPANDED_MAX_TOKENS = 8000;
const RETRY_DELAY_MS = 1_000;
const TIMEOUT_MS = 75_000;
const NON_RETRYABLE_ACCOUNT_CODES = new Set([
  'ACCOUNT_SIGN_IN_REQUIRED',
  'ACCOUNT_TOKEN_INVALID',
  'ACCOUNT_QUOTA',
  'QUOTA',
  'CLIENT_UPGRADE_REQUIRED',
  'UNSUPPORTED_REASONING_EFFORT',
  'INVALID_PREPARED_CALL',
]);

const apiErrors = {
  401: 'API Key 无效或已失效。',
  402: 'API 账户余额或模型额度不足。',
  403: '当前 API Key 无权调用所选模型。',
  429: 'API 请求被限流，请稍后重新启动。',
};

function accountError(code, target) {
  const modelName = target?.model ?? API_MODEL;
  if (['ACCOUNT_SIGN_IN_REQUIRED', 'ACCOUNT_TOKEN_INVALID'].includes(code)) {
    return new RequestError(422, '请在 DeepSeek Harness 中重新登录账户或检查模型凭据。');
  }
  if (['ACCOUNT_QUOTA', 'QUOTA'].includes(code)) {
    return new RequestError(422, `Harness 账户或模型（${modelName}）额度不足。`);
  }
  if (code === 'RATE_LIMIT') return new RequestError(429, '模型请求被限流，请稍后重新启动。');
  if (code === 'CLIENT_UPGRADE_REQUIRED') return new RequestError(422, '请升级 DeepSeek Harness 后再使用账户模型。');
  if (code === 'UNSUPPORTED_REASONING_EFFORT') {
    return new RequestError(422, `当前 Harness 模型（${modelName}）不支持所请求的推理强度。`);
  }
  return new RequestError(502, `Harness 模型（${modelName}）调用未完成。请检查当前模型与账户状态。`);
}

export function normalizeHarnessSelection(selection) {
  if (!selection || typeof selection !== 'object' || Array.isArray(selection)) return null;
  const provider = typeof selection.provider === 'string' ? selection.provider.trim() : '';
  const model = typeof selection.model === 'string' ? selection.model.trim() : '';
  if (!/^[a-zA-Z0-9._:@/-]{1,128}$/.test(provider)) return null;
  if (!model || model.length > 256 || /[\u0000-\u001F\u007F]/.test(model)) return null;
  const rawEffort = selection.reasoningEffort;
  if (typeof rawEffort === 'string') {
    const reasoningEffort = rawEffort.trim();
    if (reasoningEffort && reasoningEffort.length <= 64 && !/[\u0000-\u001F\u007F]/.test(reasoningEffort)) {
      return { provider, model, reasoningEffort };
    }
  }
  return { provider, model };
}

export function resolveHarnessTarget(account, selection) {
  if (!account?.llm) return null;
  let providers = [];
  try {
    const listed = account.llm.listProviders();
    if (Array.isArray(listed)) providers = listed;
  } catch {
    return null;
  }
  let raw = normalizeHarnessSelection(selection);
  let source = 'session';
  if (!raw) {
    let defaultSel = null;
    try {
      defaultSel = account.getDefaultModel?.() ?? null;
    } catch {
      defaultSel = null;
    }
    raw = normalizeHarnessSelection(defaultSel);
    source = 'default';
  }
  if (!raw) {
    if (!providers.some(provider => provider?.id === ACCOUNT_PROVIDER)) return null;
    raw = { provider: ACCOUNT_PROVIDER, model: API_MODEL };
    source = 'fallback';
  }
  const providerInfo = providers.find(provider => provider?.id === raw.provider);
  return {
    ...raw,
    source,
    providerName: providerInfo?.name ?? providerInfo?.label ?? raw.provider,
    available: Boolean(providerInfo),
  };
}

export async function describeModels({ credentials, account, selection }) {
  const api = await credentials.describeRecord(CREDENTIAL);
  const target = resolveHarnessTarget(account, selection);
  let accountStatus = 'unavailable';
  if (target?.available) {
    try {
      if (target.provider === ACCOUNT_PROVIDER && account?.deepseekAccount) {
        accountStatus = (await account.deepseekAccount.getState()).status === 'credential-stored' ? 'ready' : 'signed-out';
      } else {
        accountStatus = 'ready';
      }
    } catch {
      // An unavailable account route leaves the standalone API option usable.
    }
  }
  return {
    apiKeySet: api.configured,
    accountStatus,
    harnessModel: target,
  };
}

export async function saveApiKey(credentials, value, baseUrl = DEEPSEEK_API_ORIGIN) {
  const key = typeof value === 'string' ? value.trim() : '';
  if (!/^[!-~]{12,512}$/.test(key)) throw new RequestError(422, '请输入有效的 API Key。');
  const origin = new URL(resolveChatCompletionsUrl(baseUrl)).origin;
  await credentials.modifyRecord(CREDENTIAL, async () => ({ kind: 'grant', payload: { key, origin } }));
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

export function resolveChatCompletionsUrl(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl?.trim() || DEEPSEEK_API_ORIGIN);
  } catch {
    throw new RequestError(422, '请输入有效的自定义 API Base URL。');
  }
  const path = url.pathname.replace(/\/+$/, '');
  const basePath = path || (url.origin === DEEPSEEK_API_ORIGIN ? '' : '/v1');
  url.pathname = path.endsWith('/chat/completions') ? path : `${basePath}/chat/completions`;
  url.hash = '';
  return url.href;
}

async function gradeWithApi(key, prompt, image, signal, fetchImpl, retryDelayMs, requestState, { endpoint, apiModel }) {
  const isDeepSeek = new URL(endpoint).origin === DEEPSEEK_API_ORIGIN;

  while (true) {
    signal.throwIfAborted();
    let result;
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: apiModel,
          ...(isDeepSeek ? { thinking: { type: 'disabled' }, response_format: { type: 'json_object' } } : {}),
          temperature: 0,
          max_tokens: requestState.maxTokens,
          messages: [{ role: 'user', content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: image.dataUrl } },
          ] }],
        }),
      });
      if (!response.ok) {
        const status = response.status;
        await response.body?.cancel?.().catch(() => {});
        if (isTransientStatus(status) && !requestState.transientRetried && !signal.aborted) {
          requestState.transientRetried = true;
          await waitBeforeRetry(retryDelayMs, signal);
          continue;
        }
        throw new RequestError(502, apiErrors[status] ?? `模型 API 请求失败（HTTP ${status}）。`);
      }
      result = await response.json();
    } catch (error) {
      if (error instanceof RequestError || signal.aborted || requestState.transientRetried) throw error;
      requestState.transientRetried = true;
      await waitBeforeRetry(retryDelayMs, signal);
      continue;
    }

    const choice = result?.choices?.[0];
    if (choice?.finish_reason === 'length' && requestState.maxTokens === MAX_TOKENS && !signal.aborted) {
      requestState.maxTokens = EXPANDED_MAX_TOKENS;
      continue;
    }
    if (choice?.finish_reason !== 'stop') throw new RequestError(502, '模型 API 未返回完整的评分结果。');
    return choice.message?.content;
  }
}

function reconcileReasoningEffort(controls, modelInfo) {
  const next = { ...controls };
  const reasoning = modelInfo?.reasoning;
  if (!reasoning) {
    delete next.reasoningEffort;
  } else if (next.reasoningEffort !== undefined) {
    const supported = Array.isArray(reasoning.efforts)
      && reasoning.efforts.some(effort => effort.id === next.reasoningEffort);
    if (!supported) {
      if (reasoning.defaultEffort !== undefined) next.reasoningEffort = reasoning.defaultEffort;
      else delete next.reasoningEffort;
    }
  }
  return next;
}

async function gradeWithAccount(account, prompt, image, signal, target, retryDelayMs, requestState) {
  while (true) {
    signal.throwIfAborted();
    try {
      const callConfig = {
        provider: target.provider,
        model: target.model,
        maxTokens: requestState.maxTokens,
      };
      if (target.reasoningEffort !== undefined) {
        callConfig.reasoningEffort = target.reasoningEffort;
      } else if (target.source === 'fallback' && target.provider === ACCOUNT_PROVIDER && target.model === API_MODEL) {
        callConfig.reasoningEffort = 'off';
      }

      const call = await account.llm.prepareCall(callConfig, signal, reconcileReasoningEffort);
      if (Array.isArray(call.inputModalities) && !call.inputModalities.includes('image')) {
        throw new RequestError(422, `当前 Harness 模型（${target.model}）未提供图片输入能力。请在 Harness 切换支持视觉的模型或改用自填 API Key。`);
      }
      signal.throwIfAborted();
      if (!requestState.attachment) {
        requestState.attachment = await account.attachments.saveImage({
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
          { type: 'image', attachment: requestState.attachment },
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
        if (requestState.maxTokens === MAX_TOKENS && !signal.aborted) {
          requestState.maxTokens = EXPANDED_MAX_TOKENS;
          continue;
        }
        throw accountError(finishCode, target);
      }
      if ((finishKind === null || finishKind === 'error' || finishCode === 'RATE_LIMIT')
        && !NON_RETRYABLE_ACCOUNT_CODES.has(finishCode)
        && !requestState.transientRetried
        && !signal.aborted) {
        requestState.transientRetried = true;
        await waitBeforeRetry(retryDelayMs, signal);
        continue;
      }
      throw accountError(finishCode, target);
    } catch (error) {
      if (error instanceof RequestError || signal.aborted) throw error;
      const code = error?.code;
      if (!NON_RETRYABLE_ACCOUNT_CODES.has(code) && !requestState.transientRetried) {
        requestState.transientRetried = true;
        await waitBeforeRetry(retryDelayMs, signal);
        continue;
      }
      throw accountError(code, target);
    }
  }
}

export async function prepareGrader({
  credentials,
  account,
  mode = 'harness',
  selection,
  customApi,
  fetchImpl = fetch,
  retryDelayMs = RETRY_DELAY_MS,
}) {
  if (mode !== 'api' && mode !== 'harness') {
    throw new RequestError(400, '请选择模型连接方式。');
  }
  let target;
  let key;
  let customEndpoint;
  if (mode === 'api') {
    customEndpoint = resolveChatCompletionsUrl(customApi?.baseUrl);
    const record = await credentials.readRecord(CREDENTIAL);
    const payload = record?.kind === 'grant' ? record.payload : undefined;
    key = payload?.key;
    if (typeof key !== 'string' || !key) throw new RequestError(422, '请先保存自己的 API Key。');
    if (payload.origin && payload.origin !== new URL(customEndpoint).origin) {
      throw new RequestError(422, '请为当前自定义 API 服务地址保存对应的 API Key。');
    }
  } else {
    const models = await describeModels({ credentials, account, selection });
    target = models.harnessModel;
    if (!target || !target.available) {
      throw new RequestError(422, '当前 Harness 没有可用的模型通道，请先在 Harness 中配置默认模型或登录账户。');
    }
    if (models.accountStatus === 'signed-out') {
      throw new RequestError(422, '请先在 DeepSeek Harness 登录 DeepSeek 账户。');
    }
    if (models.accountStatus !== 'ready') {
      throw new RequestError(422, '请先在 Harness 配置并启用当前模型，或切换为自填 API Key。');
    }
  }

  const customModel = typeof customApi?.model === 'string' && customApi.model.trim()
    ? customApi.model.trim()
    : API_MODEL;

  const activeModel = mode === 'harness'
    ? {
        mode: 'harness',
        provider: target.provider,
        providerName: target.providerName,
        model: target.model,
        source: target.source,
        ...(target.reasoningEffort ? { reasoningEffort: target.reasoningEffort } : {}),
      }
    : {
          mode: 'api',
          provider: 'deepseek-api',
          providerName: 'Custom API',
          model: customModel,
          baseUrl: customApi?.baseUrl || 'https://api.deepseek.com',
          source: 'api-key',
        };
  const modelLabel = activeModel.model;

  const grade = async ({ spec, image, signal }) => {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
    const prompt = buildGradingPrompt(spec);
    const requestState = { maxTokens: MAX_TOKENS, transientRetried: false, attachment: null };
    const retryPrompt = spec.type === 'fill_blank' && spec.blankMode === 'binary'
      ? `${prompt}\n\n上次结果未通过格式校验。请重新阅读同一答卷，严格按指定 binary-v1 JSON 结构逐空输出 verdict，不输出任何分数，只使用图中可见的作答证据。`
      : `${prompt}\n\n上次结果未通过格式或分值校验。请重新阅读同一答卷，严格按指定 JSON 结构评分，只使用图中可见的作答证据。`;
    for (const requestPrompt of [prompt, retryPrompt]) {
      let text;
      try {
        deadline.throwIfAborted();
        text = mode === 'harness'
          ? await gradeWithAccount(account, requestPrompt, image, deadline, target, retryDelayMs, requestState)
          : await gradeWithApi(key, requestPrompt, image, deadline, fetchImpl, retryDelayMs, requestState, {
              endpoint: customEndpoint,
              apiModel: customModel,
            });
        deadline.throwIfAborted();
      } catch (error) {
        if (deadline.aborted && !signal.aborted) throw new RequestError(504, `模型（${modelLabel}）评分超时。`);
        if (error instanceof RequestError || signal.aborted) throw error;
        throw new RequestError(502, `无法从模型（${modelLabel}）读取评分结果，请检查网络与模型配置。`);
      }
      try {
        return parseGradeDecision(text, spec);
      } catch {
        // A fresh request can recover from bad JSON without changing the model's scores.
      }
    }
    throw new GradeDecisionError(`模型（${modelLabel}）连续两次评分结构或分值不符合 Spec，请人工核对当前答卷。`);
  };
  grade.model = activeModel;
  return grade;
}
