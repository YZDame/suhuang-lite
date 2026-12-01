import { homedir } from 'node:os';
import { join } from 'node:path';
import { BRIDGE_PORT, UI_PATH, createBridgeServer, createUiHandler } from './src/http.js';
import { openLocalState } from './src/local-state.js';
import { createLicense } from './src/license.js';
import { registerSkills } from './src/skills.js';
import {
  clearApiKey,
  describeModels,
  prepareGrader,
  saveApiKey,
} from './src/model.js';
import { PAPER_KEY, RequestError, RunController } from './src/run.js';
import { parseSpec } from './src/spec.js';

const MAX_SPEC_BYTES = 48 * 1024;

export const inject = ['connection', 'credentials'];

function selectedSpec({ specText, specName }) {
  if (typeof specText !== 'string' || !specText || Buffer.byteLength(specText) > MAX_SPEC_BYTES) {
    throw new RequestError(422, '请选择一份不超过 48 KiB 的 Markdown Spec。');
  }
  if (typeof specName !== 'string' || !/^[^/\\\x00-\x1f\x7f]{1,180}\.md$/i.test(specName)) {
    throw new RequestError(422, 'Spec 文件名应以 .md 结尾。');
  }
  try {
    return parseSpec(specText);
  } catch (error) {
    throw new RequestError(422, `Spec 校验失败。${error.message}`);
  }
}

function summarizeSpec(spec, specName) {
  return {
    specName,
    id: spec.id,
    subject: spec.subject,
    type: spec.type,
    ...(spec.type === 'fill_blank' ? { blankMode: spec.blankMode ?? 'points' } : {}),
    maxScore: spec.maxScore,
    scoreStep: spec.scoreStep,
    blankCount: Array.isArray(spec.blanks) ? spec.blanks.length : 0,
    blanks: Array.isArray(spec.blanks) ? spec.blanks.map(blank => ({ id: blank.id, maxScore: blank.maxScore })) : [],
  };
}

