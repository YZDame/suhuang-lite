import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { activePumpDelay, initBackground } from '../background.js';
import {
  BridgeError, bridgeRequest, fetchZhixueImage, hexKey, MAX_IMAGE_BYTES,
  validImageData, validPaperIndex, validQuestionId, zhixueOrigin,
} from '../bridge.js';
import { createExecutor, isNextPaper } from '../executor.js';
import { EXTENSION_ID } from '../../src/http.js';

const hash = digit => digit.repeat(64);
const sampleHex = hash('f');
const address = 'https://www.zhixue.com';
const imageData = 'data:image/png;base64,iVBORw0KGgo=';
const prior = {
  origin: address, index: '1', question: '8', questionId: '8', routeKey: hash('5'),
  paperKey: hash('1'), imageHash: hash('2'), assetKey: hash('3'),
};
const next = { ...prior, index: '2', paperKey: hash('4'), imageHash: hash('6'), assetKey: hash('7') };
const decision = { id: 'decision-1', paperKey: prior.paperKey, score: 1.5, blanks: [] };
const run = 'synthetic-run';

function harness() {
  let saved = null;
  let clock = 0;
  let ids = 0;
  const calls = [];
  const commands = [];
  const state = { phase: 'idle', runId: null, decision: null };
  const handlers = {};
  const pages = {
    probe: () => ({ ready: true, ended: false }),
    capture: () => ({ paper: { ...prior, imageData } }),
    prepare: () => ({ operationId: 'operation-1', paper: prior }),
    commit: () => ({ clicked: 'operation-1' }),
    observe: () => ({ paper: next }),
  };
  const newExecutor = () => createExecutor({
    load: async () => structuredClone(saved),
    save: async nextState => { saved = structuredClone(nextState); },
    now: () => clock,
    newId: () => `executor-${++ids}`,
    async page(attachment, command, fields) {
      commands.push({ tab: attachment.tabId, command, fields });
      return pages[command](fields);
    },
    async request(attachment, action, fields) {
      calls.push({ executorId: attachment.executorId, action, ...fields });
      if (handlers[action]) return handlers[action](fields);
      if (action === 'poll') return structuredClone(state);
      if (action === 'claim') {
        state.phase = 'submitting';
        state.decision = null;
        return { claimed: true };
      }
      if (action === 'submitted') state.phase = fields.ended ? 'completed' : 'capture';
      if (action === 'card') state.phase = 'grading';
      if (action === 'end') state.phase = 'completed';
      if (action === 'fail') state.phase = 'error';
      return null;
    },
  });
  const executor = newExecutor();
  return {
    executor, newExecutor, pages, handlers, state, calls, commands,
    saved: () => saved,
    passes: ms => { clock += ms; },
    actions: action => calls.filter(call => call.action === action),
    callsTo: command => commands.filter(call => call.command === command),
    phase: (phase, pendingDecision = null) => Object.assign(state, { phase, runId: run, decision: pendingDecision }),
    attach: () => executor.attach(11),
  };
}

test('manifest has limited permissions, deterministic key, icons, and requests use the exact loopback URL', async () => {
  const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url)));
  assert.deepEqual(manifest.host_permissions, ['https://*.zhixue.com/*', 'http://127.0.0.1/*']);
  assert.deepEqual(manifest.permissions, ['alarms', 'scripting', 'storage']);
  assert.equal(manifest.manifest_version, 3);
  assert.equal(typeof manifest.key, 'string');
  const derivedHex = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32);
  const derivedId = [...derivedHex].map(ch => String.fromCharCode(97 + Number.parseInt(ch, 16))).join('');
  assert.equal(derivedId, EXTENSION_ID);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.side_panel, undefined);
  const expectedIcons = { 16: 'icons/icon16.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' };
  assert.deepEqual(manifest.icons, expectedIcons);
  assert.deepEqual(manifest.action.default_icon, expectedIcons);
  for (const iconPath of Object.values(expectedIcons)) {
    const bytes = await readFile(new URL(`../${iconPath}`, import.meta.url));
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  }
  const reply = { phase: 'idle', runId: null, decision: null };
  const fields = { ready: true };
  const response = await bridgeRequest({ executorId: 'executor-1' }, 'poll', fields, async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:17647/v1/bridge');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, undefined);
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), { action: 'poll', executorId: 'executor-1', ready: true });
    return { ok: true, json: async () => reply };
  });
  assert.deepEqual(response, reply);
});

