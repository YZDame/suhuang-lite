import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const adapterScript = await readFile(new URL('../zhixue.js', import.meta.url), 'utf8');
const contentScript = await readFile(new URL('../content.js', import.meta.url), 'utf8');
const png = 'data:image/png;base64,iVBORw0KGgoBAQE=';
const otherPng = 'data:image/png;base64,iVBORw0KGgoCAgI=';
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

function fixture() {
  const clicked = [];
  const wakes = [];
  const bgFetches = [];
  const fetches = [];
  const media = [];
  const scores = [];
  const buttons = [];
  const notices = [];
  const paperMarkers = [];
  const questionMarkers = [];
  const win = {};
  let listener;
  let canvasDraws = 0;
  const hooks = {
    canvasFallbackUrl: null,
    onFetch: async () => new Response(Buffer.from(png.split(',')[1], 'base64'), { headers: { 'Content-Type': 'image/png' } }),
    onBgFetch: async () => ({ ok: true, imageData: jpeg }),
  };
  const location = { origin: 'https://www.zhixue.com', href: 'https://www.zhixue.com/mark?paperIndex=1' };
  const document = {
    activeElement: null,
    body: {}, documentElement: {},
    createTreeWalker() {
      const iterator = notices.values();
      return { nextNode() { this.currentNode = iterator.next().value; return Boolean(this.currentNode); } };
    },
    querySelectorAll(selector) {
      if (selector === 'img.enhance-definition-bright') return media.filter(item => item.recognized && item.tier === 1);
      if (selector.startsWith('div[name="topicImg"]')) return media.filter(item => item.recognized && item.tier === 2);
      if (selector.startsWith('.paper-img')) return media.filter(item => item.recognized && item.tier === 3);
      if (selector === 'canvas.answer-canvas') return media.filter(item => item.recognized && item.tier === 4);
      if (selector.startsWith('input[name="topicTxt"]')) return scores.filter(item => item.tier === 'primary');
      if (selector.startsWith('input[placeholder*="满分"]')) return scores.filter(item => item.tier === 'placeholder' || /分/.test(item.placeholder ?? ''));
      if (selector.startsWith('input[name="score"]')) return scores.filter(item => item.tier === 'scoped' || /\bel-input__inner\b/.test(item.className ?? ''));
      if (selector.startsWith('button,')) return buttons;
      if (selector.startsWith('[data-paper-index]')) return paperMarkers;
      if (selector.startsWith('[data-question-id]')) return questionMarkers;
      throw new Error(`Unexpected selector ${selector}`);
    },
    createElement(tag) {
      assert.equal(tag, 'canvas');
      return {
        getContext() {
          return {
            drawImage() {
              canvasDraws += 1;
              if (!hooks.canvasFallbackUrl) throw new Error('tainted canvas');
            },
          };
        },
        toDataURL() {
          return hooks.canvasFallbackUrl;
        },
      };
    },
  };
  class Element {
    constructor(tagName, attrs = {}) {
      this.tagName = tagName;
      this.attrs = attrs;
      this.isConnected = true;
      this.style = { visibility: 'visible', opacity: '1', pointerEvents: 'auto' };
    }
    getClientRects() { return this.hidden ? [] : [{}]; }
    getAttribute(name) { return this.attrs[name] ?? null; }
    closest(selector) {
      if (selector.startsWith('script,') && this.ignored) return this;
      if (selector.startsWith('.next-paper') && (this.navigates || (this.tagName === 'A' && /next/i.test(this.attrs.href ?? '')))) return this;
      if (selector.startsWith('.marking-panel')) return this.panel ?? null;
      return null;
    }
    matches(selector) {
      if (selector === ':disabled, [aria-disabled="true"]') return Boolean(this.disabled);
      if (selector.includes('.el-button--primary')) return Boolean(this.strictSubmit || this.primarySubmit);
      return false;
    }
    click() { clicked.push(this); this.onClick?.(); }
  }
  class Input extends Element {
    constructor(attrs = {}) {
      super('INPUT', attrs);
      this.type = attrs.type ?? 'text';
      this.name = attrs.name ?? 'topicTxt';
      this.placeholder = attrs.placeholder ?? '分数';
      this.className = attrs.className ?? 'topictxt_input';
      this.maxLength = attrs.maxLength ?? -1;
      this.tier = attrs.tier ?? (attrs.scoped ? 'scoped' : 'primary');
      this.log = [];
      this.events = [];
      this.current = attrs.value ?? '';
    }
    get value() { return this.current; }
    set value(value) { this.current = value; }
    focus() { document.activeElement = this; this.log.push('focus'); }
    blur() { document.activeElement = null; this.log.push('blur'); }
    dispatchEvent(event) { this.log.push(event.type); this.events.push(event); this.onEvent?.(event); }
  }
  const input = (attrs = {}) => {
    const element = new Input(attrs);
    scores.push(element);
    return element;
  };
  const button = (label, { tagName = 'BUTTON', attrs = {}, primarySubmit = false, panel = null, form = null } = {}) => {
    const element = new Element(tagName, attrs);
    if (tagName === 'INPUT') element.value = label;
    else element.innerText = label;
    element.primarySubmit = primarySubmit;
    element.panel = panel;
    element.form = form;
    buttons.push(element);
    return element;
  };
  const image = (source = png, { tier = 1, naturalWidth = 320, naturalHeight = 80, complete = true } = {}) => {
    const element = Object.assign(new Element('IMG'), { recognized: true, tier, complete, naturalWidth, naturalHeight, currentSrc: source });
    media.push(element);
    return element;
  };
  const canvas = ({ tier = 4, width = 320, height = 80 } = {}) => {
    const element = Object.assign(new Element('CANVAS'), { recognized: true, tier, width, height, pixels: png, toDataURL() { return this.pixels; } });
    media.push(element);
    return element;
  };
  const notice = (textContent, hidden = false) => {
    const parentElement = new Element('DIV');
    parentElement.ignored = hidden;
    notices.push({ textContent, parentElement });
  };
  class KeyboardEvent extends Event {
    constructor(type, init = {}) {
      super(type, init);
      this.key = init.key ?? '';
    }
  }
  const ctx = createContext({
    atob, btoa, crypto, location, window: Object.assign(win, { top: win }), URL, URLSearchParams, TextEncoder, Event, KeyboardEvent, AbortSignal,
    NodeFilter: { SHOW_TEXT: 4 }, HTMLInputElement: Input, document,
    MutationObserver: class { observe() {} disconnect() {} }, getComputedStyle: element => element.style,
    addEventListener() {}, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {},
    fetch: async (url, options) => {
      fetches.push({ url, options });
      return hooks.onFetch(url, options);
    },
    chrome: { runtime: {
      id: 'extension-fixture',
      onMessage: { addListener(value) { listener = value; } },
      async sendMessage(message) {
        if (message?.type === 'lite:fetch-image') {
          bgFetches.push({ type: message.type, url: message.url });
          return hooks.onBgFetch(message);
        }
        wakes.push({ ...message });
        return { active: true };
      },
    } },
  });
  runInContext(adapterScript, ctx);
  runInContext(contentScript, ctx);
  const adapter = ctx.suhuangLiteZhixue;
  function send(command, fields = {}, sender = { id: 'extension-fixture' }) {
    return new Promise(resolve => {
      const message = { type: 'lite:page', executorId: 'fixture-executor', command, ...fields };
      if (!listener(message, sender, resolve)) resolve(null);
    });
  }
  async function prepare(blanks = [], score = 2) {
    const capture = await adapter.readPaper();
    assert.ok(capture?.paper);
    return send('prepare', { decision: { id: 'fixture-decision', paperKey: capture.paper.paperKey, score, blanks } });
  }
  async function commit(operationId) { return send('commit', { operationId, until: Date.now() + 5000 }); }
  return {
    adapter, clicked, wakes, bgFetches, fetches, location, image, button, input, canvas, notice,
    send, prepare, commit, paperMarkers, questionMarkers, Element, hooks,
    canvasDraws: () => canvasDraws,
  };
}

