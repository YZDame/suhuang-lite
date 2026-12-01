import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { BridgeError } from '../chrome/bridge.js';
import { createExecutor } from '../chrome/executor.js';
import { createRuntime } from '../index.js';
import { BRIDGE_PATH, EXTENSION_ID, EXTENSION_ORIGIN, UI_PATH } from '../src/http.js';
import { openLocalState } from '../src/local-state.js';
import { prepareGrader, resolveChatCompletionsUrl, saveApiKey } from '../src/model.js';
import { RunController, validateImage } from '../src/run.js';
import { parseSpec } from '../src/spec.js';

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/axJQ2sAAAAASUVORK5CYII=';
const specText = '---\nid: q1\nsubject: math\ntype: single\nmaxScore: 5\nanswer: 42\n---\n## 评分标准\n正确得满分。';
const specName = 'sample.md';
const key = 'synthetic-api-key';
const executorId = 'fixture-tab-a';
const otherExecutorId = 'fixture-tab-b';
const paperKey = 'a'.repeat(64);
const nextPaperKey = 'b'.repeat(64);
const decisionText = '{"suggested_score":4,"confidence":0.99}';
const extOrigin = EXTENSION_ORIGIN;
const jsonHeaders = { 'Content-Type': 'application/json' };

function fakeCredentials() {
  const entries = new Map();
  return {
    describeRecord: async name => ({ configured: entries.has(name) }),
    modifyRecord: async (name, change) => entries.set(name, await change(entries.get(name))),
    readRecord: async name => entries.get(name),
    deleteRecord: async name => entries.delete(name),
  };
}

function apiResponse(text = decisionText) {
  return Response.json({ choices: [{ finish_reason: 'stop', message: { content: text } }] });
}

const productId = 'pdt_0NhVrCU4vp1TsjQIVde9V';
const activationCode = 'synthetic-pro-code';

async function fixture(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'suhuang-lite-test-'));
  const { activated = true, fetchImpl = async () => apiResponse(), ...runtimeOptions } = options;
  const credentials = fakeCredentials();
  if (activated) {
    await credentials.modifyRecord('dsh-suhuang-lite/pro-license', () => ({
      kind: 'grant',
      payload: { key: JSON.stringify({ code: activationCode, instance: 'lki_fixture', productId, checkedAt: Date.now() }) },
    }));
  }
  const runtime = createRuntime({ directory, credentials, ...runtimeOptions,
    fetchImpl: async (url, request) => activated && url === 'https://live.dodopayments.com/licenses/validate'
      ? Response.json({ valid: true })
      : fetchImpl(url, request),
  });
  t.after(async () => { await runtime.close(); await rm(directory, { recursive: true, force: true }); });
  const listening = once(runtime.bridge, 'listening');
  runtime.bridge.listen(0, '127.0.0.1');
  await listening;
  const bridgeUrl = `http://127.0.0.1:${runtime.bridge.address().port}${BRIDGE_PATH}`;

  const ui = async (action, params) => runtime.ui(new Request(`http://dsh.local${UI_PATH}`, {
    method: 'POST', headers: jsonHeaders, body: JSON.stringify({ action, ...params }),
  }));
  const bridge = async (action, params, headers) => fetch(bridgeUrl, {
    method: 'POST',
    headers: { ...jsonHeaders, Origin: extOrigin, ...headers },
    body: JSON.stringify({ executorId, action, ...params }),
  });
  const poll = async (params) => (await bridge('poll', { ready: true, ...params })).json();
  const status = async () => (await ui('status')).json();
  const start = async (mode = 'api') => ui('start', { specText, specName, mode });
  const waitForPhase = async phase => {
    for (let i = 0; i < 30; i += 1) {
      const value = await poll();
      if (value.phase === phase) return value;
      await delay(10);
    }
    assert.fail(`Expected phase ${phase}, got ${(await poll()).phase}`);
  };

  return { directory, runtime, ui, bridge, poll, status, start, waitForPhase };
}

async function startApi(f) {
  assert.equal((await f.ui('save-key', { key })).status, 200);
  await f.poll();
  const response = await f.start();
  assert.equal(response.status, 200);
  return (await f.poll()).runId;
}

async function giveCard(f, runId, actualPaperKey = paperKey) {
  const response = await f.bridge('card', { runId, paperKey: actualPaperKey, questionId: '101', imageData: png });
  assert.equal(response.status, 200);
  return { accepted: (await response.json()).accepted, decision: (await f.waitForPhase('ready')).decision };
}

function claimParams(runId, decision) {
  return { runId, decisionId: decision.id, paperKey: decision.paperKey };
}

test('API Key flow grades two cards, claims once, and counts only verified native next or end', async t => {
  const requests = [];
  const f = await fixture(t, { fetchImpl: async (url, options) => {
    requests.push({ url, ...options, body: JSON.parse(options.body) });
    return apiResponse();
  } });
  const { apiKeySet, accountStatus } = await f.status();
  assert.equal(apiKeySet, false);
  assert.equal(accountStatus, 'unavailable');
  assert.equal((await f.start()).status, 422);
  const runId = await startApi(f);
  assert.equal((await f.poll({ executorId: otherExecutorId })).runId, null);
  const first = await giveCard(f, runId);
  assert.equal(first.decision.score, 4);
  assert.equal(first.decision.paperKey, paperKey);
  assert.equal((await (await f.ui('preview')).json()).imageData, png);
  const params = claimParams(runId, first.decision);
  assert.equal((await f.bridge('claim', { ...params, executorId: otherExecutorId })).status, 409);
  assert.deepEqual(await (await f.bridge('claim', params)).json(), { claimed: true });
  assert.equal((await f.bridge('claim', params)).status, 409);
  assert.equal((await f.bridge('submitted', { ...params, nextPaperKey: paperKey })).status, 422);
  assert.equal((await f.status()).completed, 0);
  assert.equal((await f.bridge('submitted', { ...params, nextPaperKey })).status, 200);
  assert.equal((await f.status()).completed, 1);
  const second = await giveCard(f, runId, nextPaperKey);
  const secondParams = claimParams(runId, second.decision);
  assert.equal((await f.bridge('claim', secondParams)).status, 200);
  assert.equal((await f.bridge('submitted', { ...secondParams, ended: true })).status, 200);
  const final = await f.status();
  assert.equal(final.phase, 'completed');
  assert.equal(final.completed, 2);
  assert.equal(final.lastScore, 4);
  assert.equal(final.previewAvailable, false);
  assert.equal(Object.hasOwn(final, 'token'), false);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, 'https://api.deepseek.com/chat/completions');
  assert.equal(requests[0].headers.Authorization, `Bearer ${key}`);
  assert.equal(requests[0].body.model, 'deepseek-flash');
  assert.deepEqual(requests[0].body.thinking, { type: 'disabled' });
  assert.deepEqual(requests[0].body.response_format, { type: 'json_object' });
  assert.equal(requests[0].body.messages[0].content[1].image_url.url, png);
});