test('HTTPS origin and card validation reject spoofed hosts, oversized and malformed data', () => {
  for (const host of ['zhixue.com', 'www.zhixue.com', 'a.b.zhixue.com']) assert.equal(zhixueOrigin(`https://${host}/path`), `https://${host}`);
  for (const url of ['https://evilzhixue.com', 'https://zhixue.com.evil.test', 'https://.zhixue.com', 'https://a..zhixue.com', 'https://evil@zhixue.com', 'https://zhixue.com:444', 'http://zhixue.com', 'https://zhixue.com.']) {
    assert.equal(zhixueOrigin(url), null);
  }
  assert.equal(hexKey(sampleHex), true);
  assert.equal(hexKey(sampleHex.toUpperCase()), false);
  assert.equal(validImageData(imageData), true);
  assert.equal(validImageData('data:image/png;base64,QQ==\n'), false);
  assert.equal(validImageData('data:image/png;base64,QQ='), false);
  assert.equal(validImageData('data:image/svg+xml;base64,QQ=='), false);
  const atLimit = 'data:image/webp;base64,' + 'A'.repeat(MAX_IMAGE_BYTES * 4 / 3);
  assert.equal(validImageData(atLimit), true);
  assert.equal(validImageData(atLimit + 'AAAA'), false);
});

test('attaches idempotently to one tab and sends the fixed card body', async () => {
  const h = harness();
  assert.deepEqual(await h.attach(), { ok: true, phase: 'idle', pageReady: false });
  assert.equal(h.actions('poll')[0].ready, false);
  await h.executor.tick(99);
  assert.deepEqual(h.commands, []);
  h.phase('capture');
  await h.executor.tick(11);
  assert.deepEqual(h.actions('card'), [{ action: 'card', executorId: 'executor-1', runId: run, paperKey: prior.paperKey, imageData, questionId: '8' }]);
  assert.deepEqual(await h.attach(), { ok: true, phase: 'capture', pageReady: true });
  assert.deepEqual(await h.executor.attach(99), { ok: false, error: 'attachment_busy' });
  assert.doesNotMatch(JSON.stringify(h.saved()), /data:image/);
});

test('tab reassignment withdraws old readiness and starts unready with a new executor ID', async () => {
  const h = harness();
  await h.attach();
  await h.executor.tick(11);
  assert.equal(h.saved().pageReady, true);
  const accepted = await h.executor.attach(12);
  assert.deepEqual(accepted, { ok: true, phase: 'idle', pageReady: false });
  assert.deepEqual(h.actions('poll').slice(-2), [
    { action: 'poll', executorId: 'executor-2', ready: false },
    { action: 'poll', executorId: 'executor-1', ready: false },
  ]);
  assert.equal(h.saved().tabId, 12);
  assert.equal(await h.executor.noteClick(11, 'executor-1', 'operation-1'), false);
});

test('an explicit end in capture sends end with no card', async () => {
  const h = harness();
  await h.attach();
  h.phase('capture');
  h.pages.probe = () => ({ ready: true, ended: true });
  await h.executor.tick();
  assert.deepEqual(h.actions('end'), [{ action: 'end', executorId: 'executor-1', runId: run }]);
  assert.equal(h.actions('card').length, 0);
});

test('unavailable inputs wait boundedly and changed paper fails before claim', async () => {
  const h = harness();
  await h.attach();
  h.phase('ready', decision);
  h.pages.prepare = () => ({ wait: 'controls_unavailable' });
  await h.executor.tick();
  assert.equal(h.actions('fail').length, 0);
  h.passes(12_000);
  await h.newExecutor().tick();
  assert.equal(h.actions('fail')[0].code, 'controls_unavailable');
  h.phase('ready', decision);
  h.pages.prepare = () => ({ error: 'card_changed' });
  await h.executor.tick();
  assert.equal(h.actions('fail')[1].code, 'card_changed');
  assert.equal(h.actions('claim').length, 0);
  assert.equal(h.callsTo('commit').length, 0);
});