test('captures a recognized raster, ignores generic images, and never exports URL question parameters', async () => {
  const page = fixture();
  page.image().recognized = false;
  page.input();
  page.button('提交分数');
  assert.equal(await page.send('capture'), null);
  page.location.href += '&questionId=22';
  page.image();
  const reply = await page.send('capture');
  assert.match(reply.paper.paperKey, /^[a-f0-9]{64}$/);
  assert.match(reply.paper.imageHash, /^[a-f0-9]{64}$/);
  assert.equal(reply.paper.index, '1');
  assert.equal(reply.paper.question, '22');
  assert.equal(reply.paper.questionId, null);
  assert.equal(reply.paper.imageData, png);
  assert.deepEqual(page.fetches, []);
  page.questionMarkers.push(new page.Element('DIV', { 'data-question-id': '37' }));
  assert.equal((await page.send('capture')).paper.questionId, '37');
  page.image();
  assert.equal(await page.send('capture'), null);
});

test('priority image tiers pick the highest-priority unambiguous match and refuse ambiguity within a tier', async () => {
  const page = fixture();
  page.input();
  page.button('提交分数');
  // Secondary thumbnail in tier 3 + main answer in tier 1 -> tier 1 wins unambiguously!
  const thumb = page.image(otherPng, { tier: 3 });
  const main = page.image(png, { tier: 1 });
  // Tiny 24x24 icon in tier 1 is ignored so it does not create false ambiguity.
  page.image(otherPng, { tier: 1, naturalWidth: 24, naturalHeight: 24 });
  assert.equal(page.adapter.answer(), main);
  assert.equal((await page.send('capture')).paper.imageData, png);

  // Loading image in tier 1 blocks fallthrough to tier 3 thumbnail!
  main.complete = false;
  assert.equal(page.adapter.answer(), null);

  // When tier 1 is hidden, tier 2 wins over tier 3; when tier 2 absent, tier 3 wins.
  main.hidden = true;
  assert.equal(page.adapter.answer(), thumb);
  const tier2 = page.image(png, { tier: 2 });
  assert.equal(page.adapter.answer(), tier2);

  // Two valid images in winning tier 2 -> strictly refuse (null)!
  page.image(otherPng, { tier: 2 });
  assert.equal(page.adapter.answer(), null);
});

