import { bridgeRequest, fetchZhixueImage, zhixueOrigin } from './bridge.js';
import { activePhases, createExecutor } from './executor.js';

const storageKey = 'zhixueAttachment';
const alarmName = 'zhixueAttachment';
const fastPumpMs = 700;
const activePumpMs = 1200;
const fastPhases = new Set(['submitting', 'stopping']);

export function activePumpDelay(attachment) {
  if (!attachment || attachment.offline) return null;
  if (attachment.pending || fastPhases.has(attachment.phase)) return fastPumpMs;
  if (activePhases.has(attachment.phase)) return activePumpMs;
  return null;
}

export function initBackground(
  chromeApi,
  {
    request = bridgeRequest,
    fetchImage = fetchZhixueImage,
    setTimer = setTimeout,
    clearTimer = clearTimeout,
    now,
    newId,
  } = {},
) {
  const popupUrl = chromeApi.runtime.getURL('popup.html');

  async function load() {
    return (await chromeApi.storage.session.get(storageKey))[storageKey] ?? null;
  }

  async function save(attachment) {
    if (attachment) await chromeApi.storage.session.set({ [storageKey]: attachment });
    else await chromeApi.storage.session.remove(storageKey);
  }

  async function callPage(attachment, command, fields = {}) {
    const message = { ...fields, type: 'lite:page', command, executorId: attachment.executorId };
    try {
      const tab = await chromeApi.tabs.get(attachment.tabId);
      if (tab.status === 'loading' || tab.pendingUrl || !zhixueOrigin(tab.url)) return null;
      try {
        return await chromeApi.tabs.sendMessage(tab.id, message, { frameId: 0 });
      } catch {
        if (command !== 'probe') return null;
      }
      const [injected] = await chromeApi.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [0] },
        files: ['zhixue.js', 'content.js'],
      });
      const options = injected?.documentId ? { documentId: injected.documentId } : { frameId: 0 };
      return await chromeApi.tabs.sendMessage(tab.id, message, options);
    } catch {
      // A closed, loading or navigated tab has no available page executor.
      return null;
    }
  }

  const executor = createExecutor({ load, save, page: callPage, request, ...(now && { now }), ...(newId && { newId }) });
  let queue = Promise.resolve();
  let scheduled = false;
  let rerunPending = false;
  let rerunTabId;
  let pumpTimer = null;

  function serialize(task) {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }

  function clearPumpTimer() {
    if (pumpTimer !== null) {
      clearTimer(pumpTimer);
      pumpTimer = null;
    }
  }

  function cancelPump() {
    rerunPending = false;
    rerunTabId = undefined;
    clearPumpTimer();
  }

  function syncPumpTimer(attachment) {
    clearPumpTimer();
    const delay = activePumpDelay(attachment);
    if (delay === null) return;
    const tabId = attachment.tabId;
    pumpTimer = setTimer(() => {
      pumpTimer = null;
      schedulePump(tabId);
    }, delay);
  }

  function finishPump(attachment) {
    scheduled = false;
    if (rerunPending) {
      const nextTabId = rerunTabId;
      rerunPending = false;
      rerunTabId = undefined;
      schedulePump(nextTabId);
      return;
    }
    syncPumpTimer(attachment);
  }

  function schedulePump(tabId) {
    if (scheduled) {
      if (!rerunPending) {
        rerunPending = true;
        rerunTabId = tabId;
      } else if (rerunTabId !== tabId) {
        rerunTabId = undefined;
      }
      return;
    }
    scheduled = true;
    clearPumpTimer();
    serialize(async () => {
      let attachment = null;
      try {
        await executor.tick(tabId);
      } finally {
        attachment = await load().catch(() => null);
        finishPump(attachment);
      }
    }).catch(() => {});
  }

  async function ensureAlarm() {
    if (!await chromeApi.alarms.get(alarmName)) await chromeApi.alarms.create(alarmName, { periodInMinutes: 0.5 });
  }

  async function currentTab() {
    const [tab] = await chromeApi.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  async function status() {
    const [attachment, tab] = await Promise.all([load(), currentTab()]);
    if (!attachment) return { ok: true, connected: false, busy: false };
    if (attachment.offline || !attachment.pageReady) schedulePump(attachment.tabId);
    const busy = Boolean(attachment.pending || activePhases.has(attachment.phase));
    if (attachment.tabId !== tab?.id) return { ok: true, connected: true, otherTab: true, phase: attachment.phase, busy };
    return {
      ok: !attachment.offline,
      connected: true,
      phase: attachment.phase,
      busy,
      pageReady: attachment.pageReady === true && tab.status !== 'loading' && !tab.pendingUrl && Boolean(zhixueOrigin(tab.url)),
    };
  }

  async function attach() {
    const tab = await currentTab();
    if (!Number.isInteger(tab?.id) || !zhixueOrigin(tab.url)) return { ok: false, error: 'unsupported_tab' };
    const previous = await load();
    const result = await executor.attach(tab.id);
    if (result.ok) {
      if (previous && previous.tabId !== tab.id) await callPage(previous, 'stop');
      await ensureAlarm();
      schedulePump(tab.id);
      const latest = await load();
      return { ...result, connected: true, busy: Boolean(latest?.pending || activePhases.has(result.phase)) };
    }
    return result;
  }

  async function detach() {
    const current = await load();
    const result = await executor.detach();
    if (!result.ok) {
      if (result.error === 'attachment_busy' && current) schedulePump(current.tabId);
      return result;
    }
    cancelPump();
    await chromeApi.alarms.clear(alarmName);
    if (current) await callPage(current, 'stop');
    return { ok: true, connected: false, busy: false };
  }

  async function fetchImageForTab(tabId, url) {
    const attachment = await load();
    if (attachment?.tabId !== tabId || typeof url !== 'string' || !zhixueOrigin(url)) return { ok: false };
    const imageData = await fetchImage(url);
    return imageData ? { ok: true, imageData } : { ok: false };
  }

  function activeZhixueTabSender(sender) {
    return Number.isInteger(sender.tab?.id) && sender.frameId === 0 &&
      sender.documentLifecycle === 'active' && Boolean(zhixueOrigin(sender.url));
  }

  chromeApi.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chromeApi.runtime.id) return false;
    if (sender.url === popupUrl && !sender.tab) {
      if (message?.type === 'lite:attach') {
        serialize(() => attach()).then(reply, () => reply({ ok: false, error: 'bridge_failure' }));
        return true;
      }
      if (message?.type === 'lite:detach') {
        serialize(() => detach()).then(reply, () => reply({ ok: false, error: 'bridge_failure' }));
        return true;
      }
      if (message?.type === 'lite:status') {
        status().then(reply, () => reply({ ok: false, error: 'bridge_failure' }));
        return true;
      }
    }
    if (message?.type === 'lite:fetch-image' && activeZhixueTabSender(sender)) {
      fetchImageForTab(sender.tab.id, message.url).then(reply, () => reply({ ok: false }));
      return true;
    }
    if (message?.type !== 'lite:wake' || !activeZhixueTabSender(sender)) return false;
    const tabId = sender.tab.id;
    serialize(async () => {
      const active = await executor.noteClick(tabId, message.executorId, message.clicked);
      if (active) schedulePump(tabId);
      return { active };
    }).then(reply, () => reply({}));
    return true;
  });

  chromeApi.tabs.onUpdated.addListener((tabId, change) => {
    if (change.status !== 'complete' && !change.url) return;
    load().then(attachment => {
      if (attachment?.tabId === tabId) schedulePump(tabId);
    }, () => {});
  });

  chromeApi.tabs.onRemoved.addListener(tabId => {
    serialize(async () => {
      const attachment = await load();
      if (attachment?.tabId !== tabId) return;
      cancelPump();
      await executor.tick(tabId, true);
      await save(null);
      await chromeApi.alarms.clear(alarmName);
    }).catch(() => {});
  });

  chromeApi.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === alarmName) schedulePump();
  });

  chromeApi.runtime.onInstalled.addListener(() => {
    load().then(attachment => {
      if (!attachment) return;
      schedulePump(attachment.tabId);
      return ensureAlarm();
    }).catch(() => {});
  });

  return { schedulePump, cancelPump, status, attach, detach, fetchImageForTab };
}

if (globalThis.chrome?.runtime) initBackground(globalThis.chrome);