test('fresh state prevents a claim or click when the host stops', async () => {
  const h = harness();
  await h.attach();
  h.phase('ready', decision);
  h.pages.prepare = () => {
    h.phase('stopped');
    return { operationId: 'operation-1', paper: prior };
  };
  await h.executor.tick();
  assert.equal(h.actions('claim').length, 0);
  h.phase('ready', decision);
  h.pages.prepare = () => ({ operationId: 'operation-1', paper: prior });
  h.handlers.claim = () => {
    h.phase('stopping');
    return { claimed: true };
  };
  await h.executor.tick();
  assert.equal(h.actions('claim').length, 1);
  assert.equal(h.callsTo('commit').length, 0);
});

test('loss of a claim response never authorizes or repeats a native click', async () => {
  const h = harness();
  await h.attach();
  h.phase('ready', decision);
  h.handlers.claim = () => {
    h.phase('submitting');
    throw new BridgeError(null);
  };
  await h.executor.tick();
  const awakened = h.newExecutor();
  await awakened.tick();
  h.passes(20_001);
  await awakened.tick();
  assert.equal(h.actions('claim').length, 1);
  assert.equal(h.callsTo('commit').length, 0);
  assert.equal(h.actions('fail')[0].code, 'submit_unconfirmed');
});

test('duplicate claim rejection permanently fences this decision', async () => {
  const h = harness();
  await h.attach();
  h.phase('ready', decision);
  h.handlers.claim = () => { throw new BridgeError(409); };
  await h.executor.tick();
  await h.newExecutor().tick();
  assert.equal(h.actions('claim').length, 1);
  assert.equal(h.callsTo('commit').length, 0);
});

test('one click survives worker wakeups and a stable next paper is reported twice-sampled', async () => {
  const h = harness();
  await h.attach();
  h.phase('ready', decision);
  await h.executor.tick();
  assert.deepEqual(h.actions('claim'), [{ action: 'claim', executorId: 'executor-1', runId: run, decisionId: decision.id, paperKey: prior.paperKey }]);
  assert.equal(h.saved().pending.stage, 'clicked');
  const awakened = h.newExecutor();
  await awakened.tick();
  assert.equal(h.actions('submitted').length, 0);
  h.passes(1400);
  await awakened.tick();
  assert.deepEqual(h.actions('submitted'), [{
    action: 'submitted', executorId: 'executor-1', runId: run, decisionId: decision.id,
    paperKey: prior.paperKey, nextPaperKey: next.paperKey, ended: false,
  }]);
  assert.equal(h.callsTo('commit').length, 1);
  await awakened.tick();
  assert.equal(h.actions('fail')[0].code, 'card_changed');
  assert.equal(h.actions('card').length, 0);
});

test('new-document end can verify a navigation-lost click reply through the one-shot proof', async () => {
  const h = harness();
  await h.attach();
  h.phase('ready', decision);
  h.pages.commit = () => null;
  h.pages.observe = () => ({ ended: true, origin: address, routeKey: prior.routeKey, question: prior.question });
  await h.executor.tick();
  const awakened = h.newExecutor();
  await awakened.tick();
  assert.equal(h.actions('submitted').length, 0);
  assert.equal(await awakened.noteClick(12, 'executor-1', 'operation-1'), false);
  assert.equal(await awakened.noteClick(11, 'executor-1', 'other-operation'), true);
  assert.equal(h.saved().pending.stage, 'dispatch');
  assert.equal(await awakened.noteClick(11, 'executor-1', 'operation-1'), true);
  await awakened.tick();
  assert.equal(h.callsTo('commit').length, 1);
  assert.equal(h.actions('submitted')[0].ended, true);
  assert.equal(h.actions('submitted')[0].nextPaperKey, null);
  assert.equal(h.actions('end').length, 0);
});