test('image capture preserves JPEG via fetch-first, delegates cross-subdomain Zhixue to background, and supports external HTTPS CDN with canvas fallback', async () => {
  const page = fixture();
  page.input();
  page.button('提交分数');
  const jpegBytes = Buffer.from(jpeg.split(',')[1], 'base64');
  page.hooks.onFetch = async () => new Response(jpegBytes, { headers: { 'Content-Type': 'image/jpeg' } });

  // 1. Same-origin HTTPS fetches original JPEG bytes first (no canvas PNG bloat, no redirect/referrer sabotage).
  const img = page.image('https://www.zhixue.com/asset?synthetic=1');
  const sameOrigin = await page.send('capture');
  assert.equal(sameOrigin.paper.imageData, jpeg);
  assert.equal(page.canvasDraws(), 0);
  assert.equal(page.fetches[0].options.credentials, 'same-origin');
  assert.equal(page.fetches[0].options.cache, 'no-cache');
  assert.equal(page.fetches[0].options.redirect, undefined);
  assert.equal(page.fetches[0].options.referrerPolicy, undefined);

  // 2. Same-origin blob URL fetches with credentials: same-origin; cross-origin blob is rejected.
  img.currentSrc = 'blob:https://www.zhixue.com/1111-2222';
  assert.equal((await page.send('capture')).paper.imageData, jpeg);
  assert.equal(page.fetches[1].options.credentials, 'same-origin');
  img.currentSrc = 'blob:https://evil.example/1111-2222';
  assert.equal(await page.send('capture'), null);

  // 3. Cross-subdomain *.zhixue.com delegates to background.js via lite:fetch-image first!
  img.currentSrc = 'https://img.zhixue.com/scan/answer.jpg';
  const bgCaptured = await page.send('capture');
  assert.equal(bgCaptured.paper.imageData, jpeg);
  assert.deepEqual(page.bgFetches, [{ type: 'lite:fetch-image', url: 'https://img.zhixue.com/scan/answer.jpg' }]);
  assert.equal(page.fetches.length, 2);

  // 3b. Cross-subdomain *.zhixue.com falls back to CORS fetch if background fetch fails.
  page.hooks.onBgFetch = async () => ({ ok: false });
  const bgFallback = await page.send('capture');
  assert.equal(bgFallback.paper.imageData, jpeg);
  assert.equal(page.fetches[2].options.mode, 'cors');
  assert.equal(page.fetches[2].options.credentials, 'omit');

  // 4. External HTTPS CDN (e.g. Aliyun OSS) fetches with mode: cors, credentials: omit first.
  img.currentSrc = 'https://oss-cn-beijing.aliyuncs.com/zhixue/answer.jpg?Expires=999';
  const cdnCaptured = await page.send('capture');
  assert.equal(cdnCaptured.paper.imageData, jpeg);
  assert.equal(page.fetches[3].options.mode, 'cors');
  assert.equal(page.fetches[3].options.credentials, 'omit');
  assert.equal(page.fetches[3].options.cache, 'no-cache');

  // 5. External HTTPS CDN and same-origin both fall back to offscreen canvas when fetch fails.
  page.hooks.onFetch = async () => { throw new TypeError('CORS blocked'); };
  page.hooks.canvasFallbackUrl = png;
  const fallbackCaptured = await page.send('capture');
  assert.equal(fallbackCaptured.paper.imageData, png);
  assert.equal(page.canvasDraws(), 1);
  img.currentSrc = 'https://www.zhixue.com/asset?fallback=1';
  const sameOriginFallback = await page.send('capture');
  assert.equal(sameOriginFallback.paper.imageData, png);
  assert.equal(page.canvasDraws(), 2);

  // 6. Non-HTTPS or credentialed URLs are strictly rejected with no fetches.
  const fetchCountBefore = page.fetches.length;
  for (const bad of [
    'http://oss-cn-beijing.aliyuncs.com/zhixue/answer.jpg',
    'https://user:pass@oss-cn-beijing.aliyuncs.com/zhixue/answer.jpg',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
  ]) {
    img.currentSrc = bad;
    assert.equal(await page.send('capture'), null);
  }
  assert.equal(page.fetches.length, fetchCountBefore);
});

