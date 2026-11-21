import { homedir } from 'node:os';
import { join } from 'node:path';
import { BRIDGE_PORT, UI_PATH, createBridgeServer, createUiHandler } from './src/http.js';
import { openLocalState } from './src/local-state.js';
import { clearApiKey, describeModels, prepareGrader, saveApiKey } from './src/model.js';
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

export function createRuntime({ directory, credentials, account = () => undefined, fetchImpl, retryDelayMs }) {
  const state = openLocalState(directory);
  const controller = new RunController(state);
  const bridge = createBridgeServer({ token: state.token, handler: body => controller.handleBridge(body) });
  let listenerError = null;
  let disposed = false;
  let startVersion = 0;
  bridge.on('error', error => {
    listenerError = error.code === 'EADDRINUSE'
      ? 'Chrome 桥端口 17647 已被占用。请只在一个本机 Harness 实例启用苏黄共阅轻量版。'
      : '无法监听 Chrome 桥端口。';
  });

  async function status() {
    return {
      ...controller.status(),
      bridgeListening: bridge.listening,
      bridgeError: listenerError,
      ...await describeModels({ credentials, account: account() }),
    };
  }

  const ui = createUiHandler(async body => {
    if (disposed) throw new RequestError(503, '阅卷插件已经停止。');
    switch (body.action) {
      case 'status':
        return status();
      case 'pair':
        return { token: state.token };
      case 'preview':
        return controller.preview();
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
          ...await status(),
          released,
          claims: state.listClaims(20),
        };
      }
      case 'save-key':
        if (controller.status().active) throw new RequestError(409, '请先停止阅卷再更改 API Key。');
        await saveApiKey(credentials, body.key);
        return status();
      case 'clear-key':
        if (controller.status().active) throw new RequestError(409, '请先停止阅卷再更改 API Key。');
        await clearApiKey(credentials);
        return status();
      case 'start': {
        if (!bridge.listening) throw new RequestError(503, listenerError ?? 'Chrome 桥尚未启动。');
        if (controller.status().active) throw new RequestError(409, '已有一轮阅卷正在运行。');
        const version = ++startVersion;
        const spec = selectedSpec(body);
        const grade = await prepareGrader({ credentials, account: account(), mode: body.mode, fetchImpl, retryDelayMs });
        if (disposed || version !== startVersion) throw new RequestError(409, '这次启动已取消。');
        controller.start({ spec, specName: body.specName, grade });
        return status();
      }
      case 'stop':
        startVersion += 1;
        controller.stop();
        return status();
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
  let account;
  ctx.inject(['llm', 'attachments', 'deepseekAccount'], accountCtx => {
    account = {
      llm: accountCtx.llm,
      attachments: accountCtx.attachments,
      deepseekAccount: accountCtx.deepseekAccount,
    };
    accountCtx.effect(() => () => { account = undefined; }, 'suhuang-lite account services');
  });
  ctx.effect(() => {
    const runtime = createRuntime({
      directory: join(homedir(), '.suhuang-lite'),
      credentials: ctx.credentials,
      account: () => account,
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