test('an uncertain click is never replayed after navigating or seeing a next paper', async () => {
  const h = harness();
  await h.attach();
  h.phase('ready', decision);
  h.pages.commit = () => null;
  await h.executor.tick();
  const awakened = h.newExecutor();
  await awakened.tick();
  h.passes(20_001);
  await awakened.tick();
  assert.equal(h.callsTo('commit').length, 1);
  assert.equal(h.actions('submitted').length, 0);
  assert.equal(h.actions('fail')[0].code, 'submit_unconfirmed');
});

test('a lost submitted acknowledgment is reconciled by phase with no repeat click', async () => {
  const h = harness();
  await h.attach();
  h.phase('ready', decision);
  await h.executor.tick();
  await h.executor.tick();
  h.passes(1400);
  h.handlers.submitted = () => {
    h.phase('capture');
    throw new BridgeError(null);
  };
  await h.executor.tick();
  const awakened = h.newExecutor();
  await awakened.tick();
  assert.equal(h.saved().expectedNext.paperKey, next.paperKey);
  assert.equal(h.actions('submitted').length, 1);
  assert.equal(h.callsTo('commit').length, 1);
});

test('next-paper verification handles non-monotonic index, canvas inputsEmpty, and rejects bare repaints', () => {
  assert.equal(isNextPaper(prior, next), true);
  assert.equal(isNextPaper({ ...prior, index: '48291' }, { ...next, index: '19044' }), true);
  assert.equal(isNextPaper({ ...prior, index: 'paper_b' }, { ...next, index: 'paper_a' }), true);
  assert.equal(isNextPaper(prior, { ...next, imageHash: prior.imageHash }), false);
  assert.equal(isNextPaper(prior, { ...next, index: prior.index }), false);
  assert.equal(isNextPaper(prior, { ...next, index: null }), false);
  assert.equal(isNextPaper(prior, { ...next, origin: 'https://other.zhixue.com' }), false);
  assert.equal(isNextPaper(prior, { ...next, question: '999' }), false);
  assert.equal(isNextPaper({ ...prior, index: null, assetKey: null }, { ...next, index: null, assetKey: null }), false);
  assert.equal(isNextPaper({ ...prior, index: null, assetKey: null }, { ...next, index: null, assetKey: null, inputsEmpty: false }), false);
  assert.equal(isNextPaper({ ...prior, index: null, assetKey: null }, { ...next, index: null, assetKey: null, inputsEmpty: true }), true);
  assert.equal(isNextPaper({ ...prior, index: null, assetKey: null }, { ...next, index: null, assetKey: null, imageHash: prior.imageHash, inputsEmpty: true }), false);
  assert.equal(isNextPaper({ ...prior, index: null }, { ...next, index: null, assetKey: prior.assetKey, inputsEmpty: false }), false);
  assert.equal(isNextPaper({ ...prior, index: null }, { ...next, index: null, assetKey: prior.assetKey, inputsEmpty: true }), true);
  assert.equal(isNextPaper({ ...prior, index: null, assetKey: null }, { ...next, index: null, assetKey: null, routeKey: hash('9'), inputsEmpty: true }), false);
  assert.equal(isNextPaper({ ...prior, index: null }, { ...next, index: null }), true);
});

test('opaque questionId and paperIndex contract accepts alphanumeric and long IDs while rejecting malformed values', async () => {
  assert.equal(validQuestionId(null), true);
  assert.equal(validQuestionId('topic_2026-abc12345678901234567890'), true);
  assert.equal(validQuestionId('a'.repeat(64)), true);
  assert.equal(validQuestionId('a'.repeat(65)), false);
  assert.equal(validQuestionId('bad/id'), false);
  assert.equal(validQuestionId(''), false);
  assert.equal(validPaperIndex(null), true);
  assert.equal(validPaperIndex('paper_48291-A'), true);
  assert.equal(validPaperIndex('p'.repeat(32)), true);
  assert.equal(validPaperIndex('p'.repeat(33)), false);
  assert.equal(validPaperIndex('bad id'), false);
  const h = harness();
  await h.attach();
  h.phase('capture');
  const opaquePrior = { ...prior, index: 'paper_48291', question: 'topic_2026-UUID_01', questionId: 'topic_2026-UUID_01' };
  h.pages.capture = () => ({ paper: { ...opaquePrior, imageData } });
  await h.executor.tick(11);
  assert.equal(h.actions('card')[0].questionId, 'topic_2026-UUID_01');
});

