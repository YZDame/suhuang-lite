(() => {
  if (globalThis.suhuangLiteContent) return;
  globalThis.suhuangLiteContent = true;

  let executorId = null;
  let pageActive = true;
  let prepared = null;
  let clicked = null;
  let heartbeat;
  let changed;
  let lastWake = 0;
  let observer;

  function wake(force = false) {
    if (!executorId || !pageActive || document.prerendering) return;
    if (!chrome?.runtime?.id) {
      stop();
      return;
    }
    if (!force && Date.now() - lastWake < 950) return;
    lastWake = Date.now();
    const binding = executorId;
    try {
      chrome.runtime.sendMessage({ type: 'lite:wake', executorId: binding, clicked }).then(reply => {
        if (reply?.active === false && executorId === binding) stop();
      }, () => {
        if (!chrome?.runtime?.id) stop();
      });
    } catch {
      stop();
    }
  }

  function stop() {
    clearInterval(heartbeat);
    clearTimeout(changed);
    changed = null;
    observer?.disconnect();
    executorId = null;
    prepared = null;
    clicked = null;
  }

  function bind(binding) {
    if (executorId === binding) return;
    stop();
    executorId = binding;
    heartbeat = setInterval(wake, 1400);
    observer = new MutationObserver(() => {
      if (changed) return;
      changed = setTimeout(() => {
        changed = null;
        wake();
      }, 150);
    });
    observer.observe(document.documentElement, {
      subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['src', 'srcset', 'hidden', 'class', 'style', 'disabled', 'aria-hidden', 'aria-disabled'],
    });
  }

  addEventListener('pagehide', () => {
    pageActive = false;
    prepared = null;
  });
  addEventListener('pageshow', () => {
    pageActive = true;
    wake(true);
  });
  addEventListener('popstate', () => wake());
  addEventListener('hashchange', () => wake());
  addEventListener('load', event => {
    if (event.target?.tagName === 'IMG') wake();
  }, true);

  async function handle(message) {
    const page = globalThis.suhuangLiteZhixue;
    if (!page || !pageActive || document.prerendering || !page.zhixueOrigin(location.href) || window !== window.top) return null;
    if (message.command === 'stop') {
      if (executorId === message.executorId) stop();
      return null;
    }
    bind(message.executorId);
    switch (message.command) {
      case 'probe': {
        const ended = page.completed();
        return { ready: ended || Boolean(page.answer() && page.controls()), ended };
      }
      case 'capture': {
        if (page.completed()) return { ended: true };
        if (!page.controls()) return null;
        const current = await page.readPaper(true);
        return pageActive && current && page.controls() && { paper: current.paper };
      }
      case 'observe': {
        if (page.completed()) {
          const details = await page.completionContext();
          return pageActive && details && { ended: true, ...details };
        }
        if (!page.controls()) return null;
        const current = await page.readPaper();
        return pageActive && current && page.controls() && { paper: current.paper };
      }
      case 'prepare': {
        prepared = null;
        const current = await page.readPaper();
        if (!current) return { wait: 'capture_unavailable' };
        if (current.paper.paperKey !== message.decision.paperKey) return { error: 'card_changed' };
        const target = page.plan(message.decision);
        if (!target) return { wait: 'controls_unavailable' };
        if (!pageActive || executorId !== message.executorId || !page.sameSnapshot(current.frame, true)) return { error: 'card_changed' };
        prepared = { operationId: crypto.randomUUID(), current, target, values: target.scoreInputs.map(input => input.value) };
        return { operationId: prepared.operationId, paper: current.paper };
      }
      case 'commit': {
        if (prepared?.operationId !== message.operationId || clicked === message.operationId) return { error: 'card_changed' };
        const { current, target, values } = prepared;
        prepared = null;
        const stillHere = (checkPixels = false) => pageActive && Date.now() < message.until &&
          executorId === message.executorId && page.sameSnapshot(current.frame, checkPixels);
        if (!stillHere(true)) return { error: 'card_changed' };
        if (!page.sameControls(target) || !target.scoreInputs.every((input, index) => input.value === values[index])) {
          return { error: 'controls_unavailable' };
        }
        if (!page.writeScores(target, stillHere)) return { error: stillHere(true) ? 'controls_unavailable' : 'card_changed' };
        if (!stillHere(true)) return { error: 'card_changed' };
        if (!page.submitEnabled(target)) {
          const deadline = Math.min(Date.now() + 500, message.until);
          while (!page.submitEnabled(target) && stillHere(true) && Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, Math.min(50, Math.max(0, deadline - Date.now()))));
          }
        }
        if (!stillHere(true)) return { error: 'card_changed' };
        if (!page.submitEnabled(target) || !page.matchesScores(target)) return { error: 'controls_unavailable' };
        if (!pageActive || Date.now() >= message.until) return null;
        clicked = message.operationId;
        try {
          target.button.click();
        } finally {
          wake(true);
        }
        return { clicked };
      }
      default:
        return null;
    }
  }

  try {
    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      if (!chrome?.runtime?.id || message?.type !== 'lite:page' || sender.id !== chrome.runtime.id || sender.tab) return false;
      handle(message).then(reply, () => reply(null));
      return true;
    });
  } catch {
    stop();
  }
})();