test('Chat Completions URL accepts provider base paths and full endpoints', () => {
  assert.equal(resolveChatCompletionsUrl('https://example.invalid'), 'https://example.invalid/v1/chat/completions');
  assert.equal(resolveChatCompletionsUrl('https://example.invalid/api/v1/'), 'https://example.invalid/api/v1/chat/completions');
  assert.equal(resolveChatCompletionsUrl('https://example.invalid/api/v1/chat/completions?route=vision'),
    'https://example.invalid/api/v1/chat/completions?route=vision');
  assert.equal(resolveChatCompletionsUrl('https://example.invalid/api/v1/?route=vision'),
    'https://example.invalid/api/v1/chat/completions?route=vision');
  assert.throws(() => resolveChatCompletionsUrl('invalid-url'), /Base URL/);
});

test('API credentials from older installs remain usable and new keys are scoped to their saved origin', async () => {
  const credentials = fakeCredentials();
  await credentials.modifyRecord('dsh-suhuang-lite/deepseek-api', () => ({ kind: 'grant', payload: { key } }));
  const customApi = { baseUrl: 'https://example.invalid/v1', model: 'vision' };
  assert.equal((await prepareGrader({ credentials, mode: 'api', customApi })).model.model, 'vision');
  await saveApiKey(credentials, key, 'https://example.invalid');
  assert.equal((await prepareGrader({ credentials, mode: 'api', customApi })).model.model, 'vision');
  await assert.rejects(prepareGrader({ credentials, mode: 'api' }), /当前自定义 API 服务地址/);
});

test('The Chrome executor and HTTP Host complete one synthetic paper together', async t => {
  const f = await fixture(t);
  let attachment;
  let now = 1000;
  let clicks = 0;
  let current = {
    origin: 'https://www.zhixue.com', paperKey, imageHash: 'c'.repeat(64),
    routeKey: 'd'.repeat(64), assetKey: 'e'.repeat(64), index: '1', question: '101', questionId: '101',
  };
  const executor = createExecutor({
    load: async () => structuredClone(attachment),
    save: async value => { attachment = structuredClone(value); },
    newId: () => executorId,
    now: () => now,
    request: async (binding, action, fields) => {
      const reply = await f.bridge(action, { executorId: binding.executorId, ...fields });
      if (!reply.ok) throw new BridgeError(reply.status);
      return reply.json();
    },
    page: async (_binding, command, fields) => {
      switch (command) {
        case 'probe': return { ready: true, ended: false };
        case 'capture': return { paper: { ...current, imageData: png } };
        case 'prepare':
          assert.equal(fields.decision.score, 4);
          return { operationId: 'synthetic-click', paper: current };
        case 'commit':
          clicks += 1;
          current = { ...current, paperKey: nextPaperKey, imageHash: 'f'.repeat(64), index: '2' };
          return { clicked: fields.operationId };
        case 'observe': return { paper: current };
        default: assert.fail(`Unexpected page command ${command}`);
      }
    },
  });
  assert.equal((await executor.attach(4)).ok, true);
  await executor.tick(4);
  assert.equal((await f.ui('save-key', { key })).status, 200);
  assert.equal((await f.start()).status, 200);
  await executor.tick(4);
  await f.waitForPhase('ready');
  await executor.tick(4);
  assert.equal(clicks, 1);
  assert.equal((await f.status()).completed, 0);
  await executor.tick(4);
  now += 800;
  await executor.tick(4);
  assert.equal(clicks, 1);
  assert.equal((await f.status()).completed, 1);
  assert.equal((await f.status()).phase, 'capture');
});

test('Harness account flow dispatches one image-capable prepared Flash call without an agent session', async t => {
  const ref = { attachmentId: 'synthetic-image' };
  const f = await fixture(t, { account: () => ({
    llm: {
      listProviders: () => [{ id: 'deepseek-account' }],
      async prepareCall(config, signal) {
        assert.equal(config.provider, 'deepseek-account');
        assert.equal(config.model, 'deepseek-flash');
        assert.equal(config.reasoningEffort, 'off');
        assert(signal instanceof AbortSignal);
        return {
          config,
          inputModalities: ['text', 'image'],
          async *stream(options) {
            assert.equal(options.sessionId, undefined);
            assert.equal(options.messages.length, 1);
            assert.deepEqual(options.messages[0].content[1], { type: 'image', attachment: ref });
            yield { type: 'block-end', index: 0, block: { type: 'text', text: decisionText } };
            yield { type: 'finish', reason: { kind: 'stop' } };
          },
        };
      },
    },
    attachments: { async saveImage(image) { assert.equal(image.mediaType, 'image/png'); return ref; } },
    deepseekAccount: { getState: async () => ({ status: 'credential-stored' }) },
  }), fetchImpl: async () => assert.fail('Account mode must not switch to the API key') });
  await f.poll();
  assert.equal((await f.status()).accountStatus, 'ready');
  assert.equal((await f.start('harness')).status, 200);
  const { runId } = await f.poll();
  assert.equal((await giveCard(f, runId)).decision.score, 4);
});

test('Harness account rejects a text-only route before storing the answer image', async t => {
  const f = await fixture(t, { account: () => ({
    llm: {
      listProviders: () => [{ id: 'deepseek-account' }],
      prepareCall: async () => ({ inputModalities: ['text'] }),
    },
    attachments: { saveImage: () => assert.fail('Text-only routes must not retain images') },
    deepseekAccount: { getState: async () => ({ status: 'credential-stored' }) },
  }) });
  await f.poll();
  assert.equal((await f.start('harness')).status, 200);
  const { runId } = await f.poll();
  await f.bridge('card', { runId, paperKey, imageData: png });
  assert.equal((await f.waitForPhase('error')).decision, null);
  assert.match((await f.status()).error, /未提供图片输入/);
});

test('Stop during inference aborts the model and discards a late successful result', async t => {
  let resolveModel;
  let modelSignal;
  let modelStarted;
  const started = new Promise(resolve => { modelStarted = resolve; });
  const f = await fixture(t, { fetchImpl: async (_url, options) => {
    modelSignal = options.signal;
    return new Promise(resolve => { resolveModel = resolve; modelStarted(); });
  } });
  const runId = await startApi(f);
  assert.equal((await f.bridge('card', { runId, paperKey, imageData: png })).status, 200);
  await started;
  assert.equal((await (await f.ui('stop')).json()).phase, 'stopped');
  assert.equal(modelSignal.aborted, true);
  resolveModel(apiResponse());
  await delay(5);
  assert.equal((await f.poll()).phase, 'stopped');
  assert.equal((await f.bridge('claim', { runId, paperKey, decisionId: 'old-decision' })).status, 409);
});