test('executor detach withdraws readiness when idle and refuses while active or pending', async () => {
  const h = harness();
  assert.deepEqual(await h.executor.detach(), { ok: true });
  await h.attach();
  await h.executor.tick(11);
  assert.equal(h.saved().pageReady, true);
  assert.deepEqual(await h.executor.detach(), { ok: true });
  assert.equal(h.saved(), null);
  assert.deepEqual(h.actions('poll').at(-1), { action: 'poll', executorId: 'executor-1', ready: false });

  await h.attach();
  h.phase('capture');
  assert.deepEqual(await h.executor.detach(), { ok: false, error: 'attachment_busy' });
  assert.equal(h.saved().phase, 'capture');
  assert.deepEqual(await h.executor.detach(), { ok: false, error: 'attachment_busy' });

  h.phase('idle');
  await h.executor.tick(11);
  h.handlers.poll = () => { throw new BridgeError(null); };
  assert.deepEqual(await h.executor.detach(), { ok: true });
  assert.equal(h.saved(), null);
});

test('fetchZhixueImage enforces Zhixue HTTPS origin, size cap, magic bytes and credentials include', async () => {
  const jpegBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const calls = [];
  const dataUrl = await fetchZhixueImage('https://img.zhixue.com/scan/1.jpg', async (url, options) => {
    calls.push({ url, options });
    return new Response(jpegBytes, { headers: { 'Content-Type': 'image/jpeg' } });
  });
  assert.equal(calls[0].options.credentials, 'include');
  assert.equal(calls[0].options.cache, 'no-cache');
  assert.match(dataUrl, /^data:image\/jpeg;base64,/);

  assert.equal(await fetchZhixueImage('https://oss.aliyuncs.com/a.jpg', async () => {
    throw new Error('must not fetch non-zhixue host');
  }), null);
  assert.equal(await fetchZhixueImage('http://img.zhixue.com/a.jpg', async () => {
    throw new Error('must not fetch http');
  }), null);
  assert.equal(await fetchZhixueImage('https://img.zhixue.com/html', async () =>
    new Response('<html>login</html>', { headers: { 'Content-Type': 'text/html' } }),
  ), null);
  assert.equal(await fetchZhixueImage('https://img.zhixue.com/big.jpg', async () =>
    new Response(jpegBytes, { headers: { 'Content-Length': String(MAX_IMAGE_BYTES + 1) } }),
  ), null);
  const downgraded = new Response(jpegBytes);
  Object.defineProperty(downgraded, 'url', { value: 'http://127.0.0.1/redirect' });
  assert.equal(await fetchZhixueImage('https://img.zhixue.com/downgrade.jpg', async () => downgraded), null);
});

