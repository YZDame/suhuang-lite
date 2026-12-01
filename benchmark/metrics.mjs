import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const finiteNonnegative = x => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const validScore = x => finiteNonnegative(x) && Number.isSafeInteger(x * 2);
const quantile = (values, p) => values.length ? values[Math.max(0, Math.ceil(values.length * p) - 1)] : null;
const ratio = (n, d) => d ? n / d : null;
const delta = (a, b) => (a == null || b == null ? null : b - a);
const states = ['accepted', 'review', 'invalid', 'transport_error'];
export function evaluate(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Expected nonempty benchmark cases');
  const seen = new Set();
  const latency = [];
  const acceptedLatency = [];
  let accepted = 0, wrong = 0, review = 0, invalid = 0, transportError = 0, absError = 0;
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !row.id.trim() || seen.has(row.id) ||
        !validScore(row.expected) || !validScore(row.maxScore) || row.maxScore <= 0 ||
        row.expected > row.maxScore || !states.includes(row.status) ||
        !finiteNonnegative(row.latencyMs)) throw new Error('Invalid benchmark row');
    seen.add(row.id);
    latency.push(row.latencyMs);
    if (row.status === 'accepted') {
      if (!validScore(row.predicted) || row.predicted > row.maxScore) throw new Error('Invalid accepted score');
      accepted++;
      acceptedLatency.push(row.latencyMs);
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
  acceptedLatency.sort((a, b) => a - b);
  return {
    cases: rows.length, accepted, wrong, review, invalid, transportError,
    coverage: ratio(accepted, rows.length),
    acceptedAccuracy: ratio(accepted - wrong, accepted),
    wrongAutoGradeRate: ratio(wrong, rows.length),
    formatFailureRate: ratio(invalid, rows.length),
    reviewRate: ratio(review, rows.length),
    transportErrorRate: ratio(transportError, rows.length),
    acceptedMeanAbsoluteError: ratio(absError, accepted),
    p50Ms: quantile(latency, 0.5), p95Ms: quantile(latency, 0.95),
    acceptedP50Ms: quantile(acceptedLatency, 0.5), acceptedP95Ms: quantile(acceptedLatency, 0.95),
  };
}

export function compare(baselineRows, candidateRows) {
  const baseline = evaluate(baselineRows);
  const candidate = evaluate(candidateRows);
  const byId = new Map(baselineRows.map(row => [row.id, row]));
  if (candidateRows.length !== byId.size) throw new Error('Paired benchmark cases must match in count and IDs');
  const candidateById = new Map();
  for (const row of candidateRows) {
    const base = byId.get(row.id);
    if (!base) throw new Error(`Missing baseline benchmark case: ${row.id}`);
    if (row.expected !== base.expected || row.maxScore !== base.maxScore) {
      throw new Error(`Mismatched ground truth for benchmark case: ${row.id}`);
    }
    candidateById.set(row.id, row);
  }
  const disagreements = [];
  for (const base of baselineRows) {
    const cand = candidateById.get(base.id);
    if (base.status !== cand.status || base.predicted !== cand.predicted) {
      disagreements.push({
        id: base.id,
        expected: base.expected,
        baseline: { status: base.status, predicted: base.predicted ?? null },
        candidate: { status: cand.status, predicted: cand.predicted ?? null },
      });
    }
  }
  const metricKeys = [
    'coverage', 'acceptedAccuracy', 'wrongAutoGradeRate', 'formatFailureRate',
    'reviewRate', 'transportErrorRate', 'p50Ms', 'p95Ms', 'acceptedP50Ms', 'acceptedP95Ms',
  ];
  const deltas = Object.fromEntries(metricKeys.map(k => [k, delta(baseline[k], candidate[k])]));
  return { baseline, candidate, deltas, disagreements };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (!process.argv[2]) throw new Error('Usage: node benchmark/metrics.mjs <results.json> [candidate.json]');
    const primary = JSON.parse(await readFile(process.argv[2], 'utf8'));
    const output = process.argv[3]
      ? compare(primary, JSON.parse(await readFile(process.argv[3], 'utf8')))
      : evaluate(primary);
    console.log(JSON.stringify(output, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