test('commit performs zero HTTP image re-fetches so short-TTL signed URLs succeed cleanly', async () => {
  const page = fixture();
  const img = page.image('https://oss-cn-beijing.aliyuncs.com/signed.jpg?Expires=1');
  const score = page.input();
  const submit = page.button('提交分数');
  const prepared = await page.prepare([], 3);
  assert.ok(prepared.operationId);
  const fetchesAfterPrepare = page.fetches.length;
  // Simulate signed URL expiring before commit!
  page.hooks.onFetch = async () => { throw new Error('403 expired signed URL'); };
  const result = await page.commit(prepared.operationId);
  assert.equal(result.clicked, prepared.operationId);
  assert.equal(page.fetches.length, fetchesAfterPrepare);
  assert.equal(score.value, '3');
  assert.deepEqual(page.clicked, [submit]);
  // Verify src change is still caught before click without fetching.
  const second = await page.prepare([], 2).catch(() => null);
  assert.equal(second, null);
  assert.ok(img.currentSrc.startsWith('https://'));
});

test('visible explicit Zhixue completion wins and generic success or hidden notices do not', async () => {
  const page = fixture();
  page.image();
  page.notice('191 / 191 提交成功');
  page.notice('暂无待阅试卷', true);
  assert.equal((await page.send('probe')).ended, false);
  page.notice('90 / 91 本题阅卷任务已全部完成，您的剩余任务量已被其他老师评阅。');
  assert.equal((await page.send('probe')).ended, true);
  assert.equal((await page.send('capture')).ended, true);
  assert.equal((await page.send('observe')).origin, page.location.origin);
});

test('single score dispatches focus/keydown/input/keyup/change/blur and invokes submit once', async () => {
  const page = fixture();
  page.image();
  const score = page.input({ type: 'number', max: '4', step: '0.5' });
  const submit = page.button('提交分数');
  page.button('下一份');
  page.button('确认');
  const prepared = await page.prepare([], 1.5);
  assert.ok(prepared.operationId);
  assert.equal(score.value, '');
  assert.equal((await page.commit(prepared.operationId)).clicked, prepared.operationId);
  await page.commit(prepared.operationId);
  assert.equal(score.value, '1.5');
  assert.deepEqual(score.log, ['focus', 'keydown', 'input', 'keyup', 'change', 'blur']);
  assert.equal(score.events.find(e => e.type === 'keydown').key, '5');
  assert.equal(score.events.find(e => e.type === 'keyup').key, '5');
  assert.deepEqual(page.clicked, [submit]);
  assert.equal(page.wakes[0].clicked, prepared.operationId);
});

