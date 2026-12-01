import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGradingPrompt, parseGradeDecision, parseSpec } from '../src/spec.js';

// Based on docs/examples/obsidian-style-spec.md, with synthetic question text.
const singleMarkdown = String.raw`---
id: demo-q16
subject: 数学
type: single
answer: "x = 2"
maxScore: 10
review_confidence_threshold: 0.85
flagged_image_confidence_threshold: 0.95
review_reason_markers:
  - 识别不清
criteria:
  - step: 建立方程
    score: 4
    desc: 列出等价方程给 4 分。
  - step: 求解并给出结论
    score: 6
    desc: 正确写出 x = 2 给 6 分。
ignore_rules:
  - 允许等价方法。
---

# 示例题

## 题目

求解 $2x = 4$。

## 参考答案

$x = 2$

## 评分标准

按步骤给分。`;

const fillMarkdown = `---
question_id: q12-13
subject: 数学
question_type: FILL_BLANK
max_score: '5'
blanks:
  - blank_id: 12
    max_score: 2
  - blankId: '13'
    maxScore: 3
---

## 参考答案

- 第12空：2
- 第13空：-3

## 评分标准

总分5分。

1. 第12空，2分。
   正确给2分。
2、 第13空，3分。
   正确给3分。

## 判分说明

- 每空独立判分。`;

const validSingle = { suggested_score: 8, confidence: 0.91 };
const validFill = {
  suggested_score: 4,
  confidence: 0.94,
  reason: '第二空部分正确。',
  blank_scores: [
    { blank_id: 13, score: 2, max_score: 3 },
    { blank_id: '12', score: 2, max_score: 2 },
  ],
};

const grade = (raw, spec) => parseGradeDecision(JSON.stringify(raw), spec);

