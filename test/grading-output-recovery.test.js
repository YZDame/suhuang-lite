import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareGrader } from '../src/model.js';
import { parseSpec } from '../src/spec.js';

test('reinterpreting invalid grading output does not renew the transport retry budget', async () => {
  const spec = parseSpec('---\nid: q1\nsubject: 数学\ntype: single\nmaxScore: 5\nanswer: 2\n---\n正确得满分。');
  const image = { dataUrl: 'data:image/png;base64,AA==' };
  const responses = [
    new Response(null, { status: 503 }),
    Response.json({ choices: [{ finish_reason: 'stop', message: { content: 'not JSON' } }] }),
    new Response(null, { status: 503 }),
  ];
  let calls = 0;
  const grade = await prepareGrader({
    credentials: { readRecord: async () => ({ kind: 'grant', payload: { key: 'test-key' } }) },
    mode: 'api',
    retryDelayMs: 0,
    fetchImpl: async () => {
      const response = responses[calls];
      calls += 1;
      assert.ok(response, 'the model must not receive a fourth request');
      return response;
    },
  });

  await assert.rejects(
    grade({ spec, image, signal: new AbortController().signal }),
    error => error.status === 502 && /503/.test(error.message),
  );
  assert.equal(calls, 3);
});