test('Stop allows an already authorized submission to settle and prevents another card', async t => {
  const f = await fixture(t);
  const runId = await startApi(f);
  const { decision } = await giveCard(f, runId);
  const params = claimParams(runId, decision);
  assert.equal((await f.bridge('claim', params)).status, 200);
  assert.equal((await (await f.ui('stop')).json()).phase, 'stopping');
  assert.equal((await f.bridge('submitted', { ...params, nextPaperKey })).status, 200);
  assert.equal((await f.status()).phase, 'stopped');
  assert.equal((await f.status()).completed, 1);
  assert.equal((await f.bridge('card', { runId, paperKey: nextPaperKey, imageData: png })).status, 409);
});

test('A lost or uncertain submission remains claimed across reopening local state', async t => {
  const f = await fixture(t);
  const runId = await startApi(f);
  const { decision } = await giveCard(f, runId);
  assert.equal((await f.bridge('claim', claimParams(runId, decision))).status, 200);
  await f.bridge('fail', { runId, code: 'submit_unconfirmed' });
  assert.equal((await f.status()).phase, 'error');
  assert.equal((await f.status()).completed, 0);
  await f.runtime.close();
  const reopened = openLocalState(f.directory);
  try {
    assert.equal(Object.hasOwn(reopened, 'token'), false);
    assert.equal(reopened.hasClaim(paperKey), true);
    assert.equal(reopened.claim(paperKey, 'another-run'), false);
  } finally {
    reopened.close();
  }
});

test('Chrome bridge pins the extension origin, rejects web or other extension origins, and removes pairing', async t => {
  const manifest = JSON.parse(await readFile(new URL('../chrome/manifest.json', import.meta.url), 'utf8'));
  const derivedHex = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32);
  const derivedId = [...derivedHex].map(ch => String.fromCharCode(97 + Number.parseInt(ch, 16))).join('');
  assert.equal(derivedId, EXTENSION_ID);

  const f = await fixture(t);
  assert.equal((await f.ui('pair')).status, 400);
  assert.equal((await f.bridge('poll', {}, { Origin: 'https://host.example' })).status, 403);
  assert.equal((await f.bridge('poll', {}, { Origin: `chrome-extension://${'a'.repeat(32)}` })).status, 403);
  assert.equal((await f.status()).connected, false);
  await f.poll();
  assert.equal((await f.status()).connected, true);
});

test('Invalid images, repeated invalid scores, and low confidence never create a claim', async t => {
  let text = '{"suggested_score":6,"confidence":0.99}';
  let requests = 0;
  const f = await fixture(t, { fetchImpl: async () => {
    requests += 1;
    return apiResponse(text);
  } });
  let runId = await startApi(f);
  const wrongImage = 'data:image/png;base64,dGVzdA==';
  assert.equal((await f.bridge('card', { runId, paperKey, imageData: wrongImage })).status, 422);
  assert.equal((await f.poll()).phase, 'error');
  assert.equal((await f.start()).status, 200);
  runId = (await f.poll()).runId;
  await f.bridge('card', { runId, paperKey, imageData: png });
  assert.equal((await f.waitForPhase('error')).decision, null);
  assert.equal((await f.bridge('claim', { runId, paperKey })).status, 409);
  assert.equal(requests, 2);
  const review = await f.status();
  assert.equal(review.reviewStop, true);
  assert.match(review.error, /连续两次.*人工核对/);
  assert.equal((await (await f.ui('preview')).json()).imageData, png);

  assert.equal((await f.ui('save-settings', { settings: { keepFlaggedPreview: false } })).status, 200);
  assert.equal((await f.start()).status, 200);
  runId = (await f.poll()).runId;
  await f.bridge('card', { runId, paperKey, imageData: png });
  assert.equal((await f.waitForPhase('error')).decision, null);
  assert.equal((await f.status()).reviewStop, true);
  assert.equal((await (await f.ui('preview')).json()).imageData, null);
  assert.equal(requests, 4);

  text = '{"suggested_score":3,"confidence":0.25}';
  assert.equal((await f.start()).status, 200);
  runId = (await f.poll()).runId;
  await f.bridge('card', { runId, paperKey, imageData: png });
  assert.equal((await f.waitForPhase('error')).decision, null);
  assert.match((await f.status()).error, /0\.25/);
});

test('A malformed scoring response retries against the same image within the original deadline', async t => {
  const requests = [];
  const responseSteps = [
    () => new Response(null, { status: 503 }),
    () => apiResponse('not JSON'),
    () => apiResponse(),
  ];
  const f = await fixture(t, { retryDelayMs: 0, fetchImpl: async (_url, options) => {
    requests.push({ signal: options.signal, content: JSON.parse(options.body).messages[0].content });
    return responseSteps.shift()();
  } });
  const runId = await startApi(f);
  assert.equal((await giveCard(f, runId)).decision.score, 4);
  assert.equal(requests.length, 3);
  assert.deepEqual(requests[0].content, requests[1].content);
  assert.equal(requests[2].signal, requests[0].signal);
  assert.deepEqual(requests[2].content[1], { type: 'image_url', image_url: { url: png } });
  assert.ok(requests[2].content[0].text.startsWith(requests[0].content[0].text));
  assert.match(requests[2].content[0].text, /上次结果未通过/);
});