test('background schedulePump coalesces wakes, drives active SW timers, handles detach and image fetch', async () => {
  assert.equal(activePumpDelay(null), null);
  assert.equal(activePumpDelay({ phase: 'idle' }), null);
  assert.equal(activePumpDelay({ phase: 'stopped' }), null);
  assert.equal(activePumpDelay({ phase: 'capture' }), 1200);
  assert.equal(activePumpDelay({ phase: 'grading' }), 1200);
  assert.equal(activePumpDelay({ phase: 'ready' }), 1200);
  assert.equal(activePumpDelay({ phase: 'submitting' }), 700);
  assert.equal(activePumpDelay({ phase: 'stopping' }), 700);
  assert.equal(activePumpDelay({ phase: 'idle', pending: { stage: 'clicked' } }), 700);
  assert.equal(activePumpDelay({ phase: 'submitting', offline: true }), null);
  assert.equal(activePumpDelay({ phase: 'capture', pending: { stage: 'clicked' }, offline: true }), null);

  let session = {};
  let alarm = null;
  let alarmCleared = 0;
  let clock = 0;
  let nextTimerId = 1;
  const timers = new Map();
  let messageListener;
  const pageCommands = [];
  const state = { phase: 'idle', runId: null, decision: null };
  let activeTab = { id: 11, url: 'https://www.zhixue.com/mark?paperIndex=1', status: 'complete' };
  let holdProbe = null;
  let probeCount = 0;
  let hostOffline = false;

  const chromeApi = {
    runtime: {
      id: 'ext-1',
      getURL: path => `chrome-extension://ext-1/${path}`,
      onMessage: { addListener(fn) { messageListener = fn; } },
      onInstalled: { addListener() {} },
    },
    storage: {
      session: {
        async get(key) { return { [key]: session[key] }; },
        async set(values) { Object.assign(session, values); },
        async remove(key) { delete session[key]; },
      },
    },
    tabs: {
      async query() { return [activeTab]; },
      async get(id) {
        if (id === 11) return { id: 11, url: 'https://www.zhixue.com/mark?paperIndex=1', status: 'complete' };
        throw new Error('no tab');
      },
      async sendMessage(tabId, message) {
        pageCommands.push({ tabId, command: message.command, executorId: message.executorId });
        if (message.command === 'probe') {
          probeCount += 1;
          if (holdProbe) {
            const wait = holdProbe;
            holdProbe = null;
            await wait;
          }
          return { ready: true, ended: false };
        }
        if (message.command === 'stop') return null;
        return null;
      },
    },
    scripting: { async executeScript() { return [{ documentId: 'doc-1' }]; } },
    alarms: {
      async get(name) { return alarm === name ? { name } : null; },
      async create(name) { alarm = name; },
      async clear(name) { if (alarm === name) alarm = null; alarmCleared += 1; },
      onAlarm: { addListener() {} },
    },
  };
  chromeApi.tabs.onUpdated = { addListener() {} };
  chromeApi.tabs.onRemoved = { addListener() {} };

  const fetchedUrls = [];
  const bg = initBackground(chromeApi, {
    now: () => clock,
    setTimer: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimer: id => { timers.delete(id); },
    async request(_attachment, action) {
      if (hostOffline) throw new BridgeError(null);
      if (action === 'poll') return structuredClone(state);
      return null;
    },
    async fetchImage(url) {
      fetchedUrls.push(url);
      return imageData;
    },
  });

  function sendRuntime(message, sender) {
    return new Promise(resolve => {
      let replied = false;
      const asyncHandled = messageListener(message, sender, value => {
        replied = true;
        resolve(value);
      });
      if (!asyncHandled && !replied) resolve(undefined);
    });
  }

  const popupSender = { id: 'ext-1', url: 'chrome-extension://ext-1/popup.html' };
  const tabSender = { id: 'ext-1', tab: { id: 11 }, frameId: 0, documentLifecycle: 'active', url: 'https://www.zhixue.com/mark' };

  // Attach while idle -> alarm created, no active-phase SW timer once idle tick completes.
  const attached = await sendRuntime({ type: 'lite:attach' }, popupSender);
  assert.equal(attached.ok, true);
  assert.equal(attached.connected, true);
  assert.equal(alarm, 'zhixueAttachment');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 0);

  // Rerun coalescing: wake arriving while a tick is in-flight runs a follow-up tick instead of dropping.
  let releaseProbe;
  holdProbe = new Promise(resolve => { releaseProbe = resolve; });
  const beforeProbes = probeCount;
  bg.schedulePump(11);
  bg.schedulePump(11);
  bg.schedulePump(11);
  releaseProbe();
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(probeCount - beforeProbes, 2);

  // Active phase ('grading') arms 1200ms SW timer; 'submitting' arms 700ms SW timer.
  state.phase = 'grading';
  state.runId = run;
  bg.schedulePump(11);
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].ms, 1200);

  state.phase = 'submitting';
  const [timerEntry] = [...timers.values()];
  timers.clear();
  timerEntry.fn();
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].ms, 700);

  // Offline host during active phase stops SW timer loop (backs off to alarm); reconnect resumes SW timers.
  hostOffline = true;
  const [offlineTrigger] = [...timers.values()];
  timers.clear();
  offlineTrigger.fn();
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(session.zhixueAttachment.offline, true);
  assert.equal(timers.size, 0);
  hostOffline = false;
  bg.schedulePump(11);
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(session.zhixueAttachment.offline, false);
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].ms, 700);

  // Status reports busy on both current tab and another tab, and detach refuses while busy.
  const busyStatus = await sendRuntime({ type: 'lite:status' }, popupSender);
  assert.equal(busyStatus.connected, true);
  assert.equal(busyStatus.busy, true);
  activeTab = { id: 22, url: 'https://www.zhixue.com/other', status: 'complete' };
  const otherTabStatus = await sendRuntime({ type: 'lite:status' }, popupSender);
  assert.equal(otherTabStatus.connected, true);
  assert.equal(otherTabStatus.otherTab, true);
  assert.equal(otherTabStatus.busy, true);
  assert.deepEqual(await sendRuntime({ type: 'lite:detach' }, popupSender), { ok: false, error: 'attachment_busy' });

  // lite:fetch-image succeeds only for active attached Zhixue tab & Zhixue URL.
  const imgReply = await sendRuntime({ type: 'lite:fetch-image', url: 'https://img.zhixue.com/a.png' }, tabSender);
  assert.deepEqual(imgReply, { ok: true, imageData });
  assert.deepEqual(fetchedUrls, ['https://img.zhixue.com/a.png']);
  assert.deepEqual(await sendRuntime({ type: 'lite:fetch-image', url: 'https://cdn.example.com/a.png' }, tabSender), { ok: false });
  assert.deepEqual(await sendRuntime({ type: 'lite:fetch-image', url: 'https://img.zhixue.com/a.png' }, { ...tabSender, tab: { id: 99 } }), { ok: false });
  assert.equal(await sendRuntime({ type: 'lite:fetch-image', url: 'https://img.zhixue.com/a.png' }, { ...tabSender, frameId: 1 }), undefined);

  // Return to idle -> SW timer cleared. If host becomes active right as detach polls, detach refuses AND kicks pump!
  state.phase = 'idle';
  state.runId = null;
  bg.schedulePump(11);
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 0);
  state.phase = 'grading';
  state.runId = run;
  assert.deepEqual(await sendRuntime({ type: 'lite:detach' }, popupSender), { ok: false, error: 'attachment_busy' });
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].ms, 1200);

  // Back to idle -> SW timer cleared, idempotent attach reflects pending busy, detach succeeds cleanly.
  state.phase = 'idle';
  state.runId = null;
  bg.schedulePump(11);
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 0);
  activeTab = { id: 11, url: 'https://www.zhixue.com/mark?paperIndex=1', status: 'complete' };
  session.zhixueAttachment.pending = { keys: { runId: run }, stage: 'clicked', until: 1000 };
  const reattached = await sendRuntime({ type: 'lite:attach' }, popupSender);
  assert.equal(reattached.ok, true);
  assert.equal(reattached.busy, true);
  for (let i = 0; i < 6; i += 1) await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 0);

  const detached = await sendRuntime({ type: 'lite:detach' }, popupSender);
  assert.deepEqual(detached, { ok: true, connected: false, busy: false });
  assert.equal(alarm, null);
  assert.ok(alarmCleared >= 1);
  assert.equal(pageCommands.at(-1).command, 'stop');
  assert.deepEqual(await sendRuntime({ type: 'lite:status' }, popupSender), { ok: true, connected: false, busy: false });
});

