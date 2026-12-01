import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemOneRequest, normalizeSystemOneResponse, requestSystemOne } from '../experiments/decision-provider/aliyun-system-one.js';
const spec = { type: 'fill_blank', blankMode: 'binary', blanks: [{ id: 'x' }, { id: 'y' }], answer: '1\n2' };
const image = { dataUrl: 'data:image/png;base64,AA==' };
const answer = (choice, probabilities) => ({ type: 'choice', choice, probabilities, confidence: 0.95 });
const response = { answers: {
  blank_0: answer('correct', { correct: 0.98, incorrect: 0.01, uncertain: 0.01 }),
  blank_1: answer('uncertain', { correct: 0.1, incorrect: 0.1, uncertain: 0.8 }),
} };
test('request maps provider IDs to blank order and includes only a data URL', () => {
  const request = buildSystemOneRequest(spec, image);
  assert.deepEqual(Object.keys(request.questions), ['blank_0', 'blank_1']);
  assert.equal(request.image.url, image.dataUrl);
  assert.throws(() => buildSystemOneRequest({ ...spec, blankMode: 'points' }, image));
});
test('normalizer preserves uncertain instead of turning it into zero', () => {
  const result = normalizeSystemOneResponse(response, spec);
  assert.deepEqual(result.decision.results, [{ blank_id: 'x', verdict: 'correct' }, { blank_id: 'y', verdict: 'uncertain' }]);
  assert.equal(result.decision.confidence, 0.8);
  assert.throws(() => normalizeSystemOneResponse({ answers: { blank_0: response.answers.blank_0 } }, spec));
});
test('transport uses explicit workspace endpoint and injected fetch', async () => {
  let calls = 0;
  const args = { endpoint: 'https://workspace.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/systemone',
    apiKey: 'test-only', spec, image, fetchImpl: async (_url, req) => {
      calls++; assert.equal(req.redirect, 'error');
      assert.equal(JSON.parse(req.body).model, 'decision-model');
      return new Response(JSON.stringify(response));
    } };
  await requestSystemOne(args);
  await assert.rejects(requestSystemOne({ ...args, endpoint: 'https://example.com/compatible-mode/v1/systemone' }));
  assert.equal(calls, 1);
});