test('Binary fill-blank grading grants a claim only when every blank is decided', async t => {
  const specText = await readFile(new URL('../examples/fill-blank-binary.md', import.meta.url), 'utf8');
  const requests = [];
  const responses = [
    JSON.stringify({
      version: 'binary-v1',
      confidence: 0.99,
      reason: '第 1 空正确，第 2 空错误',
      results: [{ blank_id: '1', verdict: 'correct' }, { blank_id: '2', verdict: 'incorrect' }],
    }),
    JSON.stringify({
      version: 'binary-v1',
      confidence: 0.62,
      reason: '第 2 空涂改严重',
      results: [{ blank_id: '1', verdict: 'correct' }, { blank_id: '2', verdict: 'uncertain' }],
    }),
    'not JSON',
    JSON.stringify({
      version: 'binary-v1',
      confidence: 0.72,
      reason: '字迹偏淡但可辨认',
      results: [{ blank_id: '1', verdict: 'correct' }, { blank_id: '2', verdict: 'incorrect' }],
    }),
  ];
  const f = await fixture(t, {
    fetchImpl: async (_url, options) => {
      requests.push(JSON.parse(options.body).messages[0].content[0].text);
      return apiResponse(responses.shift());
    },
  });
  assert.equal((await f.ui('save-key', { key })).status, 200);
  await f.poll();

  const selected = await (await f.ui('select-spec', { specText, specName })).json();
  assert.equal(selected.savedSpec.blankMode, 'binary');

  const startBinary = async () => {
    assert.equal((await f.ui('start', { specText, specName, mode: 'api' })).status, 200);
    return (await f.poll()).runId;
  };
  // Paper 1 succeeds and submits; paper 2 hits uncertain in the same run and must overwrite stale lastDecision
  const mixedRun = await startBinary();
  const { decision } = await giveCard(f, mixedRun, paperKey);
  assert.equal(decision.score, 5);
  assert.deepEqual(decision.blanks, [{ id: '1', score: 5 }, { id: '2', score: 0 }]);
  const firstClaim = claimParams(mixedRun, decision);
  assert.equal((await f.bridge('claim', firstClaim)).status, 200);
  assert.equal((await f.bridge('submitted', { ...firstClaim, nextPaperKey })).status, 200);

  await f.bridge('card', { runId: mixedRun, paperKey: nextPaperKey, questionId: '101', imageData: png });
  assert.equal((await f.waitForPhase('error')).decision, null);
  assert.equal((await f.bridge('claim', { runId: mixedRun, paperKey: nextPaperKey })).status, 409);
  const stopped = await f.status();
  assert.equal(stopped.reviewStop, true);
  assert.equal(stopped.lastScore, null);
  assert.deepEqual(stopped.lastBlanks, []);
  assert.equal(stopped.lastConfidence, 0.62);
  assert.equal(stopped.lastReason, '第 2 空涂改严重');
  assert.match(stopped.error, /第 2 空无法确定.*理由：第 2 空涂改严重/);
  assert.equal((await (await f.ui('preview')).json()).imageData, png);

  // Next run: malformed JSON retries with binary-v1 no-score prompt, then low confidence triggers reviewStop
  const lowConfRun = await startBinary();
  await f.bridge('card', { runId: lowConfRun, paperKey: 'c'.repeat(64), questionId: '101', imageData: png });
  assert.equal((await f.waitForPhase('error')).decision, null);
  const lowConfStatus = await f.status();
  assert.equal(lowConfStatus.reviewStop, true);
  assert.equal(lowConfStatus.lastScore, 5);
  assert.equal(lowConfStatus.lastConfidence, 0.72);
  assert.match(requests[3], /binary-v1/);
  assert.match(requests[3], /不输出任何分数/);
});

test('An unacknowledged claim times out without permitting a retry', async () => {
  let now = 1000;
  const seen = new Set();
  const controller = new RunController({ hasClaim: key => seen.has(key), claim: key => { seen.add(key); return true; } }, { now: () => now });
  controller.handleBridge({ action: 'poll', executorId, ready: true });
  controller.start({ spec: {}, specName, grade: async () => ({ score: 4, blanks: [], confidence: 1 }) });
  const { runId } = controller.handleBridge({ action: 'poll', executorId, ready: true });
  controller.handleBridge({ action: 'card', executorId, runId, paperKey, imageData: png });
  await Promise.resolve();
  const { decision } = controller.handleBridge({ action: 'poll', executorId, ready: true });
  controller.handleBridge({ action: 'claim', executorId, ...claimParams(runId, decision) });
  now += 29_000;
  assert.equal(controller.status().phase, 'error');
  assert.equal(controller.status().blockedPaperKey, paperKey);
  assert.equal(seen.has(paperKey), true);
});

test('RunController accepts opaque questionId up to 64 chars and rejects invalid ones', async () => {
  const controller = new RunController({ hasClaim: () => false, claim: () => true, confirm: () => {} });
  controller.handleBridge({ action: 'poll', executorId, ready: true });
  controller.start({ spec: {}, specName, grade: async () => ({ score: 4, blanks: [], confidence: 0.99, reason: 'ok' }) });
  const { runId } = controller.handleBridge({ action: 'poll', executorId, ready: true });

  for (const badId of ['', 'a'.repeat(65), 'id with space', 'bad/id', 12345]) {
    assert.throws(
      () => controller.handleBridge({ action: 'card', executorId, runId, paperKey, imageData: png, questionId: badId }),
      err => err.status === 422,
    );
  }

  const longTopicId = 'topic_2026-abcDEF_12345678901234567890123456789012345678901234';
  assert.equal(longTopicId.length, 62);
  const accepted = controller.handleBridge({
    action: 'card', executorId, runId, paperKey, imageData: png, questionId: longTopicId,
  });
  assert.equal(accepted.accepted, true);
  await Promise.resolve();
  const { decision } = controller.handleBridge({ action: 'poll', executorId, ready: true });
  controller.handleBridge({ action: 'claim', executorId, ...claimParams(runId, decision) });
  controller.handleBridge({ action: 'submitted', executorId, ...claimParams(runId, decision), nextPaperKey });

  // Different questionId mid-run stops with card_changed
  const changed = controller.handleBridge({
    action: 'card', executorId, runId, paperKey: nextPaperKey, imageData: png, questionId: 'other-topic-id',
  });
  assert.equal(changed.accepted, false);
  assert.equal(controller.status().phase, 'error');
  assert.match(controller.status().error, /答卷已变化/);
});