test('canvas flip confirmation requires inputsEmpty and rejects bare repaints end-to-end', async () => {
  const canvasPrior = { ...prior, index: null, assetKey: null, inputsEmpty: true };
  const canvasRepaint = { ...next, index: null, assetKey: null, inputsEmpty: false };
  const canvasNext = { ...next, index: null, assetKey: null, inputsEmpty: true };
  const h = harness();
  await h.attach();
  h.phase('ready', { ...decision, paperKey: canvasPrior.paperKey });
  h.pages.prepare = () => ({ operationId: 'operation-1', paper: canvasPrior });
  h.pages.observe = () => ({ paper: canvasRepaint });
  await h.executor.tick();
  assert.equal(h.saved().pending.stage, 'clicked');
  await h.executor.tick();
  h.passes(1000);
  await h.executor.tick();
  // Bare canvas repaint with score still in input never confirms submission!
  assert.equal(h.actions('submitted').length, 0);
  // Once score inputs clear for the next student, double-sampled confirmation succeeds!
  h.pages.observe = () => ({ paper: canvasNext });
  await h.executor.tick();
  assert.equal(h.actions('submitted').length, 0);
  h.passes(800);
  await h.executor.tick();
  assert.equal(h.actions('submitted').length, 1);
  assert.equal(h.actions('submitted')[0].nextPaperKey, canvasNext.paperKey);
});

