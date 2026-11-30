import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSpec, parseGradeDecision, buildGradingPrompt } from '../src/spec.js';

const spec = parseSpec(readFileSync(new URL('../examples/fill-blank-binary.md', import.meta.url), 'utf8'));
const payload = (results, extra = {}) => JSON.stringify({ version: 'binary-v1', confidence: 0.99, results, ...extra });
const correct = { blank_id: '1', verdict: 'correct' };
const incorrect = { blank_id: '2', verdict: 'incorrect' };

test('binary is explicit and computes scores from the Spec', () => {
  assert.equal(spec.blankMode, 'binary');
  assert.match(buildGradingPrompt(spec), /binary-v1/);
  const result = parseGradeDecision(payload([incorrect, correct]), spec);
  assert.equal(result.score, 5);
  assert.deepEqual(result.blanks, [{ id: '1', score: 5 }, { id: '2', score: 0 }]);
});

test('uncertain is a review state, not a zero score', () => {
  const result = parseGradeDecision(payload([correct, { ...incorrect, verdict: 'uncertain' }]), spec);
  assert.equal(result.reviewRequired, true);
  assert.equal(result.score, null);
  assert.deepEqual(result.uncertainBlankIds, ['2']);
});

test('invalid IDs, extra scores, unknown verdicts and incomplete results are rejected', () => {
  for (const raw of [
    payload([correct, correct]),
    payload([correct]),
    payload([correct, { ...incorrect, verdict: 'partial' }]),
    payload([correct, { ...incorrect, score: 5 }]),
    payload([correct, incorrect], { suggested_score: 10 }),
  ]) assert.throws(() => parseGradeDecision(raw, spec));
});

test('existing partial-credit example keeps its legacy points mode', () => {
  const legacy = parseSpec(readFileSync(new URL('../examples/fill-blank.md', import.meta.url), 'utf8'));
  assert.equal(legacy.blankMode, 'points');
  assert.match(buildGradingPrompt(legacy), /suggested_score/);
});