test('RunController surfaces lastDecision, review error details, and gates preview retention via flaggedImageConfidenceThreshold', async () => {
  const controller = new RunController({ hasClaim: () => false, claim: () => true, confirm: () => {} });
  controller.handleBridge({ action: 'poll', executorId, ready: true });

  // 1. Low confidence below flaggedImageConfidenceThreshold retains preview and populates status + error
  controller.start({
    spec: { reviewConfidenceThreshold: 0.9, flaggedImageConfidenceThreshold: 0.8, reviewReasonMarkers: ['涂改严重'] },
    specName,
    grade: async () => ({
      score: 2.5,
      blanks: [{ id: '1', score: 1 }, { id: '2', score: 1.5 }],
      confidence: 0.65,
      reason: '字迹偏淡，难以完全确认第二空。',
    }),
  });
  let { runId } = controller.handleBridge({ action: 'poll', executorId, ready: true });
  controller.handleBridge({ action: 'card', executorId, runId, paperKey, imageData: png });
  await Promise.resolve();
  let st = controller.status();
  assert.equal(st.phase, 'error');
  assert.equal(st.lastScore, 2.5);
  assert.equal(st.lastConfidence, 0.65);
  assert.equal(st.lastReason, '字迹偏淡，难以完全确认第二空。');
  assert.deepEqual(st.lastBlanks, [{ id: '1', score: 1 }, { id: '2', score: 1.5 }]);
  assert.match(st.error, /0\.65/);
  assert.match(st.error, /0\.90/);
  assert.match(st.error, /2\.5/);
  assert.match(st.error, /字迹偏淡/);
  assert.equal(st.previewAvailable, true);
  assert.equal(controller.preview().imageData, png);

  // 2. Starting next run clears retained preview; low confidence >= flaggedThreshold does NOT retain preview
  controller.start({
    spec: { reviewConfidenceThreshold: 0.9, flaggedImageConfidenceThreshold: 0.7, reviewReasonMarkers: ['涂改严重'] },
    specName,
    grade: async () => ({ score: 3, blanks: [], confidence: 0.82, reason: '边界情况' }),
  });
  assert.equal(controller.status().previewAvailable, false);
  assert.equal(controller.preview().imageData, null);
  ({ runId } = controller.handleBridge({ action: 'poll', executorId, ready: true }));
  controller.handleBridge({ action: 'card', executorId, runId, paperKey, imageData: png });
  await Promise.resolve();
  st = controller.status();
  assert.equal(st.phase, 'error');
  assert.equal(st.lastScore, 3);
  assert.equal(st.lastConfidence, 0.82);
  assert.equal(st.previewAvailable, false);
  assert.equal(controller.preview().imageData, null);

  // 3. Review marker stop with high confidence retains preview and includes matched markers, score, confidence, reason
  controller.start({
    spec: { reviewConfidenceThreshold: 0.9, flaggedImageConfidenceThreshold: 0.5, reviewReasonMarkers: ['涂改严重', '识别不清'] },
    specName,
    grade: async () => ({ score: 4, blanks: [], confidence: 0.96, reason: '第二行涂改严重且局部识别不清。' }),
  });
  ({ runId } = controller.handleBridge({ action: 'poll', executorId, ready: true }));
  controller.handleBridge({ action: 'card', executorId, runId, paperKey, imageData: png });
  await Promise.resolve();
  st = controller.status();
  assert.equal(st.phase, 'error');
  assert.equal(st.lastScore, 4);
  assert.equal(st.lastConfidence, 0.96);
  assert.equal(st.lastReason, '第二行涂改严重且局部识别不清。');
  assert.match(st.error, /涂改严重、识别不清/);
  assert.match(st.error, /4/);
  assert.match(st.error, /0\.96/);
  assert.match(st.error, /第二行涂改严重且局部识别不清/);
  assert.equal(st.previewAvailable, true);
  assert.equal(controller.preview().imageData, png);

  // 4. dispose() clears retained preview
  controller.dispose();
  assert.equal(controller.status().previewAvailable, false);
  assert.equal(controller.preview().imageData, null);
});

test('prepareGrader retries transient 5xx/429/network errors once, expands max_tokens on length, and never retries 401/402/403 or aborts', async () => {
  const credentials = fakeCredentials();
  await saveApiKey(credentials, key);
  const spec = parseSpec(specText);
  const image = validateImage(png);

  // 1. Transient 503 then success
  let calls = 0;
  let grader = await prepareGrader({
    credentials,
    mode: 'api',
    retryDelayMs: 5,
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return new Response('unavailable', { status: 503 });
      return apiResponse('{"suggested_score":5,"confidence":0.95,"reason":"ok"}');
    },
  });
  let result = await grader({ spec, image, signal: new AbortController().signal });
  assert.equal(calls, 2);
  assert.equal(result.score, 5);

  // 2. Transient 429 then success
  calls = 0;
  grader = await prepareGrader({
    credentials,
    mode: 'api',
    retryDelayMs: 5,
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return new Response('rate limit', { status: 429 });
      return apiResponse();
    },
  });
  result = await grader({ spec, image, signal: new AbortController().signal });
  assert.equal(calls, 2);
  assert.equal(result.score, 4);

  // 3. Transient network error then success, and exhausting 1 retry fails
  calls = 0;
  grader = await prepareGrader({
    credentials,
    mode: 'api',
    retryDelayMs: 5,
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) throw new TypeError('fetch failed');
      return apiResponse();
    },
  });
  result = await grader({ spec, image, signal: new AbortController().signal });
  assert.equal(calls, 2);
  assert.equal(result.score, 4);

  calls = 0;
  grader = await prepareGrader({
    credentials,
    mode: 'api',
    retryDelayMs: 5,
    fetchImpl: async () => {
      calls += 1;
      return new Response('still down', { status: 502 });
    },
  });
  await assert.rejects(() => grader({ spec, image, signal: new AbortController().signal }), err => err.status === 502);
  assert.equal(calls, 2);

  // 4. Never retries 401, 402, 403
  for (const status of [401, 402, 403]) {
    calls = 0;
    grader = await prepareGrader({
      credentials,
      mode: 'api',
      retryDelayMs: 5,
      fetchImpl: async () => {
        calls += 1;
        return new Response('denied', { status });
      },
    });
    await assert.rejects(() => grader({ spec, image, signal: new AbortController().signal }), err => err.status === 502);
    assert.equal(calls, 1, `HTTP ${status} must not be retried`);
  }

  // 5. Never retries user abort during backoff
  calls = 0;
  const abort = new AbortController();
  grader = await prepareGrader({
    credentials,
    mode: 'api',
    retryDelayMs: 500,
    fetchImpl: async () => {
      calls += 1;
      setTimeout(() => abort.abort(new Error('user-stop')), 10);
      return new Response('temporary', { status: 503 });
    },
  });
  await assert.rejects(() => grader({ spec, image, signal: abort.signal }));
  assert.equal(calls, 1);

  // 6. finish_reason === 'length' expands max_tokens to 8000 once
  const budgets = [];
  grader = await prepareGrader({
    credentials,
    mode: 'api',
    retryDelayMs: 5,
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      budgets.push(body.max_tokens);
      if (budgets.length === 1) {
        return Response.json({ choices: [{ finish_reason: 'length', message: { content: '{"suggested_score":4' } }] });
      }
      return apiResponse();
    },
  });
  result = await grader({ spec, image, signal: new AbortController().signal });
  assert.deepEqual(budgets, [4000, 8000]);
  assert.equal(result.score, 4);

  // 7. Harness account mode retries transient RATE_LIMIT & expands on length without re-saving image
  let saveCalls = 0;
  const accountBudgets = [];
  const account = {
    llm: {
      listProviders: () => [{ id: 'deepseek-account' }],
      async prepareCall(config) {
        accountBudgets.push(config.maxTokens);
        const attempt = accountBudgets.length;
        return {
          config,
          inputModalities: ['text', 'image'],
          async *stream() {
            if (attempt === 1) {
              yield { type: 'finish', reason: { kind: 'error', failure: { code: 'RATE_LIMIT' } } };
              return;
            }
            if (attempt === 2) {
              yield { type: 'finish', reason: { kind: 'length' } };
              return;
            }
            yield { type: 'block-end', index: 0, block: { type: 'text', text: decisionText } };
            yield { type: 'finish', reason: { kind: 'stop' } };
          },
        };
      },
    },
    attachments: {
      async saveImage() {
        saveCalls += 1;
        return { attachmentId: 'img-1' };
      },
    },
    deepseekAccount: { getState: async () => ({ status: 'credential-stored' }) },
  };
  grader = await prepareGrader({ credentials, account, mode: 'harness', retryDelayMs: 5 });
  result = await grader({ spec, image, signal: new AbortController().signal });
  assert.equal(result.score, 4);
  assert.equal(saveCalls, 1);
  assert.deepEqual(accountBudgets, [4000, 4000, 8000]);

  // 8. Harness account mode expands length at most once and never retries ACCOUNT_QUOTA
  let lengthCalls = 0;
  const lengthAccount = {
    llm: {
      listProviders: () => [{ id: 'deepseek-account' }],
      async prepareCall(config) {
        lengthCalls += 1;
        return {
          config,
          inputModalities: ['text', 'image'],
          async *stream() {
            yield { type: 'finish', reason: { kind: 'length' } };
          },
        };
      },
    },
    attachments: { async saveImage() { return { attachmentId: 'img-2' }; } },
    deepseekAccount: { getState: async () => ({ status: 'credential-stored' }) },
  };
  grader = await prepareGrader({ credentials, account: lengthAccount, mode: 'harness', retryDelayMs: 5 });
  await assert.rejects(() => grader({ spec, image, signal: new AbortController().signal }), err => err.status === 502);
  assert.equal(lengthCalls, 2);

  let quotaCalls = 0;
  const quotaAccount = {
    llm: {
      listProviders: () => [{ id: 'deepseek-account' }],
      async prepareCall(config) {
        quotaCalls += 1;
        return {
          config,
          inputModalities: ['text', 'image'],
          async *stream() {
            yield { type: 'finish', reason: { kind: 'error', failure: { code: 'ACCOUNT_QUOTA' } } };
          },
        };
      },
    },
    attachments: { async saveImage() { return { attachmentId: 'img-3' }; } },
    deepseekAccount: { getState: async () => ({ status: 'credential-stored' }) },
  };
  grader = await prepareGrader({ credentials, account: quotaAccount, mode: 'harness', retryDelayMs: 5 });
  await assert.rejects(() => grader({ spec, image, signal: new AbortController().signal }), err => err.status === 422);
  assert.equal(quotaCalls, 1);
});

