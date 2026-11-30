import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const finiteNonnegative = x => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const validScore = x => finiteNonnegative(x) && Number.isSafeInteger(x * 2);
const quantile = (values, p) => values.length ? values[Math.max(0, Math.ceil(values.length * p) - 1)] : null;
const ratio = (n, d) => d ? n / d : null;
const states = ['accepted', 'review', 'invalid', 'transport_error'];
export function evaluate(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Expected nonempty benchmark cases');
  const seen = new Set();
  const latency = [];
  let accepted = 0, wrong = 0, review = 0, invalid = 0, transportError = 0, absError = 0;
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !row.id || seen.has(row.id) ||
        !validScore(row.expected) || !validScore(row.maxScore) || row.maxScore <= 0 ||
        row.expected > row.maxScore || !states.includes(row.status) ||
        !finiteNonnegative(row.latencyMs)) throw new Error('Invalid benchmark row');
    seen.add(row.id);
    latency.push(row.latencyMs);
    if (row.status === 'accepted') {
      if (!validScore(row.predicted) || row.predicted > row.maxScore) throw new Error('Invalid accepted score');
      accepted++;
      if (row.predicted !== row.expected) wrong++;
      absError += Math.abs(row.predicted - row.expected);
    } else {
      if (row.predicted != null) throw new Error('Unaccepted rows must not report a submitted score');
      if (row.status === 'review') review++;
      if (row.status === 'invalid') invalid++;
      if (row.status === 'transport_error') transportError++;
    }
  }
  latency.sort((a, b) => a - b);
  return {
    cases: rows.length, accepted, wrong, review, invalid, transportError,
    coverage: ratio(accepted, rows.length),
    acceptedAccuracy: ratio(accepted - wrong, accepted),
    wrongAutoGradeRate: ratio(wrong, rows.length),
    formatFailureRate: ratio(invalid, rows.length),
    reviewRate: ratio(review, rows.length),
    acceptedMeanAbsoluteError: ratio(absError, accepted),
    p50Ms: quantile(latency, 0.5), p95Ms: quantile(latency, 0.95),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv[2]) throw new Error('Usage: node benchmark/metrics.mjs <results.json>');
    console.log(JSON.stringify(evaluate(JSON.parse(await readFile(process.argv[2], 'utf8'))), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