test('reads a frontmatter rubric and freezes all normalized Spec collections', () => {
  const spec = parseSpec('\uFEFF' + singleMarkdown.replaceAll('\n', '\r\n'));
  assert.equal(spec.id, 'demo-q16');
  assert.equal(spec.type, 'single');
  assert.equal(spec.scoreStep, 1);
  assert.equal(spec.subject, '数学');
  assert.equal(spec.maxScore, 10);
  assert.equal(spec.answer, 'x = 2');
  assert.equal(spec.content, spec.bodyMarkdown);
  assert.match(spec.bodyMarkdown, /^# 示例题\n/);
  assert.deepEqual(spec.criteria, [
    { step: '建立方程', score: 4, desc: '列出等价方程给 4 分。' },
    { step: '求解并给出结论', score: 6, desc: '正确写出 x = 2 给 6 分。' },
  ]);
  assert.deepEqual(spec.ignoreRules, ['允许等价方法。']);
  assert.deepEqual(spec.reviewReasonMarkers, ['识别不清']);
  assert.equal(spec.reviewConfidenceThreshold, 0.85);
  assert.equal(spec.flaggedImageConfidenceThreshold, 0.95);
  for (const value of [spec, spec.blanks, spec.criteria, ...spec.criteria, spec.ignoreRules, spec.reviewReasonMarkers]) {
    assert.ok(Object.isFrozen(value));
  }
});

test('normalizes fill-blank aliases and reads the Markdown answer, criteria, and ignore rules', () => {
  const spec = parseSpec(fillMarkdown);
  assert.equal(spec.id, 'q12-13');
  assert.equal(spec.type, 'fill_blank');
  assert.equal(spec.answer, '2\n-3');
  assert.equal(spec.maxScore, 5);
  assert.deepEqual(spec.blanks, [{ id: '12', maxScore: 2 }, { id: '13', maxScore: 3 }]);
  assert.ok(spec.blanks.every(Object.isFrozen));
  assert.deepEqual(spec.criteria, [
    { step: '第12空', score: 2, desc: '正确给2分。' },
    { step: '第13空', score: 3, desc: '正确给3分。' },
  ]);
  assert.deepEqual(spec.ignoreRules, ['每空独立判分。']);
  assert.ok(spec.reviewReasonMarkers.includes('识别不清'));
  assert.equal(spec.reviewConfidenceThreshold, 0.9);
});

test('supports both legacy fenced metadata forms and preserves negative answers and ratios', () => {
  for (const info of ['suhuang-spec', 'yaml suhuang-spec']) {
    const markdown = `# 题目\n\n\`\`\`${info}\nid: q3\nsubject: 数学\ntype: fill_blank\nmaxScore: 4\nblanks:\n  - {id: A, maxScore: 2}\n  - {id: B, maxScore: 2}\n\`\`\`\n\n## 参考答案\n-3\n3:4\n`;
    const spec = parseSpec(markdown);
    assert.equal(spec.answer, '-3\n3:4');
    assert.equal(spec.bodyMarkdown, '# 题目\n\n\n## 参考答案\n-3\n3:4');
  }
});

test('supports a Skills-style YAML block answer and a comma-separated blank answer', () => {
  const markdown = singleMarkdown.replace('answer: "x = 2"', 'answer: |\n  建立方程。\n  求出 x = 2。');
  assert.equal(parseSpec(markdown).answer, '建立方程。\n求出 x = 2。');
  assert.equal(parseSpec(fillMarkdown.replace('max_score: \'5\'\nblanks:', 'max_score: 5\nanswer: 2，-3\nblanks:')).answer, '2，-3');
});

test('rejects malformed metadata, missing rubric fields, and ambiguous blank layouts', () => {
  const invalid = [
    ['# Empty', /metadata fence/],
    ['---\nid: q1', /Unclosed YAML/],
    ['```yaml suhuang-spec\nid: q1', /Unclosed suhuang-spec/],
    ['---\n- q1\n---', /mapping/],
    [singleMarkdown.replace('id: demo-q16', 'id: demo-q16\nid: q3'), /Invalid YAML/],
    [singleMarkdown.replace('id: demo-q16\n', ''), /Spec id/],
    [singleMarkdown.replace('subject: 数学\n', ''), /Spec subject/],
    [singleMarkdown.replace('type: single', 'type: subjective'), /single or fill_blank/],
    [singleMarkdown.replace('maxScore: 10', 'maxScore: 0.5'), /maxScore/],
    [singleMarkdown.replace('maxScore: 10', 'maxScore: 9007199254740993'), /maxScore/],
    [singleMarkdown.replace('review_confidence_threshold: 0.85', 'review_confidence_threshold: 1.2'), /threshold/],
    [singleMarkdown.replace('answer: "x = 2"\n', '').replace('## 参考答案', '## 提示'), /Spec answer/],
    [fillMarkdown.replace('blanks:\n  - blank_id: 12\n    max_score: 2\n  - blankId: \'13\'\n    maxScore: 3\n', ''), /include blanks/],
    [fillMarkdown.replace("blankId: '13'", "blankId: '12'"), /Duplicate Spec blank id/],
    [fillMarkdown.replace('max_score: 2', 'max_score: 0'), /maxScore/],
    [fillMarkdown.replace('max_score: \'5\'', 'max_score: 6'), /must match the question maxScore/],
    [fillMarkdown.replace('- 第13空：-3\n', ''), /answer count/],
    [fillMarkdown.replace('question_type: FILL_BLANK', 'question_type: single'), /cannot include scoring blanks/],
  ];
  for (const [markdown, expected] of invalid) assert.throws(() => parseSpec(markdown), expected);
});

test('builds a Chinese image prompt with the rubric and the expected JSON fields', () => {
  const single = buildGradingPrompt(parseSpec(singleMarkdown));
  for (const value of ['所附答卷图片', 'x = 2', '列出等价方程给 4 分。', '允许等价方法。', '按步骤给分。',
    '整数总分 suggested_score', '只输出一个 JSON 对象', 'confidence', 'reason 可省略']) {
    assert.ok(single.includes(value), value);
  }
  assert.doesNotMatch(single, /blank_scores|ocr_text|step_scores/);

  const fill = buildGradingPrompt(parseSpec(fillMarkdown));
  assert.match(fill, /逐空独立给分/);
  assert.match(fill, /等于所有空的 score 之和/);
  assert.match(fill, /"blank_id":"12","score":0,"max_score":2/);
  assert.match(fill, /"blank_id":"13","score":0,"max_score":3/);
});

test('accepts single integer totals with optional reason and the existing total_score alias', () => {
  const spec = parseSpec(singleMarkdown);
  assert.deepEqual(grade(validSingle, spec), { score: 8, blanks: [], confidence: 0.91, reason: '' });
  assert.deepEqual(grade({ ...validSingle, suggested_score: 0, confidence: 0 }, spec), {
    score: 0, blanks: [], confidence: 0, reason: '',
  });
  assert.deepEqual(parseGradeDecision('\n```JSON\r\n{"total_score":10,"confidence":1,"reason":" 等价方法。 ","blank_scores":[]}\r\n```\n', spec), {
    score: 10, blanks: [], confidence: 1, reason: '等价方法。',
  });
});

test('accepts fill-blank scores in any order and emits canonical Spec order', () => {
  const spec = parseSpec(fillMarkdown);
  assert.deepEqual(grade(validFill, spec), {
    score: 4, blanks: [{ id: '12', score: 2 }, { id: '13', score: 2 }], confidence: 0.94, reason: '第二空部分正确。',
  });
});

test('rejects unsafe model text and scores before producing any decision', () => {
  const spec = parseSpec(singleMarkdown);
  const invalidText = [
    '', 'not JSON', '[]', 'null', 'true', '{"suggested_score": 1}',
    'prefix {"suggested_score":1,"confidence":0.5}',
    '{"suggested_score":1,"confidence":0.5} {}',
    '{"suggested_score":1,"confidence":0.5',
    '{"suggested_score":9007199254740993,"confidence":0.5}',
    '{"suggested_score":1,"confidence":1e999}',
    '{"suggested_score":1,"confidence":0.5,"suggested_score":2}',
    '{"suggested_score":1,"confidence":0.5,"suggested_\\u0073core":2}',
  ];
  for (const raw of invalidText) assert.throws(() => parseGradeDecision(raw, spec), Error, raw);
  assert.throws(() => parseGradeDecision(JSON.stringify(validSingle) + ' '.repeat(64 * 1024), spec), /output limit/);

  const invalid = [
    { suggested_score: undefined }, { suggested_score: undefined, undefined: 8 }, { suggested_score: '8' },
    { suggested_score: 1.5 }, { suggested_score: false }, { suggested_score: -1 }, { suggested_score: 11 },
    { confidence: undefined }, { confidence: null }, { confidence: '0.91' }, { confidence: -0.1 }, { confidence: 1.1 },
    { reason: [] }, { reason: '长'.repeat(1001) }, { blank_scores: [{ blank_id: '1', score: 0, max_score: 1 }] },
    { total_score: 9 }, { is_mock: true },
  ];
  for (const overrides of invalid) assert.throws(() => grade({ ...validSingle, ...overrides }, spec), Error, JSON.stringify(overrides));
});

test('accepts longer grade reasons up to 1000 characters while still rejecting >1000 or non-strings', () => {
  const spec = parseSpec(singleMarkdown);
  const medium = '步骤完整，代入正确，结论清晰。'.repeat(25);
  assert.ok(medium.length > 240 && medium.length < 1000);
  assert.equal(grade({ ...validSingle, reason: medium }, spec).reason, medium);
  const exact = '分'.repeat(1000);
  assert.equal(grade({ ...validSingle, reason: ` ${exact} ` }, spec).reason, exact);
  assert.throws(() => grade({ ...validSingle, reason: '分'.repeat(1001) }, spec), /1000/);
  assert.throws(() => grade({ ...validSingle, reason: null }, spec), /reason/);
});

test('supports single-blank fill_blank answers containing commas without splitting', () => {
  const coordSpec = `---
id: q-coord
subject: 数学
type: fill_blank
maxScore: 5
answer: "(2,-1)"
blanks:
  - id: '1'
    maxScore: 5
---`;
  assert.equal(parseSpec(coordSpec).answer, '(2,-1)');
  assert.equal(parseSpec(coordSpec.replace('"(2,-1)"', '"(-∞, 1]"')).answer, '(-∞, 1]');
  assert.equal(parseSpec(coordSpec.replace('"(2,-1)"', '"2，-1"')).answer, '2，-1');
  assert.throws(() => parseSpec(coordSpec.replace('"(2,-1)"', '|\n  (2,-1)\n  (3,4)')), /answer count/);
});

test('supports 0.5 score_step across single and fill_blank Specs, prompts, and decisions', () => {
  const halfSingleMd = `---
id: q-half-single
subject: 语文
type: single
score_step: 0.5
maxScore: 5.5
answer: 写出核心意象并结合文本分析。
---

## 评分标准

总分 5.5 分。
1. 意象定位，1.5分。
   准确指出核心意象给 1.5 分。
2. 赏析表达，4分。
   结合文本赏析给 4 分。
`;
  const halfSingle = parseSpec(halfSingleMd);
  assert.equal(halfSingle.scoreStep, 0.5);
  assert.equal(halfSingle.maxScore, 5.5);
  assert.deepEqual(halfSingle.criteria, [
    { step: '意象定位', score: 1.5, desc: '准确指出核心意象给 1.5 分。' },
    { step: '赏析表达', score: 4, desc: '结合文本赏析给 4 分。' },
  ]);
  const singlePrompt = buildGradingPrompt(halfSingle);
  assert.match(singlePrompt, /0\.5/);
  assert.match(singlePrompt, /整数或 \.5/);
  assert.deepEqual(grade({ suggested_score: 2.5, confidence: 0.95, reason: '部分合理' }, halfSingle), {
    score: 2.5, blanks: [], confidence: 0.95, reason: '部分合理',
  });
  assert.deepEqual(grade({ total_score: 0.5, confidence: 0.95 }, halfSingle), {
    score: 0.5, blanks: [], confidence: 0.95, reason: '',
  });
  assert.throws(() => grade({ suggested_score: 1.25, confidence: 0.95 }, halfSingle), /0\.5-increment/);
  assert.throws(() => grade({ suggested_score: 6, confidence: 0.95 }, halfSingle), /0\.5-increment/);
  assert.throws(() => grade({ suggested_score: -0.5, confidence: 0.95 }, halfSingle), /0\.5-increment/);
  assert.throws(() => grade({ suggested_score: '2.5', confidence: 0.95 }, halfSingle), /0\.5-increment/);

  const halfFillMd = `---
id: q-half-fill
subject: 物理
type: fill_blank
scoreStep: '0.5'
maxScore: 2.5
answer: |
  1.2
  3.4
  5.6
blanks:
  - id: a
    maxScore: 0.5
  - id: b
    maxScore: 0.5
  - id: c
    maxScore: 1.5
criteria:
  - step: 单位缺失扣分
    score: -0.5
    desc: 漏写单位扣 0.5 分。
---`;
  const halfFill = parseSpec(halfFillMd);
  assert.equal(halfFill.scoreStep, 0.5);
  assert.equal(halfFill.maxScore, 2.5);
  assert.equal(halfFill.criteria[0].score, -0.5);
  const fillPrompt = buildGradingPrompt(halfFill);
  assert.match(fillPrompt, /以 0\.5 为步长/);
  assert.deepEqual(grade({
    suggested_score: 2,
    confidence: 0.93,
    blank_scores: [
      { blank_id: 'c', score: 1, max_score: 1.5 },
      { blank_id: 'a', score: 0.5, max_score: 0.5 },
      { blank_id: 'b', score: 0.5, max_score: 0.5 },
    ],
  }, halfFill), {
    score: 2,
    blanks: [{ id: 'a', score: 0.5 }, { id: 'b', score: 0.5 }, { id: 'c', score: 1 }],
    confidence: 0.93,
    reason: '',
  });
  assert.throws(() => grade({
    suggested_score: 2.5,
    confidence: 0.93,
    blank_scores: [
      { blank_id: 'a', score: 0.5, max_score: 0.5 },
      { blank_id: 'b', score: 0.5, max_score: 0.5 },
      { blank_id: 'c', score: 1, max_score: 1.5 },
    ],
  }, halfFill), /sum of blank scores/);
  assert.throws(() => grade({
    suggested_score: 1.25,
    confidence: 0.93,
    blank_scores: [
      { blank_id: 'a', score: 0.25, max_score: 0.5 },
      { blank_id: 'b', score: 0.5, max_score: 0.5 },
      { blank_id: 'c', score: 0.5, max_score: 1.5 },
    ],
  }, halfFill), /0\.5-increment/);

  for (const badStep of ['0', '2', '0.25', '-0.5', 'null', 'true', 'abc']) {
    assert.throws(() => parseSpec(singleMarkdown.replace('maxScore: 10', `score_step: ${badStep}\nmaxScore: 10`)), /score_step/);
  }
  // Default integer score_step still rejects 0.5 scores in body criteria
  assert.throws(() => parseSpec(halfSingleMd.replace('score_step: 0.5\nmaxScore: 5.5', 'maxScore: 5')), /safe integer/);
});

test('rejects absent, duplicate, unknown, and out-of-range fill-blank scores and inconsistent totals', () => {
  const spec = parseSpec(fillMarkdown);
  const [first, second] = validFill.blank_scores;
  assert.throws(() => grade({ ...validFill, suggested_score: 3 }, spec), /sum of blank scores/);
  assert.throws(() => grade({ ...validFill, suggested_score: undefined }, spec), /Grade total/);
  const invalid = [
    [undefined, /blank count/],
    [[first], /blank count/],
    [[first, null], /JSON object/],
    [[first, { ...second, blank_id: 13 }], /blank IDs/],
    [[first, { ...second, blank_id: '14' }], /blank IDs/],
    [[first, { ...second, max_score: undefined }], /max_score/],
    [[first, { ...second, max_score: 3 }], /max_score/],
    [[first, { ...second, score: '2' }], /integer/],
    [[first, { ...second, score: 3 }], /integer/],
    [[first, { ...second, score: -1 }], /integer/],
  ];
  for (const [blank_scores, expected] of invalid) assert.throws(() => grade({ ...validFill, blank_scores }, spec), expected);
});