test('openLocalState lists recent claims newest-first and releases exact 64-hex claims', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'suhuang-lite-state-'));
  t.after(async () => rm(directory, { recursive: true, force: true }));
  const state = openLocalState(directory);
  t.after(() => state.close());

  const key1 = '1'.repeat(64);
  const key2 = '2'.repeat(64);
  const key3 = '3'.repeat(64);
  assert.equal(state.claim(key1, 'run-1'), true);
  state.confirm(key1);
  await delay(5);
  assert.equal(state.claim(key2, 'run-2'), true);
  await delay(5);
  assert.equal(state.claim(key3, 'run-3'), true);

  const listed = state.listClaims(2);
  assert.equal(listed.length, 2);
  assert.equal(listed[0].paperKey, key3);
  assert.equal(listed[0].runId, 'run-3');
  assert.equal(listed[0].confirmedAt, null);
  assert.equal(listed[1].paperKey, key2);

  const all = state.listClaims(20);
  assert.equal(all.length, 3);
  assert.equal(all[2].paperKey, key1);
  assert.equal(typeof all[2].confirmedAt, 'number');

  assert.equal(state.releaseClaim('not-a-hex-key'), false);
  assert.equal(state.releaseClaim('4'.repeat(64)), false);
  assert.equal(state.releaseClaim(key2), true);
  assert.equal(state.releaseClaim(key2), false);
  assert.equal(state.hasClaim(key2), false);
  assert.equal(state.claim(key2, 'run-4'), true);
});

test('UI claims and release-claim actions inspect claims, guard active runs, clear blockedPaperKey, and allow retry', async t => {
  const halfFillSpec = `---
id: q-half
subject: math
type: fill_blank
score_step: 0.5
maxScore: 2.5
answer: |
  1
  2
blanks:
  - id: '12'
    maxScore: 1
  - id: '13'
    maxScore: 1.5
---`;
  const halfDecision = JSON.stringify({
    suggested_score: 2.5,
    confidence: 0.97,
    reason: '两空全对。',
    blank_scores: [
      { blank_id: '12', score: 1, max_score: 1 },
      { blank_id: '13', score: 1.5, max_score: 1.5 },
    ],
  });
  const f = await fixture(t, { retryDelayMs: 5, fetchImpl: async () => apiResponse(halfDecision) });
  assert.equal((await f.ui('save-key', { key })).status, 200);
  await f.poll();
  assert.equal((await f.ui('start', { specText: halfFillSpec, specName, mode: 'api' })).status, 200);
  const { runId } = await f.poll();

  const first = await giveCard(f, runId, paperKey);
  assert.equal(first.decision.score, 2.5);
  assert.deepEqual(first.decision.blanks, [{ id: '12', score: 1 }, { id: '13', score: 1.5 }]);

  // Refuses release-claim while active
  assert.equal((await f.ui('release-claim', { paperKey })).status, 409);

  // Claim and simulate submit_unconfirmed -> blockedPaperKey is exposed
  assert.equal((await f.bridge('claim', claimParams(runId, first.decision))).status, 200);
  assert.equal((await f.bridge('fail', { runId, code: 'submit_unconfirmed' })).status, 200);
  const blocked = await f.status();
  assert.equal(blocked.phase, 'error');
  assert.equal(blocked.blockedPaperKey, paperKey);

  // Inspect claims via UI
  const claimsRes = await (await f.ui('claims')).json();
  assert.equal(claimsRes.claims.length, 1);
  assert.equal(claimsRes.claims[0].paperKey, paperKey);
  assert.equal(claimsRes.claims[0].confirmedAt, null);

  // Rejects invalid paperKey on release-claim
  assert.equal((await f.ui('release-claim', { paperKey: 'bad' })).status, 422);

  // Releases claim, clears blockedPaperKey, and returns updated status + claims
  const releaseRes = await f.ui('release-claim', { paperKey });
  assert.equal(releaseRes.status, 200);
  const released = await releaseRes.json();
  assert.equal(released.released, true);
  assert.equal(released.blockedPaperKey, null);
  assert.deepEqual(released.claims, []);

  // Can now start a new run and grade & submit the same paperKey cleanly
  assert.equal((await f.ui('start', { specText: halfFillSpec, specName, mode: 'api' })).status, 200);
  const secondRunId = (await f.poll()).runId;
  const retry = await giveCard(f, secondRunId, paperKey);
  const retryParams = claimParams(secondRunId, retry.decision);
  assert.equal((await f.bridge('claim', retryParams)).status, 200);
  assert.equal((await f.bridge('submitted', { ...retryParams, ended: true })).status, 200);
  const done = await f.status();
  assert.equal(done.phase, 'completed');
  assert.equal(done.lastScore, 2.5);
  assert.equal(done.lastConfidence, 0.97);
  assert.equal(done.lastReason, '两空全对。');
  assert.deepEqual(done.lastBlanks, [{ id: '12', score: 1 }, { id: '13', score: 1.5 }]);
  assert.equal(done.blockedPaperKey, null);
  assert.equal(done.previewAvailable, false);
});