test('legacy keyup handler unlocks disabled submit button and placeholder/Element UI score inputs work safely', async () => {
  const page = fixture();
  page.image();
  // Placeholder input matching input[placeholder*="分"] + decoy excluded.
  const score = page.input({ tier: 'placeholder', name: '', className: '', placeholder: '请输入分数' });
  page.input({ tier: 'placeholder', name: '', className: '', placeholder: '自定义分值' });
  const submit = page.button('提交评分', { tagName: 'A', attrs: { href: 'javascript:void(0)' } });
  submit.disabled = true;
  score.onEvent = event => {
    if (event.type === 'keyup' && score.value === '4') submit.disabled = false;
  };
  const prepared = await page.prepare([], 4);
  assert.ok(prepared.operationId);
  assert.equal((await page.commit(prepared.operationId)).clicked, prepared.operationId);
  assert.deepEqual(page.clicked, [submit]);

  // Element UI input.el-input__inner inside panel or with score hint is matched; generic search input is rejected.
  const elPage = fixture();
  elPage.image();
  const panel = { contains: el => el === elInput };
  elPage.input({ tier: 'scoped', name: '', className: 'el-input__inner', placeholder: '搜索学生' });
  const elInput = elPage.input({ tier: 'scoped', name: '', className: 'el-input__inner', placeholder: '' });
  elInput.panel = panel;
  const elSubmit = elPage.button('提交(Enter)', { primarySubmit: true, panel });
  const elPrepared = await elPage.prepare([], 3);
  assert.ok(elPrepared.operationId);
  assert.equal((await elPage.commit(elPrepared.operationId)).clicked, elPrepared.operationId);
  assert.equal(elInput.value, '3');
  assert.deepEqual(elPage.clicked, [elSubmit]);

  // Element UI input.el-input__inner outside panel with score hint (aria-label) also matches.
  const hintPage = fixture();
  hintPage.image();
  hintPage.input({ tier: 'scoped', name: '', className: 'el-input__inner', placeholder: '搜索学生' });
  const hinted = hintPage.input({ tier: 'scoped', name: '', className: 'el-input__inner', placeholder: '', 'aria-label': '得分' });
  hintPage.button('提交分数');
  const hintPrepared = await hintPage.prepare([], 5);
  assert.ok(hintPrepared.operationId);
  assert.equal((await hintPage.commit(hintPrepared.operationId)).clicked, hintPrepared.operationId);
  assert.equal(hinted.value, '5');
});

test('expanded submit buttons accept role=button / anchor / scoped primary controls and exclude next-paper links', async () => {
  const page = fixture();
  page.image();
  page.input();
  // Excluded navigation link even if labeled 提交分数!
  page.button('提交分数', { tagName: 'A', attrs: { href: '/marking/next' } });
  page.button('下一份', { primarySubmit: true });
  page.button('继续批改', { primarySubmit: true });
  const roleBtn = page.button('提交分数', { tagName: 'DIV', attrs: { role: 'button' } });
  const prepared = await page.prepare([], 2);
  assert.ok(prepared.operationId);
  assert.equal((await page.commit(prepared.operationId)).clicked, prepared.operationId);
  assert.deepEqual(page.clicked, [roleBtn]);
});

test('hash-route params, opaque long/alphanumeric IDs, paperIndex keys and observe inputsEmpty work', async () => {
  const page = fixture();
  page.location.href = 'https://www.zhixue.com/marking/#/grade?topicId=topic_2026-abc123456789&paper=p_987654321';
  page.image();
  const score = page.input();
  page.button('提交分数');
  const obsEmpty = await page.send('observe');
  assert.equal(obsEmpty.paper.index, 'p_987654321');
  assert.equal(obsEmpty.paper.question, 'topic_2026-abc123456789');
  assert.equal(obsEmpty.paper.questionId, null);
  assert.equal(obsEmpty.paper.inputsEmpty, true);

  score.value = '2';
  const obsFilled = await page.send('observe');
  assert.equal(obsFilled.paper.inputsEmpty, false);

  // DOM question marker with long alphanumeric ID is exported.
  page.questionMarkers.push(new page.Element('DIV', { 'data-question-id': 'topic_2026-UUID_01' }));
  const captured = await page.send('capture');
  assert.equal(captured.paper.questionId, 'topic_2026-UUID_01');
  assert.equal(captured.paper.question, 'topic_2026-UUID_01');

  // Changing hash path changes routeKey while changing hash query keeps same routeKey.
  const routeA = captured.paper.routeKey;
  page.location.href = 'https://www.zhixue.com/marking/#/grade?topicId=topic_2026-abc123456789&index=42';
  const obsSameRoute = await page.send('observe');
  assert.equal(obsSameRoute.paper.index, '42');
  assert.equal(obsSameRoute.paper.routeKey, routeA);
  page.location.href = 'https://www.zhixue.com/marking/#/other?index=42';
  const obsDiffRoute = await page.send('observe');
  assert.notEqual(obsDiffRoute.paper.routeKey, routeA);
});

