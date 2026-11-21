(() => {
  const answerSelectorTiers = [
    'img.enhance-definition-bright',
    'div[name="topicImg"] img, #imgMain img, #topicImgContent img, div[name="topicImg"] canvas, #imgMain canvas, #topicImgContent canvas',
    '.paper-img img, .answer-sheet img, .student-answer img, .marking-image img, .question-content img, img[src*="zhixue" i], img[src*="answer" i], img[src*="paper" i], .paper-img canvas, .answer-sheet canvas, .student-answer canvas, .marking-image canvas',
    'canvas.answer-canvas',
  ];
  const primaryScoreSelector = 'input[name="topicTxt"], input.topictxt_input, input.scores.fl';
  const placeholderScoreSelector = 'input[placeholder*="满分"], input[placeholder="分数"], input[placeholder*="分"]';
  const panelSelector = '.marking-panel, .score-panel, .grading-area, .operation-area, .marking_right, .topic_right, .mark_right, .score_box, .score-box, .give-score, .mark-panel, .scoring-panel, #markingRight';
  const scopedScoreSelector = [
    'input[name="score"]', 'input[name="finalScore"]', 'input.score-input',
    '.score-input input', 'input[placeholder*="score" i]', 'input[type="number"]',
    'input.el-input__inner',
  ].join(', ');
  const submitCandidateSelector = 'button, a, [role="button"], input[type="submit"], input[type="button"], .submit-btn, .submit-button, .btn-submit';
  const submitExcludedSelector = '.next-paper, .auto-next, .danger, a[href*="next" i]';
  const primarySubmitSelector = '.el-button--primary, .submit-button, .submit-btn, .btn-submit, button.submit-btn, button[name="submit"], [type="submit"]';
  const submitExcludedLabel = /下一份|继续批改/;
  const decoyScorePattern = /自定义|custom|搜索|查找|search|filter|跳转/i;
  const scoreHintPattern = /分|score|topicTxt|mark|grade/i;
  const questionIdPattern = /^[a-zA-Z0-9_-]{1,64}$/;
  const paperIndexPattern = /^[a-zA-Z0-9_-]{1,32}$/;
  const paperIndexKeys = ['paperIndex', 'paper_index', 'paperNo', 'paper', 'index'];
  const questionIdKeys = ['questionId', 'question_id', 'topicId', 'topic_id'];
  const ignoredSelector = 'script, style, template, [hidden], [aria-hidden="true"], [inert]';
  const completionPattern = /本题阅卷任务已全部完成|阅卷任务已全部完成|当前任务已全部完成|暂无待阅试卷/;
  const maxImageBytes = 6 * 1024 * 1024;
  const maxPixels = 16 * 1024 * 1024;

  function zhixueOrigin(address) {
    try {
      const url = new URL(address);
      const host = url.hostname;
      if (url.protocol === 'https:' && !url.port && !url.username && !url.password &&
          /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*zhixue\.com$/.test(host)) return url.origin;
    } catch {
      // Empty or unusable DOM sources are ignored.
    }
    return null;
  }

  function allowedHttpsUrl(address) {
    try {
      const url = new URL(address);
      if (url.protocol === 'https:' && !url.username && !url.password && url.hostname) return url.href;
    } catch {
      // Empty or unusable DOM sources are ignored.
    }
    return null;
  }

  function allowedImageSource(source) {
    if (typeof source !== 'string' || !source) return false;
    if (source.startsWith('data:')) return /^data:image\/(?:png|jpeg|webp);base64,/i.test(source);
    if (source.startsWith('blob:')) return source.startsWith(`blob:${location.origin}/`);
    return Boolean(allowedHttpsUrl(source));
  }

  function visible(element) {
    if (!element?.isConnected || !element.getClientRects().length || element.closest(ignoredSelector)) return false;
    const style = getComputedStyle(element);
    if (style.visibility !== 'visible') return false;
    for (let node = element; node; node = node.parentElement) {
      if (getComputedStyle(node).opacity === '0') return false;
    }
    return true;
  }

  function usable(element) {
    return visible(element) && !element.matches(':disabled, [aria-disabled="true"]') &&
      getComputedStyle(element).pointerEvents !== 'none';
  }

  function completed() {
    if (!document.body) return false;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (completionPattern.test(node.textContent.replace(/\s+/g, '')) && visible(node.parentElement)) return true;
    }
    return false;
  }

  function dimensions(element) {
    return element.tagName === 'CANVAS'
      ? [element.width, element.height]
      : [element.naturalWidth, element.naturalHeight];
  }

  function answerCandidate(element) {
    if (!visible(element)) return false;
    const [width, height] = dimensions(element);
    if (element.tagName === 'CANVAS') return width >= 200 && height >= 50;
    if (!element.complete) return true;
    return width >= 200 && height >= 50;
  }

  function answer() {
    for (const selector of answerSelectorTiers) {
      const matches = Array.from(document.querySelectorAll(selector)).filter(answerCandidate);
      if (!matches.length) continue;
      if (matches.length !== 1) return null;
      const element = matches[0];
      const [width, height] = dimensions(element);
      if (width < 200 || height < 50 || width * height > maxPixels) return null;
      if (element.tagName === 'CANVAS') return element;
      if (!element.complete) return null;
      const source = element.currentSrc || element.src;
      return allowedImageSource(source) ? element : null;
    }
    return null;
  }

  function cleanMarker(value, pattern) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return pattern.test(trimmed) ? trimmed : null;
  }

  function hashParams(url) {
    const hash = url.hash || '';
    const queryIndex = hash.indexOf('?');
    if (queryIndex < 0) return null;
    return new URLSearchParams(hash.slice(queryIndex + 1));
  }

  function urlMarker(url, keys, pattern) {
    const hash = hashParams(url);
    for (const key of keys) {
      const fromSearch = cleanMarker(url.searchParams.get(key), pattern);
      if (fromSearch !== null) return fromSearch;
      const fromHash = cleanMarker(hash?.get(key) ?? null, pattern);
      if (fromHash !== null) return fromHash;
    }
    return null;
  }

  function domMarker(selector, attributes, pattern) {
    const values = new Set();
    for (const element of document.querySelectorAll(selector)) {
      const raw = attributes.map(attribute => element.getAttribute(attribute)).find(Boolean) ?? element.value;
      const value = cleanMarker(raw, pattern);
      if (value !== null) values.add(value);
    }
    return values.size === 1 ? values.values().next().value : null;
  }

  function context() {
    const url = new URL(location.href);
    const index = domMarker(
      '[data-paper-index], [data-paperindex], input[name="paperIndex"], input[name="paper_index"]',
      ['data-paper-index', 'data-paperindex'],
      paperIndexPattern,
    ) ?? urlMarker(url, paperIndexKeys, paperIndexPattern);
    const questionId = domMarker(
      '[data-question-id], [data-questionid], [data-topic-id], input[name="questionId"], input[name="topicId"]',
      ['data-question-id', 'data-questionid', 'data-topic-id'],
      questionIdPattern,
    );
    const question = questionId ?? urlMarker(url, questionIdKeys, questionIdPattern);
    return { index, question, questionId };
  }

  function hasScoreHint(element) {
    return scoreHintPattern.test([
      element.placeholder, element.name, element.getAttribute('aria-label'), element.className,
    ].filter(Boolean).join(' '));
  }

  function isElInput(element) {
    return Boolean(element.classList?.contains('el-input__inner') ||
      (typeof element.className === 'string' && /\bel-input__inner\b/.test(element.className)));
  }

  function inputs() {
    const candidate = element => visible(element) && ['text', 'number', 'tel', ''].includes(element.type) &&
      !decoyScorePattern.test([
        element.placeholder, element.name, element.className, element.value, element.getAttribute('aria-label'),
      ].filter(Boolean).join(' '));
    const primary = Array.from(document.querySelectorAll(primaryScoreSelector)).filter(candidate);
    if (primary.length) return primary;
    const byPlaceholder = Array.from(document.querySelectorAll(placeholderScoreSelector)).filter(candidate);
    if (byPlaceholder.length) return byPlaceholder;
    return Array.from(document.querySelectorAll(scopedScoreSelector))
      .filter(element => candidate(element) && (
        element.closest(panelSelector)
        || hasScoreHint(element)
        || element.type === 'number'
        || element.getAttribute('max') !== null
        || element.getAttribute('step') !== null
      ));
  }

  function deduplicateNested(elements) {
    return elements.filter(el => !elements.some(other => other !== el && typeof other.contains === 'function' && other.contains(el)));
  }

  function submitButton(scoreInputs) {
    const buttons = Array.from(document.querySelectorAll(submitCandidateSelector)).filter(button => {
      if (!visible(button) || button.closest(submitExcludedSelector)) return false;
      const label = (button.tagName === 'INPUT' ? button.value : button.innerText || button.textContent || '').replace(/\s+/g, '');
      return Boolean(label) && !submitExcludedLabel.test(label);
    });
    const explicit = deduplicateNested(buttons.filter(button => {
      const label = (button.tagName === 'INPUT' ? button.value : button.innerText || button.textContent || '').replace(/\s+/g, '');
      return /^(?:提交分数|提交评分|打分提交)(?:[（(]enter[）)])?$/i.test(label);
    }));
    if (explicit.length === 1) return explicit[0];
    if (explicit.length > 1) return null;
    const scoped = deduplicateNested(buttons.filter(button => {
      const label = (button.tagName === 'INPUT' ? button.value : button.innerText || button.textContent || '').replace(/\s+/g, '');
      if (!/^(?:提交|确认提交)(?:[（(]enter[）)])?$/i.test(label)) return false;
      if (!button.matches(primarySubmitSelector)) return false;
      const panel = button.closest(panelSelector);
      return scoreInputs.every(input => (button.form && button.form === input.form) || (panel && panel.contains(input)));
    }));
    return scoped.length === 1 ? scoped[0] : null;
  }

  function locateControls() {
    const scoreInputs = inputs();
    if (!scoreInputs.length || !scoreInputs.every(input => usable(input) && !input.readOnly)) return null;
    const button = submitButton(scoreInputs);
    return button ? { scoreInputs, button } : null;
  }

  function controls() {
    const targets = locateControls();
    if (!targets) return null;
    const { button, scoreInputs } = targets;
    if (usable(button) || (visible(button) && scoreInputs.some(input => !input.value.trim()))) {
      return targets;
    }
    return null;
  }

  function decimalLimit(input, name) {
    const raw = input.getAttribute(name)?.trim();
    return raw && Number.isFinite(Number(raw)) ? Number(raw) : null;
  }

  function allowedValue(input, score) {
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0) return false;
    const value = String(score);
    if (!/^\d+(?:\.\d+)?$/.test(value)) return false;
    if (input.maxLength >= 0 && value.length > input.maxLength) return false;
    const min = decimalLimit(input, 'min');
    const max = decimalLimit(input, 'max');
    if ((min !== null && score < min) || (max !== null && score > max)) return false;
    const step = decimalLimit(input, 'step');
    if (step > 0 && input.type === 'number') {
      const steps = (score - (min ?? decimalLimit(input, 'value') ?? 0)) / step;
      if (Math.abs(steps - Math.round(steps)) > 1e-8) return false;
    }
    return true;
  }

  function plan(decision) {
    const targets = controls();
    if (!targets) return null;
    const scores = decision.blanks.length ? decision.blanks.map(blank => blank.score) : [decision.score];
    if (scores.length !== targets.scoreInputs.length || !targets.scoreInputs.every((input, index) => allowedValue(input, scores[index]))) return null;
    return { ...targets, scores };
  }

  function sameControls(target) {
    const current = locateControls();
    return current?.button === target.button && current.scoreInputs.length === target.scoreInputs.length &&
      current.scoreInputs.every((input, index) => input === target.scoreInputs[index]);
  }

  function keyEvent(type, key) {
    const EventCtor = typeof KeyboardEvent === 'function' ? KeyboardEvent : Event;
    return new EventCtor(type, { bubbles: true, cancelable: true, key });
  }

  function writeScores(target, samePaper) {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const [index, input] of target.scoreInputs.entries()) {
      if (!samePaper() || !sameControls(target)) return false;
      input.focus({ preventScroll: true });
      if (!samePaper(true) || !sameControls(target)) return false;
      const value = String(target.scores[index]);
      const key = value[value.length - 1] ?? '';
      input.dispatchEvent(keyEvent('keydown', key));
      if (!input.isConnected || !samePaper(true) || !sameControls(target)) return false;
      set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      if (!input.isConnected) return false;
      input.dispatchEvent(keyEvent('keyup', key));
      if (!input.isConnected) return false;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      if (document.activeElement === input) input.blur();
    }
    return matchesScores(target);
  }

  function matchesScores(target) {
    return sameControls(target) && target.scoreInputs.every((input, index) =>
      /^\d+(?:\.\d+)?$/.test(input.value) && Number(input.value) === target.scores[index]);
  }

  function snapshot(element) {
    const { index, question, questionId } = context();
    const [width, height] = dimensions(element);
    return {
      element, width, height, index, question, questionId, href: location.href,
      source: element.tagName === 'IMG' ? element.currentSrc || element.src : null,
    };
  }

  function sameSnapshot(old, checkPixels = false) {
    if (completed() || answer() !== old.element) return false;
    const now = snapshot(old.element);
    if (!['source', 'width', 'height', 'href', 'index', 'question', 'questionId'].every(key => now[key] === old[key])) return false;
    if (!checkPixels || old.canvasData === undefined) return true;
    try {
      return old.element.toDataURL('image/png') === old.canvasData;
    } catch {
      return false;
    }
  }

  function dataBytes(data) {
    if (data.length > 4 * Math.ceil(maxImageBytes / 3) + 24) return null;
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(data);
    if (match?.[0].length !== data.length || match[2].length % 4) return null;
    const binary = atob(match[2]);
    if (binary.length > maxImageBytes) return null;
    return Uint8Array.from(binary, character => character.charCodeAt(0));
  }

  function base64(bytes) {
    const chunks = [];
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
    }
    return btoa(chunks.join(''));
  }

  function imageType(bytes) {
    if (!(bytes instanceof Uint8Array)) return null;
    if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return 'png';
    if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
    if (bytes.length >= 12 && [82, 73, 70, 70].every((value, index) => bytes[index] === value) &&
        [87, 69, 66, 80].every((value, index) => bytes[index + 8] === value)) return 'webp';
    return null;
  }

  async function readResponse(response) {
    if (!response?.ok || !response.body || Number(response.headers.get('Content-Length')) > maxImageBytes) return null;
    if (response.url) {
      try {
        const finalUrl = new URL(response.url);
        if (finalUrl.protocol !== 'https:' && !response.url.startsWith(`blob:${location.origin}/`)) return null;
      } catch {
        return null;
      }
    }
    const chunks = [];
    let length = 0;
    const reader = response.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > maxImageBytes) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  }

  function canvasBytes(frame) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = frame.width;
      canvas.height = frame.height;
      const renderer = canvas.getContext('2d');
      if (!renderer) return null;
      renderer.drawImage(frame.element, 0, 0);
      return dataBytes(canvas.toDataURL('image/png'));
    } catch {
      // A cross-origin image may be displayed while its pixels are unavailable to canvas.
      return null;
    }
  }

  async function fetchBytes(url, options) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        cache: 'no-cache',
        signal: AbortSignal.timeout(10_000),
        ...options,
      });
      const bytes = await readResponse(response);
      return bytes && imageType(bytes) ? bytes : null;
    } catch {
      return null;
    }
  }

  async function backgroundFetchBytes(url) {
    try {
      if (!chrome?.runtime?.sendMessage) return null;
      const reply = await chrome.runtime.sendMessage({ type: 'lite:fetch-image', url });
      const bytes = typeof reply?.imageData === 'string' ? dataBytes(reply.imageData) : null;
      return bytes && imageType(bytes) ? bytes : null;
    } catch {
      return null;
    }
  }

  async function readImage(frame) {
    if (frame.source?.startsWith('data:')) return dataBytes(frame.source);
    if (!frame.source) {
      frame.canvasData = frame.element.toDataURL('image/png');
      return dataBytes(frame.canvasData);
    }
    const source = frame.source;
    const isSameOriginBlob = source.startsWith(`blob:${location.origin}/`);
    const zhixue = zhixueOrigin(source);
    if (isSameOriginBlob || (zhixue && zhixue === location.origin)) {
      const bytes = await fetchBytes(source, { credentials: 'same-origin' });
      return bytes ?? canvasBytes(frame);
    }
    if (zhixue) {
      const bgBytes = await backgroundFetchBytes(source);
      if (bgBytes) return bgBytes;
      const corsBytes = await fetchBytes(source, { mode: 'cors', credentials: 'omit' });
      return corsBytes ?? canvasBytes(frame);
    }
    if (allowedHttpsUrl(source)) {
      const corsBytes = await fetchBytes(source, { mode: 'cors', credentials: 'omit' });
      return corsBytes ?? canvasBytes(frame);
    }
    return null;
  }

  async function digest(bytes) {
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      value => value.toString(16).padStart(2, '0')).join('');
  }

  function routeIdentity(href) {
    const url = new URL(href);
    const hashPath = (url.hash || '').split('?')[0];
    return hashPath ? `${url.pathname}${hashPath}` : url.pathname;
  }

  async function completionContext() {
    const href = location.href;
    const origin = zhixueOrigin(href);
    const { question } = context();
    const routeKey = await digest(new TextEncoder().encode(routeIdentity(href)));
    if (!origin || href !== location.href || question !== context().question || !completed()) return null;
    return { origin, routeKey, question };
  }

  async function readPaper(includeImage = false) {
    try {
      const origin = zhixueOrigin(location.href);
      const element = origin && !completed() && answer();
      if (!element) return null;
      const frame = snapshot(element);
      const bytes = await readImage(frame);
      const type = bytes && imageType(bytes);
      if (!type) return null;
      const imageHash = await digest(bytes);
      const encoder = new TextEncoder();
      const paperKey = await digest(encoder.encode(JSON.stringify([origin, frame.index, frame.question, imageHash])));
      const assetKey = frame.source?.startsWith('data:') ? imageHash : frame.source && await digest(encoder.encode(frame.source));
      const routeKey = await digest(encoder.encode(routeIdentity(frame.href)));
      if (!sameSnapshot(frame, true)) return null;
      const scoreInputs = inputs();
      const inputsEmpty = scoreInputs.length > 0 && scoreInputs.every(input => !input.value.trim());
      const paper = {
        origin, paperKey, imageHash, assetKey, routeKey,
        index: frame.index, question: frame.question, questionId: frame.questionId, inputsEmpty,
      };
      if (includeImage) paper.imageData = `data:image/${type};base64,${base64(bytes)}`;
      return { paper, frame };
    } catch {
      return null;
    }
  }

  globalThis.suhuangLiteZhixue = {
    zhixueOrigin, answer, completed, completionContext, controls, plan, sameControls, writeScores,
    matchesScores, readPaper, sameSnapshot, submitEnabled: target => usable(target.button),
  };
})();