test('Default Harness mode follows agentDefaultModel and active session harnessSelection, reconciling reasoningEffort', async t => {
  const seenCalls = [];
  const f = await fixture(t, { account: () => ({
    llm: {
      listProviders: () => [
        { id: 'magpie-responses', name: 'Magpie' },
        { id: 'custom-vision', name: 'Custom Vision' },
      ],
      async prepareCall(config, _signal, configure) {
        // Simulate real DSH LlmRuntime calling configure with modelInfo lacking reasoning support
        const modelInfo = config.provider === 'custom-vision'
          ? { id: config.model, inputModalities: ['text', 'image'], reasoning: undefined }
          : { id: config.model, inputModalities: ['text', 'image'], reasoning: { defaultEffort: 'medium', efforts: [{ id: 'medium' }, { id: 'high' }] } };
        const configured = configure ? configure({ ...config }, modelInfo) : config;
        seenCalls.push({ raw: config, configured });
        return {
          config: configured,
          inputModalities: modelInfo.inputModalities,
          async *stream(options) {
            assert.equal(options.provider, configured.provider);
            assert.equal(options.model, configured.model);
            yield { type: 'block-end', index: 0, block: { type: 'text', text: decisionText } };
            yield { type: 'finish', reason: { kind: 'stop' } };
          },
        };
      },
    },
    attachments: { async saveImage() { return { attachmentId: 'att-1' }; } },
    getDefaultModel: () => ({ provider: 'magpie-responses', model: 'codex/gpt-6.2-sol', reasoningEffort: 'high' }),
  }) });

  await f.poll();
  const initial = await f.status();
  assert.equal(initial.settings.defaultMode, 'harness');
  assert.equal(initial.settings.confidenceOverride, null);
  assert.equal(initial.settings.keepFlaggedPreview, true);
  assert.equal(initial.accountStatus, 'ready');
  assert.equal(initial.harnessModel.provider, 'magpie-responses');
  assert.equal(initial.harnessModel.model, 'codex/gpt-6.2-sol');
  assert.equal(initial.harnessModel.source, 'default');

  // 1. Start without explicit mode -> defaults to 'harness' and uses agentDefaultModel
  assert.equal((await f.ui('start', { specText, specName })).status, 200);
  let { runId } = await f.poll();
  let st = await f.status();
  assert.equal(st.activeModel.provider, 'magpie-responses');
  assert.equal(st.activeModel.model, 'codex/gpt-6.2-sol');
  const first = await giveCard(f, runId, paperKey);
  assert.equal(first.decision.score, 4);
  assert.equal(seenCalls[0].configured.reasoningEffort, 'high');
  assert.equal((await f.bridge('claim', claimParams(runId, first.decision))).status, 200);
  assert.equal((await f.bridge('submitted', { ...claimParams(runId, first.decision), ended: true })).status, 200);

  // 2. Active session harnessSelection overrides agentDefaultModel & configure strips unsupported reasoningEffort
  const sessionSel = { provider: 'custom-vision', model: 'vision-v2', reasoningEffort: 'high' };
  const sessionStatus = await (await f.ui('status', { harnessSelection: sessionSel })).json();
  assert.equal(sessionStatus.harnessModel.provider, 'custom-vision');
  assert.equal(sessionStatus.harnessModel.model, 'vision-v2');
  assert.equal(sessionStatus.harnessModel.source, 'session');

  assert.equal((await f.ui('start', { specText, specName, harnessSelection: sessionSel })).status, 200);
  ({ runId } = await f.poll());
  const second = await giveCard(f, runId, nextPaperKey);
  assert.equal(second.decision.score, 4);
  assert.equal(seenCalls[1].raw.reasoningEffort, 'high');
  assert.equal(Object.hasOwn(seenCalls[1].configured, 'reasoningEffort'), false);
});

test('save-settings persists across reopening SQLite, rejects invalid/active edits, and drives runtime threshold/preview', async t => {
  let modelPayload = '{"suggested_score":4,"confidence":0.92,"reason":"基本完整"}';
  const f = await fixture(t, { fetchImpl: async () => apiResponse(modelPayload) });
  await f.poll();
  assert.equal((await f.ui('save-key', { key })).status, 200);

  // Rejects invalid settings
  assert.equal((await f.ui('save-settings', { settings: { defaultMode: 'bad' } })).status, 422);
  assert.equal((await f.ui('save-settings', { settings: { confidenceOverride: 1.5 } })).status, 422);
  assert.equal((await f.ui('save-settings', { settings: { keepFlaggedPreview: 'yes' } })).status, 422);

  // Saves valid custom settings
  const savedRes = await f.ui('save-settings', {
    settings: { defaultMode: 'api', confidenceOverride: 0.95, keepFlaggedPreview: false },
  });
  assert.equal(savedRes.status, 200);
  const savedStatus = await savedRes.json();
  assert.deepEqual(savedStatus.settings, {
    defaultMode: 'api',
    confidenceOverride: 0.95,
    keepFlaggedPreview: false,
  });

  // Start without explicit mode -> picks saved defaultMode ('api') and applies confidenceOverride (0.95 > 0.92) + keepFlaggedPreview: false
  assert.equal((await f.ui('start', { specText, specName })).status, 200);
  const { runId } = await f.poll();
  assert.equal((await f.ui('save-settings', { settings: { defaultMode: 'harness' } })).status, 409);

  await f.bridge('card', { runId, paperKey, imageData: png });
  await f.waitForPhase('error');
  const stopped = await f.status();
  assert.match(stopped.error, /0\.92/);
  assert.match(stopped.error, /0\.95/);
  assert.equal(stopped.previewAvailable, false);

  await f.runtime.close();
  const reopened = openLocalState(f.directory);
  try {
    assert.deepEqual(reopened.getSettings(), {
      defaultMode: 'api',
      confidenceOverride: 0.95,
      keepFlaggedPreview: false,
    });
  } finally {
    reopened.close();
  }
});

