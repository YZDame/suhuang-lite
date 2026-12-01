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

test('numeric blank_id, mode normalization, half-step totals and single rejection work as expected', () => {
  const numericResult = parseGradeDecision(payload([{ blank_id: 1, verdict: 'correct' }, incorrect]), spec);
  assert.equal(numericResult.score, 5);
  assert.deepEqual(numericResult.blanks, [{ id: '1', score: 5 }, { id: '2', score: 0 }]);

  const normalized = parseSpec('---\nid: b-norm\nsubject: 数学\ntype: fill_blank\nfill_blank_mode: " Binary "\nscore_step: 0.5\nmaxScore: 4\nanswer: |\n  1\n  2\nblanks:\n  - id: "1"\n    maxScore: 2.5\n  - id: "2"\n    maxScore: 1.5\n---\n按空二元判分。');
  assert.equal(normalized.blankMode, 'binary');
  const halfResult = parseGradeDecision(payload([correct, incorrect]), normalized);
  assert.equal(halfResult.score, 2.5);
  assert.deepEqual(halfResult.blanks, [{ id: '1', score: 2.5 }, { id: '2', score: 0 }]);

  for (const badSpec of [
    '---\nid: s1\nsubject: 数学\ntype: single\nfill_blank_mode: binary\nmaxScore: 5\nanswer: 1\n---\n单题',
    '---\nid: b1\nsubject: 数学\ntype: fill_blank\nfill_blank_mode: invalid\nmaxScore: 2\nanswer: 1\nblanks:\n  - id: "1"\n    maxScore: 2\n---\n无效模式',
    '---\nid: b2\nsubject: 数学\ntype: fill_blank\nfill_blank_mode: null\nmaxScore: 2\nanswer: 1\nblanks:\n  - id: "1"\n    maxScore: 2\n---\n空模式',
  ]) assert.throws(() => parseSpec(badSpec));
});
