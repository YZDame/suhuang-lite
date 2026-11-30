import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate } from '../benchmark/metrics.mjs';
const rows = JSON.parse(readFileSync(new URL('../benchmark/synthetic-results.json', import.meta.url), 'utf8'));
test('coverage, conditional accuracy, failure and latency denominators differ correctly', () => {
  const m = evaluate(rows);
  assert.equal(m.coverage, 0.4);
  assert.equal(m.acceptedAccuracy, 0.5);
  assert.equal(m.wrongAutoGradeRate, 0.2);
  assert.equal(m.formatFailureRate, 0.2);
  assert.equal(m.reviewRate, 0.2);
  assert.equal(m.p50Ms, 1300);
  assert.equal(m.p95Ms, 3000);
});
test('abstention does not fabricate accuracy or scores', () => {
  assert.equal(evaluate([rows[2]]).acceptedAccuracy, null);
  assert.throws(() => evaluate([{ ...rows[2], predicted: 0 }]));
  assert.throws(() => evaluate([rows[0], rows[0]]));
});