test('select-spec validates and remembers savedSpec across runs, and status distinguishes reviewStop and averageMs', async t => {
  let modelPayload = '{"suggested_score":4,"confidence":0.99,"reason":"完整"}';
  const f = await fixture(t, { fetchImpl: async () => apiResponse(modelPayload) });
  await f.poll();
  assert.equal((await f.ui('save-key', { key })).status, 200);
  assert.equal((await f.status()).savedSpec, null);

  // Rejects invalid spec immediately on select-spec
  assert.equal((await f.ui('select-spec', { specName: 'bad.md', specText: '---\nid: q1\n---' })).status, 422);
  assert.equal((await f.status()).savedSpec, null);

  // Valid select-spec returns parsed summary and persists in SQLite
  const selRes = await f.ui('select-spec', { specName, specText });
  assert.equal(selRes.status, 200);
  const selStatus = await selRes.json();
  assert.deepEqual(selStatus.savedSpec, {
    specName: 'sample.md',
    id: 'q1',
    subject: 'math',
    type: 'single',
    maxScore: 5,
    scoreStep: 1,
    blankCount: 0,
    blanks: [],
  });

  // Start without passing specText/specName uses remembered savedSpec
  const startRes = await f.ui('start', { mode: 'api' });
  assert.equal(startRes.status, 200);
  let { runId } = await f.poll();
  const first = await giveCard(f, runId, paperKey);
  const params = claimParams(runId, first.decision);
  assert.equal((await f.bridge('claim', params)).status, 200);
  assert.equal((await f.bridge('submitted', { ...params, nextPaperKey })).status, 200);

  let st = await f.status();
  assert.equal(st.completed, 1);
  assert.equal(typeof st.averageMs, 'number');
  assert.ok(st.averageMs >= 1);
  assert.equal(st.reviewStop, false);

  // Next paper pauses for human review -> reviewStop is true
  modelPayload = '{"suggested_score":2,"confidence":0.55,"reason":"字迹模糊"}';
  await f.bridge('card', { runId, paperKey: nextPaperKey, questionId: '101', imageData: png });
  await f.waitForPhase('error');
  st = await f.status();
  assert.equal(st.phase, 'error');
  assert.equal(st.reviewStop, true);

  // Hard failure (e.g. bridge fail) sets reviewStop to false
  modelPayload = '{"suggested_score":4,"confidence":0.99}';
  assert.equal((await f.ui('start', { mode: 'api' })).status, 200);
  ({ runId } = await f.poll());
  await f.bridge('fail', { runId, code: 'controls_unavailable' });
  st = await f.status();
  assert.equal(st.phase, 'error');
  assert.equal(st.reviewStop, false);
});

test('Dodo activation gates grading, scopes the product, supports revocation and exports anonymous stats', async t => {
  const modelRequests = [];
  const deactivated = [];
  let isValid = true;
  const f = await fixture(t, {
    activated: false,
    fetchImpl: async (url, options) => {
      if (url.startsWith('https://live.dodopayments.com/')) {
        const body = JSON.parse(options.body);
        if (url.endsWith('/activate')) {
          if (body.license_key === 'unknown-code') return Response.json({}, { status: 404 });
          return Response.json({
            id: 'lki_fixture',
            product: { product_id: body.license_key === activationCode ? productId : 'pdt_other' },
            customer: { email: 'fixture@example.invalid' },
          });
        }
        if (url.endsWith('/deactivate')) {
          deactivated.push(body);
          return new Response(null, { status: 204 });
        }
        return Response.json({ valid: isValid });
      }
      modelRequests.push({ url, auth: options.headers.Authorization, body: JSON.parse(options.body) });
      return apiResponse();
    },
  });
  await f.poll();
  assert.equal((await f.status()).license.active, false);
  assert.equal((await f.ui('save-key', { key })).status, 200);
  assert.equal((await f.start()).status, 403);
  assert.equal((await f.start('official')).status, 403);
  assert.equal((await f.ui('license-activate', { code: 'bad' })).status, 422);
  assert.equal((await f.ui('license-activate', { code: 'unknown-code' })).status, 403);
  assert.equal((await f.ui('license-activate', { code: 'wrong-product' })).status, 403);
  assert.deepEqual(deactivated, [{ license_key: 'wrong-product', license_key_instance_id: 'lki_fixture' }]);
  const active = await (await f.ui('license-activate', { code: activationCode })).json();
  assert.deepEqual(active.license, { active: true, stored: true, syncError: null });
  assert.equal(JSON.stringify(active).includes(activationCode), false);
  assert.equal(JSON.stringify(active).includes('fixture@example.invalid'), false);
  const customRes = await f.ui('save-custom-api', {
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'deepseek/deepseek-chat-v3',
    key: 'sk-custom-router-999',
  });
  assert.equal(customRes.status, 200);
  const customStatus = await customRes.json();
  assert.deepEqual(customStatus.customApi, { baseUrl: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-chat-v3' });
  assert.equal(JSON.stringify(customStatus).includes('sk-custom-router-999'), false);
  assert.equal((await f.ui('save-custom-api', { baseUrl: 'https://other.example/v1' })).status, 422);
  assert.equal((await f.ui('save-custom-api', { baseUrl: 'https://other.example/v1', key: 'bad' })).status, 422);
  assert.deepEqual((await f.status()).customApi, customStatus.customApi);
  const savedMode = await f.ui('save-settings', { settings: { defaultMode: 'api' } });
  assert.equal(savedMode.status, 200);
  assert.equal((await savedMode.json()).settings.defaultMode, 'api');
  const started = await f.ui('start', { specText, specName });
  assert.equal(started.status, 200);
  assert.equal((await started.json()).activeModel.model, 'deepseek/deepseek-chat-v3');
  const customRun = (await f.poll()).runId;
  const { decision } = await giveCard(f, customRun, nextPaperKey);
  assert.equal(decision.score, 4);
  const submitted = claimParams(customRun, decision);
  assert.equal((await f.bridge('claim', submitted)).status, 200);
  assert.equal((await f.bridge('submitted', { ...submitted, ended: true })).status, 200);
  assert.equal(modelRequests.length, 1);
  const [{ url, auth, body }] = modelRequests;
  assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(auth, 'Bearer sk-custom-router-999');
  assert.equal(body.model, 'deepseek/deepseek-chat-v3');
  assert.deepEqual(body.messages[0].content[1], { type: 'image_url', image_url: { url: png } });
  assert.equal(Object.hasOwn(body, 'thinking'), false);
  assert.equal(Object.hasOwn(body, 'response_format'), false);
  assert.equal((await f.ui('stop')).status, 200);
  const report = await (await f.ui('stats')).json();
  assert.equal(report.format, 'suhuang-lite-stats-v1');
  assert.equal(report.runs[0].submitted, 1);
  assert.deepEqual(report.runs[0].scores, [{ score: 4, count: 1 }]);
  assert.equal(JSON.stringify(report).includes(nextPaperKey), false);
  isValid = false;
  const refreshed = await (await f.ui('license-refresh')).json();
  assert.equal(refreshed.license.active, false);
  assert.equal((await f.start()).status, 403);
  const cleared = await (await f.ui('license-clear')).json();
  assert.deepEqual(cleared.license, { active: false, stored: false, syncError: null });
  assert.equal(deactivated.length, 2);
  await f.runtime.close();
  const reopened = openLocalState(f.directory);
  try {
    assert.equal(reopened.getSettings().defaultMode, 'api');
    assert.deepEqual(reopened.getCustomApiConfig(), customStatus.customApi);
  } finally {
    reopened.close();
  }
});
