import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluate, compare } from '../benchmark/metrics.mjs';
const rows = JSON.parse(readFileSync(new URL('../benchmark/synthetic-results.json', import.meta.url), 'utf8'));
test('coverage, conditional accuracy, failure and latency denominators differ correctly', () => {
  const m = evaluate(rows);
  assert.equal(m.coverage, 0.4);
  assert.equal(m.acceptedAccuracy, 0.5);
  assert.equal(m.wrongAutoGradeRate, 0.2);
  assert.equal(m.formatFailureRate, 0.2);
  assert.equal(m.reviewRate, 0.2);
  assert.equal(m.transportErrorRate, 0.2);
  assert.equal(m.p50Ms, 1300);
  assert.equal(m.p95Ms, 3000);
  assert.equal(m.acceptedP50Ms, 1000);
  assert.equal(m.acceptedP95Ms, 1300);
});
test('abstention does not fabricate accuracy or scores', () => {
  assert.equal(evaluate([rows[2]]).acceptedAccuracy, null);
  assert.equal(evaluate([rows[2]]).acceptedP50Ms, null);
  assert.throws(() => evaluate([{ ...rows[2], predicted: 0 }]));
  assert.throws(() => evaluate([rows[0], rows[0]]));
  assert.throws(() => evaluate([{ ...rows[0], id: '   ' }]));
});
test('paired compare validates matching case ground truth and reports deltas and disagreements', () => {
  const candidate = rows.map(row => row.id === 'case-2' ? { ...row, predicted: 0 } : row);
  const diff = compare(rows, candidate);
  assert.equal(diff.deltas.acceptedAccuracy, 0.5);
  assert.equal(diff.deltas.wrongAutoGradeRate, -0.2);
  assert.deepEqual(diff.disagreements, [{
    id: 'case-2',
    expected: 0,
    baseline: { status: 'accepted', predicted: 5 },
    candidate: { status: 'accepted', predicted: 0 },
  }]);
  assert.throws(() => compare(rows, rows.slice(1)));
  assert.throws(() => compare(rows, rows.map(row => row.id === 'case-1' ? { ...row, id: 'other' } : row)));
  assert.throws(() => compare(rows, rows.map(row => row.id === 'case-1' ? { ...row, expected: 4 } : row)));
});
