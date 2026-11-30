import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareGrader } from '../src/model.js';
import { GradeDecisionError } from '../src/run.js';
import { parseGradeDecision } from '../src/spec.js';

const spec = { id: 'q1', subject: '数学', type: 'single', maxScore: 5,
  scoreStep: 1, answer: '2', blanks: [], criteria: [], ignoreRules: [], bodyMarkdown: '' };
const image = { dataUrl: 'data:image/png;base64,AA==' };
const good = '{"suggested_score":5,"confidence":0.99}';
async function grader(responses) {
  const prompts = [];
  const credentials = {
    describeRecord: async () => ({ configured: true }),
    readRecord: async () => ({ kind: 'grant', payload: { key: 'test-key' } }),
  };
  const grade = await prepareGrader({ credentials, mode: 'api', retryDelayMs: 0,
    fetchImpl: async (_url, request) => {
      prompts.push(JSON.parse(request.body).messages[0].content[0].text);
      return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop',
        message: { content: responses[prompts.length - 1] } }] }));
    } });
  return { grade, prompts };
}

test('invalid output retries once on the original image and spec', async () => {
  const { grade, prompts } = await grader(['{"suggested_score":9,"confidence":0.99}', good]);
  const result = await grade({ spec, image, signal: new AbortController().signal });
  assert.equal(result.score, 5);
  assert.equal(prompts.length, 2);
  assert.ok(prompts[1].startsWith(prompts[0]));
});

test('repeated invalid decisions fail closed with a typed review error', async () => {
  const { grade, prompts } = await grader(['not json', 'not json']);
  await assert.rejects(grade({ spec, image, signal: new AbortController().signal }), GradeDecisionError);
  assert.equal(prompts.length, 2);
});

test('valid first response is not repeated', async () => {
  const { grade, prompts } = await grader([good]);
  assert.equal((await grade({ spec, image, signal: new AbortController().signal })).score, 5);
  assert.equal(prompts.length, 1);
});

test('oversize output is rejected even if trailing whitespace is valid JSON', () => {
  assert.throws(() => parseGradeDecision(good + ' '.repeat(65536), spec), /output limit/);
});