test('all blank scores are validated before modification and then mapped in decision order', async () => {
  const page = fixture();
  page.image();
  const first = page.input({ max: '4' });
  const second = page.input({ max: '2' });
  const decoy = page.input({ placeholder: '自定义分值' });
  const submit = page.button('提交分数');
  assert.equal((await page.prepare([{ id: 'B', score: 3 }])).wait, 'controls_unavailable');
  assert.equal((await page.prepare([{ id: 'B', score: 3 }, { id: 'A', score: 3 }])).wait, 'controls_unavailable');
  assert.deepEqual([first.value, second.value, decoy.value], ['', '', '']);
  const result = await page.prepare([{ id: 'B', score: 3 }, { id: 'A', score: 0 }]);
  assert.ok(result.operationId);
  await page.commit(result.operationId);
  assert.deepEqual([first.value, second.value, decoy.value], ['3', '0', '']);
  assert.deepEqual(page.clicked, [submit]);
});

test('ambiguous, unscoped and persistently disabled controls never authorize a click', async () => {
  const page = fixture();
  page.image();
  const score = page.input();
  const generic = page.button('提交', { primarySubmit: true });
  generic.strictSubmit = true;
  assert.equal((await page.prepare()).wait, 'controls_unavailable');
  const button = page.button('提交分数');
  button.disabled = true;
  const prepared = await page.prepare();
  assert.ok(prepared.operationId);
  assert.equal((await page.commit(prepared.operationId)).error, 'controls_unavailable');
  assert.equal(score.value, '2');
  assert.equal((await page.prepare()).wait, 'controls_unavailable');
  button.disabled = false;
  score.value = '';
  page.button('提交分数');
  assert.equal((await page.prepare()).wait, 'controls_unavailable');
  assert.equal(score.value, '');
  assert.deepEqual(page.clicked, []);
});

test('a unique native submit gated by a blank score is clicked only after it enables', async () => {
  const page = fixture();
  page.image();
  const score = page.input();
  const submit = page.button('提交分数');
  submit.disabled = true;
  assert.equal((await page.send('probe')).ready, true);
  score.onEvent = event => {
    if (event.type === 'change') setTimeout(() => { submit.disabled = false; }, 40);
  };
  const prepared = await page.prepare();
  assert.ok(prepared.operationId);
  assert.equal((await page.commit(prepared.operationId)).clicked, prepared.operationId);
  assert.deepEqual(page.clicked, [submit]);
});

test('a paper or target change blocks the one-shot click even during a native write', async () => {
  const page = fixture();
  const image = page.image();
  const score = page.input();
  const submit = page.button('提交分数');
  const first = await page.prepare();
  image.currentSrc = otherPng;
  assert.equal((await page.commit(first.operationId)).error, 'card_changed');
  assert.equal(score.value, '');
  const second = await page.prepare();
  score.onEvent = () => {
    if (!submit.hidden) {
      submit.hidden = true;
      page.button('提交分数');
    }
  };
  assert.equal((await page.commit(second.operationId)).error, 'controls_unavailable');
  assert.deepEqual(page.clicked, []);
});

test('a canvas repaint with the same DOM node cannot slip through before click', async () => {
  const page = fixture();
  const canvas = page.canvas();
  const score = page.input();
  page.button('提交分数');
  const prepared = await page.prepare();
  score.onEvent = () => { canvas.pixels = otherPng; };
  assert.equal((await page.commit(prepared.operationId)).error, 'card_changed');
  assert.deepEqual(page.clicked, []);
});

test('manual edits after preflight and messages from tab senders are ignored', async () => {
  const page = fixture();
  page.image();
  const score = page.input();
  page.button('提交分数');
  const prepared = await page.prepare();
  score.value = '3';
  assert.equal((await page.commit(prepared.operationId)).error, 'controls_unavailable');
  assert.equal(score.value, '3');
  assert.equal(await page.send('capture', {}, { id: 'extension-fixture', tab: { id: 1 } }), null);
  assert.deepEqual(page.clicked, []);
});