test('popup connects without token, shows Disconnect button when connected, disables while busy, and sends lite:detach', async () => {
  const { createContext, runInContext } = await import('node:vm');
  const popupHtml = await readFile(new URL('../popup.html', import.meta.url), 'utf8');
  assert.doesNotMatch(popupHtml, /id="token"/);
  const popupScript = await readFile(new URL('../popup.js', import.meta.url), 'utf8');
  const listeners = new Map();
  const makeEl = (tag) => ({
    tag, value: '', textContent: '', disabled: false, hidden: tag === 'disconnect',
    querySelector(sel) { assert.equal(sel, 'button'); return connectBtn; },
    addEventListener(type, fn) { listeners.set(`${tag}:${type}`, fn); },
  });
  const connectBtn = makeEl('connect');
  const disconnectBtn = makeEl('disconnect');
  const statusEl = makeEl('status');
  const formEl = makeEl('form');
  let statusReply = { ok: true, connected: false, busy: false };
  const sent = [];
  let intervalFn;

  const ctx = createContext({
    document: {
      querySelector(sel) {
        if (sel === 'form') return formEl;
        if (sel === '#disconnect') return disconnectBtn;
        if (sel === '#status') return statusEl;
        throw new Error(`Unexpected selector ${sel}`);
      },
    },
    setInterval(fn) { intervalFn = fn; return 1; },
    chrome: {
      runtime: {
        async sendMessage(msg) {
          sent.push({ ...msg });
          if (msg.type === 'lite:status') return statusReply;
          if (msg.type === 'lite:detach') return { ok: true, connected: false, busy: false };
          if (msg.type === 'lite:attach') return { ok: true, connected: true, phase: 'idle', busy: false, pageReady: true };
          return { ok: false };
        },
      },
    },
  });
  runInContext(popupScript, ctx);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(disconnectBtn.hidden, true);
  assert.equal(statusEl.textContent, '尚未连接。');

  // Submitting form sends one-click lite:attach without token and displays ready state.
  await listeners.get('form:submit')({ preventDefault() {} });
  assert.deepEqual(sent.at(-1), { type: 'lite:attach' });
  assert.equal(disconnectBtn.hidden, false);
  assert.equal(disconnectBtn.disabled, false);
  assert.equal(statusEl.textContent, '已连接，等待本机开始。');

  // Connected on another tab and busy -> button visible and disabled.
  statusReply = { ok: true, connected: true, otherTab: true, phase: 'submitting', busy: true };
  await intervalFn();
  assert.equal(disconnectBtn.hidden, false);
  assert.equal(disconnectBtn.disabled, true);
  assert.equal(statusEl.textContent, '已连接到另一个标签页。');

  // Becomes idle -> button enabled; clicking sends lite:detach and hides button.
  statusReply = { ok: true, connected: true, otherTab: true, phase: 'idle', busy: false };
  await intervalFn();
  assert.equal(disconnectBtn.hidden, false);
  assert.equal(disconnectBtn.disabled, false);
  await listeners.get('disconnect:click')();
  assert.equal(sent.at(-1).type, 'lite:detach');
  assert.equal(disconnectBtn.hidden, true);
  assert.equal(statusEl.textContent, '已断开连接。');
});
