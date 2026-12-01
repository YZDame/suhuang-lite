import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8');

function observable(initial) {
  let value = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => value,
    set(next) {
      value = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

function loadClientPlugin(options = {}) {
  const sessionKey = 'sessionKey' in options ? options.sessionKey : 'session-1';
  const { openTabError = null, sessionModel = null, throwDirectory = false, fetchImpl, settingsStatus } = options;
  let loadedModule = null;
  const IconListPenOutlineRegular = function IconListPenOutlineRegular(props) {
    return { type: 'IconListPenOutlineRegular', props };
  };
  const IconRefreshOutlineRegular = function IconRefreshOutlineRegular(props) {
    return { type: 'IconRefreshOutlineRegular', props };
  };
  const Button = function Button(props) { return { type: 'Button', props }; };
  const StateDot = function StateDot(props) { return { type: 'StateDot', props }; };

  const fakeReact = {
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: init => {
      if (init === null && settingsStatus) return [settingsStatus.getSnapshot(), settingsStatus.set];
      return [typeof init === 'function' ? init() : init, () => {}];
    },
    useEffect: () => {},
    useRef: init => ({ current: init }),
    useCallback: fn => fn,
  };

  const sandbox = createContext({
    window: {
      __ModuleLoader__: {
        load(mod) {
          loadedModule = mod;
        },
      },
    },
    AbortSignal,
    TextDecoder,
    URL,
    fetch: fetchImpl,
  });

  runInContext(clientSource, sandbox);
  assert.ok(loadedModule, 'window.__ModuleLoader__.load should be called');
  assert.equal(loadedModule.id, 'dsh-suhuang-lite');

  const plugin = loadedModule.factory(name => {
    if (name === 'react') return fakeReact;
    if (name === '@deepseek-ai/dsh-client-ui-primitives') {
      return {
        Button,
        StateDot,
        IconListPenOutlineRegular,
        IconRefreshOutlineRegular,
        writeClipboard: async () => true,
      };
    }
    throw new Error(`Unexpected require: ${name}`);
  });

  const dictionaries = {};
  const registrations = [];
  const rightTabDefinitions = [];
  const layoutCalls = [];
  const openTabCalls = [];
  const panelInfo = observable({ activePanelId: null });
  const currentSession = observable({ key: sessionKey });
  const dirStore = observable({ current: sessionModel });

  const services = {
    layout: {
      panelInfo,
      selectPanel(id) {
        layoutCalls.push(id);
        if (id !== null && !registrations.some(r => r.options.name === 'main' && r.options.key === id)) {
          throw new Error(`main panel "${id}" is not registered`);
        }
        panelInfo.set({ activePanelId: id });
      },
    },
    uiSession: { current: currentSession },
    modelDirectories: {
      directoryFor(id) {
        if (throwDirectory) throw new Error(`no directory for ${id}`);
        return { store: dirStore };
      },
    },
    sidebarRightTabs: {
      register(def) {
        rightTabDefinitions.push(def);
        return () => {};
      },
    },
    sidebarRight: {
      openTab(kind) {
        openTabCalls.push(kind);
        if (openTabError) throw openTabError;
      },
    },
  };

  const makeCtx = () => ({
    ...services,
    get: key => services[key],
    locale: {
      register(ns, msgs) {
        dictionaries[ns] = msgs;
        return () => {};
      },
      bind(ns) {
        return key => dictionaries[ns]?.zh?.[key] ?? key;
      },
    },
    slots: {
      inject(_name, fn) { return fn(); },
      register(options, component) {
        const entry = { options, component };
        registrations.push(entry);
        return () => {};
      },
    },
    effect(fn) { return fn(); },
    inject(_deps, cb) { cb(makeCtx()); },
  });

  plugin.apply(makeCtx());

  return {
    plugin,
    dictionaries,
    registrations,
    rightTabDefinitions,
    layoutCalls,
    openTabCalls,
    panelInfo,
    currentSession,
    dirStore,
    services,
    IconListPenOutlineRegular,
    findSlot: (name, keyOrId) => registrations.find(
      r => r.options.name === name && (!keyOrId || r.options.id === keyOrId || r.options.key === keyOrId),
    ),
  };
}

test('registers all 4 DSH seats and uses IconListPenOutlineRegular for left sidebar & right tab', () => {
  const ctx = loadClientPlugin();
  assert.deepEqual([...ctx.plugin.inject], ['slots', 'locale']);

  const panellist = ctx.findSlot('sidebar.panellist', 'suhuang-lite');
  const settings = ctx.findSlot('settings.section', 'suhuang-lite');
  const main = ctx.findSlot('main', 'suhuang-lite');
  const rightTitle = ctx.findSlot('sidebar.right.pane.tab.title', 'dsh-suhuang-lite/console');
  const rightBody = ctx.findSlot('sidebar.right.pane.tab', 'dsh-suhuang-lite/console');

  assert.ok(panellist);
  assert.equal(panellist.options.order, 60);
  const renderedIcon = panellist.component({ size: 18 });
  assert.equal(renderedIcon.type, ctx.IconListPenOutlineRegular);
  assert.equal(renderedIcon.props.size, 18);

  assert.ok(settings);
  assert.equal(settings.options.order, 120);
  assert.equal(settings.options.label(), '苏黄共阅');

  assert.ok(main);
  assert.equal(ctx.rightTabDefinitions.length, 1);
  assert.equal(ctx.rightTabDefinitions[0].id, 'dsh-suhuang-lite/console');
  assert.equal(ctx.rightTabDefinitions[0].kind, 'suhuang-lite');

  assert.ok(rightTitle);
  const titleTree = rightTitle.component({});
  const titleIconEl = titleTree.children[0];
  assert.equal(titleIconEl.type(titleIconEl.props).type, ctx.IconListPenOutlineRegular);
  assert.ok(rightBody);
});

test('clicking left sidebar docks to right sidebar when session is active, and falls back to main without looping', () => {
  // 1. Active session -> redirects selectPanel('suhuang-lite') to selectPanel(null) + sidebarRight.openTab('suhuang-lite')
  const active = loadClientPlugin({ sessionKey: 'session-abc' });
  active.services.layout.selectPanel('suhuang-lite');
  assert.deepEqual(active.layoutCalls, ['suhuang-lite', null]);
  assert.deepEqual(active.openTabCalls, ['suhuang-lite']);
  assert.equal(active.panelInfo.getSnapshot().activePanelId, null);

  // Clicking again re-opens/focuses right sidebar cleanly
  active.services.layout.selectPanel('suhuang-lite');
  assert.deepEqual(active.openTabCalls, ['suhuang-lite', 'suhuang-lite']);

  // 2. No active session -> stays on main panel without calling openTab
  const noSession = loadClientPlugin({ sessionKey: undefined });
  noSession.services.layout.selectPanel('suhuang-lite');
  assert.deepEqual(noSession.layoutCalls, ['suhuang-lite']);
  assert.deepEqual(noSession.openTabCalls, []);
  assert.equal(noSession.panelInfo.getSnapshot().activePanelId, 'suhuang-lite');

  // 3. openTab throws -> falls back to main panel once without infinite loop
  const failing = loadClientPlugin({
    sessionKey: 'session-abc',
    openTabError: new Error('sidebarRight: no session surface is mounted'),
  });
  failing.services.layout.selectPanel('suhuang-lite');
  assert.deepEqual(failing.layoutCalls, ['suhuang-lite', null, 'suhuang-lite']);
  assert.deepEqual(failing.openTabCalls, ['suhuang-lite']);
  assert.equal(failing.panelInfo.getSnapshot().activePanelId, 'suhuang-lite');
});

test('settings onOpenConsole opens right sidebar when session exists and selects main fallback otherwise', () => {
  const active = loadClientPlugin({ sessionKey: 'session-1' });
  const settingsActive = active.findSlot('settings.section', 'suhuang-lite');
  assert.equal(settingsActive.options.inject().onOpenConsole(), true);
  assert.deepEqual(active.openTabCalls, ['suhuang-lite']);

  const empty = loadClientPlugin({ sessionKey: undefined });
  const settingsEmpty = empty.findSlot('settings.section', 'suhuang-lite');
  assert.equal(settingsEmpty.options.inject().onOpenConsole(), true);
  assert.deepEqual(empty.layoutCalls, ['suhuang-lite']);
  assert.deepEqual(empty.openTabCalls, []);
});

test('tracks session model via modelDirectories and survives missing/throwing directoryFor', () => {
  const ctx = loadClientPlugin({
    sessionKey: 'sess-1',
    sessionModel: { provider: 'magpie-responses', model: 'codex/gpt-6.2-sol', reasoningEffort: 'high' },
  });
  const mainEl = ctx.findSlot('main', 'suhuang-lite').component({});
  const store = mainEl.props.sessionModelStore;
  assert.deepEqual(structuredClone(store.getSnapshot()), {
    provider: 'magpie-responses',
    model: 'codex/gpt-6.2-sol',
    reasoningEffort: 'high',
  });
  ctx.dirStore.set({ current: { provider: 'deepseek-account', model: 'deepseek-flash' } });
  assert.deepEqual(structuredClone(store.getSnapshot()), { provider: 'deepseek-account', model: 'deepseek-flash' });
  ctx.currentSession.set({ key: undefined });
  assert.equal(store.getSnapshot(), null);

  const resilient = loadClientPlugin({ sessionKey: 'sess-bad', throwDirectory: true });
  const storeBad = resilient.findSlot('main', 'suhuang-lite').component({}).props.sessionModelStore;
  assert.equal(storeBad.getSnapshot(), null);
});

test('Pro settings switch model sources and render the custom API fields after saving', async () => {
  const settingsStatus = observable({
    license: { active: true, stored: true },
    settings: { defaultMode: 'harness' },
  });
  const requests = [];
  const ctx = loadClientPlugin({ settingsStatus, fetchImpl: async (_url, options) => {
    const request = JSON.parse(options.body);
    requests.push(request);
    if (request.action !== 'save-settings' || !request.settings) {
      return Response.json({ error: 'Expected settings payload' }, { status: 422 });
    }
    return Response.json({ ...settingsStatus.getSnapshot(), settings: request.settings });
  } });
  const render = () => {
    const section = ctx.findSlot('settings.section', 'suhuang-lite').component({});
    return section.type(section.props);
  };
  function byText(node, text) {
    if (!node?.children) return undefined;
    if (node.children.includes(text)) return node;
    for (const child of node.children) {
      const match = byText(child, text);
      if (match) return match;
    }
  }

  const api = byText(render(), '自定义 API');
  assert.equal(api.props['aria-pressed'], 'false');
  assert.equal(byText(render(), 'Base URL'), undefined);
  await api.props.onClick();
  assert.equal(byText(render(), '自定义 API').props['aria-pressed'], 'true');
  for (const label of ['Base URL', 'Model ID', 'API Key']) assert.ok(byText(render(), label));

  await byText(render(), 'DeepSeek Harness 模型').props.onClick();
  assert.equal(byText(render(), 'Base URL'), undefined);
  assert.deepEqual(requests.map(request => [request.action, request.settings]), [
    ['save-settings', { defaultMode: 'api' }],
    ['save-settings', { defaultMode: 'harness' }],
  ]);
});

test('zh and en locale dictionaries have identical keys and cover every t() call in client.js', () => {
  const ctx = loadClientPlugin();
  const { zh, en } = ctx.dictionaries['suhuang-lite'];
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());

  const literalKeys = new Set(
    [...clientSource.matchAll(/\bt\(\s*'([a-zA-Z0-9_.-]+)'/g)].map(match => match[1]),
  );
  assert.ok(literalKeys.size > 30);
  for (const key of literalKeys) {
    assert.ok(Object.hasOwn(zh, key), `Missing zh key: ${key}`);
    assert.ok(Object.hasOwn(en, key), `Missing en key: ${key}`);
  }
});

function collectLinks(node, out = []) {
  if (!node || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return out;
  if (Array.isArray(node)) {
    for (const child of node) collectLinks(child, out);
    return out;
  }
  if (typeof node.type === 'function') {
    return collectLinks(node.type(node.props), out);
  }
  if (node.type === 'a' && node.props?.href) {
    const label = (node.children || []).filter(c => typeof c === 'string').join('');
    out.push({ href: node.props.href, label });
  }
  collectLinks(node.children, out);
  return out;
}

test('console and settings link cleanly to suhuangscroll.com docs, support, and account flows', () => {
  const ctx = loadClientPlugin();
  const mainTree = ctx.findSlot('main', 'suhuang-lite').component({});
  const consoleLinks = collectLinks(mainTree);
  assert.deepEqual(
    consoleLinks.map(item => item.href),
    [
      'https://suhuangscroll.com/docs#extension',
      'https://suhuangscroll.com/docs#prepare',
      'https://suhuangscroll.com/docs',
      'https://suhuangscroll.com/docs#prepare',
      'https://suhuangscroll.com/support',
    ],
  );

  const settingsTree = ctx.findSlot('settings.section', 'suhuang-lite').component({});
  const settingsLinks = collectLinks(settingsTree);
  assert.deepEqual(settingsLinks, [
    { href: 'https://suhuangscroll.com/pricing', label: '购买激活码 ↗' },
    { href: 'https://suhuangscroll.com/docs', label: '使用说明 ↗' },
    { href: 'https://suhuangscroll.com/docs#prepare', label: '细则样例 ↗' },
    { href: 'https://suhuangscroll.com/support', label: '问题反馈 ↗' },
  ]);
});