export function createRuntime({ directory, credentials, account = () => undefined, fetchImpl, retryDelayMs }) {
  const state = openLocalState(directory);
  const license = createLicense({ credentials, fetchImpl });
  const controller = new RunController(state);
  const bridge = createBridgeServer({ handler: body => controller.handleBridge(body) });
  let listenerError = null;
  let disposed = false;
  let startVersion = 0;
  let updatingApi = false;
  bridge.on('error', error => {
    listenerError = error.code === 'EADDRINUSE'
      ? 'Chrome 桥端口 17647 已被占用。请只在一个本机 Harness 实例启用苏黄共阅。'
      : '无法监听 Chrome 桥端口。';
  });

  function savedSpecSummary() {
    const last = state.getLastSpec();
    if (!last) return null;
    try {
      return summarizeSpec(selectedSpec(last), last.specName);
    } catch {
      return null;
    }
  }

  async function status(selection) {
    const models = await describeModels({ credentials, account: account(), selection });
    const licenseState = await license.view();
    return {
      ...controller.status(),
      bridgeListening: bridge.listening,
      bridgePort: BRIDGE_PORT,
      bridgeError: listenerError,
      settings: state.getSettings(),
      customApi: state.getCustomApiConfig(),
      savedSpec: savedSpecSummary(),
      ...models,
      license: licenseState,
    };
  }

  const ui = createUiHandler(async body => {
    if (disposed) throw new RequestError(503, '阅卷插件已经停止。');
    const selection = body.harnessSelection;
    switch (body.action) {
      case 'status':
        return status(selection);
      case 'preview':
        return controller.preview();
      case 'select-spec': {
        if (controller.status().active) throw new RequestError(409, '请先停止阅卷再更换评分细则。');
        const spec = selectedSpec(body);
        state.saveLastSpec({ specName: body.specName, specText: body.specText });
        return {
          ...await status(selection),
          savedSpec: summarizeSpec(spec, body.specName),
        };
      }
      case 'claims':
        return { claims: state.listClaims(20) };
      case 'release-claim': {
        if (controller.status().active) throw new RequestError(409, '请先停止阅卷再解除提交标记。');
        if (typeof body.paperKey !== 'string' || !PAPER_KEY.test(body.paperKey)) {
          throw new RequestError(422, '答卷提交标记格式无效。');
        }
        const released = state.releaseClaim(body.paperKey);
        controller.clearBlockedPaperKey(body.paperKey);
        return {
          ...await status(selection),
          released,
          claims: state.listClaims(20),
        };
      }
      case 'save-settings': {
        if (controller.status().active) throw new RequestError(409, '请先停止阅卷再修改阅卷设置。');
        try {
          state.saveSettings(body.settings);
          startVersion += 1;
        } catch (error) {
          throw new RequestError(422, error.message);
        }
        return status(selection);
      }
      case 'save-key':
      case 'clear-key':
      case 'save-custom-api': {
        if (controller.status().active) throw new RequestError(409, '请先停止阅卷再修改自定义 API 设置。');
        if (updatingApi) throw new RequestError(409, '正在保存 API 配置，请稍后重试。');
        updatingApi = true;
        startVersion += 1;
        try {
          if (body.action === 'clear-key') {
            await clearApiKey(credentials);
          } else if (body.action === 'save-key') {
            await saveApiKey(credentials, body.key, state.getCustomApiConfig().baseUrl);
          } else {
            let config;
            try {
              config = state.normalizeCustomApiConfig(body);
            } catch (error) {
              throw new RequestError(422, error.message);
            }
            if (body.key != null && (typeof body.key !== 'string' || body.key.trim())) {
              await saveApiKey(credentials, body.key, config.baseUrl);
            } else if (Object.hasOwn(body, 'baseUrl')) {
              const currentUrl = new URL(state.getCustomApiConfig().baseUrl);
              if (new URL(config.baseUrl).origin !== currentUrl.origin && (await describeModels({ credentials })).apiKeySet) {
                throw new RequestError(422, '更换 API 服务地址时，请填写新地址对应的 API Key，或先移除已保存的密钥。');
              }
            }
            state.saveCustomApiConfig(config);
          }
        } finally {
          updatingApi = false;
        }
        return status(selection);
      }
      case 'license-activate':
      case 'license-clear':
        if (controller.status().active) throw new RequestError(409, '请先停止阅卷再更改激活状态。');
        startVersion += 1;
        if (body.action === 'license-activate') await license.activate(body.code);
        else await license.clear();
        return status(selection);
      case 'license-refresh':
        await license.refresh();
        return status(selection);
      case 'stats':
        return { format: 'suhuang-lite-stats-v1', runs: state.listRunStats() };
      case 'start': {
        if (!bridge.listening) throw new RequestError(503, listenerError ?? 'Chrome 桥尚未启动。');
        if (controller.status().active) throw new RequestError(409, '已有一轮阅卷正在运行。');
        if (updatingApi) throw new RequestError(409, '正在保存 API 配置，请稍后再启动阅卷。');
        const version = ++startVersion;
        const specInput = (body.specText == null && body.specName == null)
          ? (state.getLastSpec() ?? body)
          : body;
        const spec = selectedSpec(specInput);
        state.saveLastSpec({ specName: specInput.specName, specText: specInput.specText });
        const settings = state.getSettings();
        const mode = body.mode ?? settings.defaultMode ?? 'harness';
        if (mode === 'official') throw new RequestError(403, 'API 按量计费暂未开通。');
        await license.authorize();
        const grade = await prepareGrader({
          credentials,
          account: account(),
          mode,
          selection,
          customApi: state.getCustomApiConfig(),
          fetchImpl,
          retryDelayMs,
        });
        if (disposed || version !== startVersion) throw new RequestError(409, '这次启动已取消。');
        controller.start({
          spec,
          specName: specInput.specName,
          grade,
          confidenceOverride: settings.confidenceOverride,
          keepFlaggedPreview: settings.keepFlaggedPreview,
          activeModel: grade.model ?? null,
        });
        return status(selection);
      }
      case 'stop':
        startVersion += 1;
        controller.stop();
        return status(selection);
      default:
        throw new RequestError(400, '未知的面板操作。');
    }
  });

  return {
    bridge,
    ui,
    listen: () => bridge.listen(BRIDGE_PORT, '127.0.0.1'),
    close: async () => {
      if (disposed) return;
      disposed = true;
      controller.dispose();
      const closing = new Promise(resolve => bridge.close(() => resolve()));
      bridge.closeAllConnections();
      await closing;
      state.close();
    },
  };
}

export function apply(ctx) {
  ctx.inject(['skills'], registerSkills);
  let llmServices;
  let defaultModelService;
  let deepseekAccountService;
  ctx.inject(['llm', 'attachments'], llmCtx => {
    llmServices = { llm: llmCtx.llm, attachments: llmCtx.attachments };
    llmCtx.effect(() => () => { llmServices = undefined; }, 'suhuang-lite llm services');
  });
  ctx.inject(['agentDefaultModel'], modelCtx => {
    defaultModelService = modelCtx.agentDefaultModel;
    modelCtx.effect(() => () => { defaultModelService = undefined; }, 'suhuang-lite default model');
  });
  ctx.inject(['deepseekAccount'], accCtx => {
    deepseekAccountService = accCtx.deepseekAccount;
    accCtx.effect(() => () => { deepseekAccountService = undefined; }, 'suhuang-lite deepseek account');
  });
  ctx.effect(() => {
    const runtime = createRuntime({
      directory: join(homedir(), '.suhuang-lite'),
      credentials: ctx.credentials,
      account: () => (llmServices
        ? {
            ...llmServices,
            getDefaultModel: () => defaultModelService?.currentSelection?.(),
            deepseekAccount: deepseekAccountService,
          }
        : undefined),
    });
    try {
      const unregister = ctx.connection.fetch.register({
        path: UI_PATH,
        methods: ['POST'],
        requestBody: 'streaming',
        fetch: runtime.ui,
      });
      runtime.listen();
      return async () => {
        await unregister();
        await runtime.close();
      };
    } catch (error) {
      void runtime.close();
      throw error;
    }
  }, 'suhuang-lite local grading');
}
