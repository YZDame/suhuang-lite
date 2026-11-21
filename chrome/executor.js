import { BridgeError, hexKey, opaqueId, validImageData, validPaperIndex, validPoll, validQuestionId } from './bridge.js';

export const activePhases = new Set(['capture', 'grading', 'ready', 'submitting', 'stopping']);
const reportPhases = new Set(['submitting', 'stopping']);
const pageWaitMs = 12_000;
const submitWaitMs = 20_000;
const nextStableMs = 750;

function validPaper(paper) {
  return Boolean(paper) && typeof paper.origin === 'string' && hexKey(paper.paperKey) && hexKey(paper.imageHash) &&
    hexKey(paper.routeKey) && (paper.assetKey === null || hexKey(paper.assetKey)) &&
    validPaperIndex(paper.index) && validQuestionId(paper.question) && validQuestionId(paper.questionId) &&
    (paper.inputsEmpty === undefined || typeof paper.inputsEmpty === 'boolean');
}

export function isNextPaper(prior, current) {
  if (!validPaper(current) || current.origin !== prior.origin || current.paperKey === prior.paperKey ||
      current.imageHash === prior.imageHash || (prior.question !== null && current.question !== prior.question)) return false;
  const indexChanged = prior.index !== null && current.index !== null && current.index !== prior.index;
  if (prior.index !== null && !indexChanged) return false;
  if (current.routeKey !== prior.routeKey && !(indexChanged && prior.question !== null)) return false;
  if (indexChanged) return true;
  if (current.assetKey !== null && current.assetKey !== prior.assetKey) return true;
  return current.inputsEmpty === true;
}

function sameDecision(first, second) {
  return first.id === second.id && first.paperKey === second.paperKey && first.score === second.score &&
    first.blanks.length === second.blanks.length && first.blanks.every((blank, index) =>
      blank.id === second.blanks[index].id && blank.score === second.blanks[index].score);
}

export function createExecutor({ load, save, page, request, now = Date.now, newId = () => crypto.randomUUID() }) {
  async function poll(attachment, ready) {
    const state = await request(attachment, 'poll', { ready });
    if (!validPoll(state)) throw new BridgeError(null);
    return state;
  }

  async function attach(tabId) {
    const current = await load();
    if (current?.tabId === tabId) {
      if (current.pending || activePhases.has(current.phase)) {
        return { ok: true, phase: current.phase, pageReady: current.pageReady === true };
      }
      try {
        const state = await poll(current, current.pageReady === true);
        current.phase = state.phase;
        current.runId = state.runId;
        current.offline = false;
        await save(current);
        return { ok: true, phase: current.phase, pageReady: current.pageReady === true };
      } catch {
        current.offline = true;
        await save(current);
        return { ok: false, error: 'bridge_failure' };
      }
    }
    if (current?.pending || activePhases.has(current?.phase)) return { ok: false, error: 'attachment_busy' };
    const attachment = { tabId, executorId: newId(), phase: 'idle', runId: null, pageReady: false };
    try {
      const state = await poll(attachment, false);
      if (current) {
        const oldState = await poll(current, false).catch(() => null);
        if (activePhases.has(oldState?.phase)) return { ok: false, error: 'attachment_busy' };
      }
      attachment.phase = state.phase;
      attachment.runId = state.runId;
      await save(attachment);
      return { ok: true, phase: state.phase, pageReady: false };
    } catch {
      return { ok: false, error: 'bridge_failure' };
    }
  }

  async function detach() {
    const current = await load();
    if (!current) return { ok: true };
    if (current.pending || activePhases.has(current.phase)) return { ok: false, error: 'attachment_busy' };
    const latest = await poll(current, false).catch(() => null);
    if (activePhases.has(latest?.phase)) {
      current.phase = latest.phase;
      current.runId = latest.runId;
      await save(current);
      return { ok: false, error: 'attachment_busy' };
    }
    await save(null);
    return { ok: true };
  }

  async function fail(attachment, runId, code) {
    await request(attachment, 'fail', { runId, code });
    attachment.phase = 'error';
    attachment.waiting = null;
    attachment.pending = null;
    attachment.expectedNext = null;
    await save(attachment);
  }

  async function waitForPage(attachment, state, code) {
    if (attachment.waiting?.runId !== state.runId || attachment.waiting.phase !== state.phase) {
      attachment.waiting = { runId: state.runId, phase: state.phase, since: now() };
      await save(attachment);
    } else if (now() - attachment.waiting.since >= pageWaitMs) {
      await fail(attachment, state.runId, code);
    }
  }

  async function capture(attachment, state, probe) {
    if (probe?.ended) {
      await request(attachment, 'end', { runId: state.runId });
      return;
    }
    if (!probe?.ready) {
      await waitForPage(attachment, state, 'capture_unavailable');
      return;
    }
    const result = await page(attachment, 'capture');
    if (result?.ended) {
      await request(attachment, 'end', { runId: state.runId });
      return;
    }
    const paper = result?.paper;
    if (!validPaper(paper) || !validImageData(paper.imageData)) {
      await waitForPage(attachment, state, 'capture_unavailable');
      return;
    }
    if (attachment.expectedNext?.runId === state.runId && attachment.expectedNext.paperKey !== paper.paperKey) {
      await fail(attachment, state.runId, 'card_changed');
      return;
    }
    const fields = { runId: state.runId, paperKey: paper.paperKey, imageData: paper.imageData };
    if (paper.questionId !== null) fields.questionId = paper.questionId;
    await request(attachment, 'card', fields);
    attachment.expectedNext = null;
    attachment.waiting = null;
    await save(attachment);
  }

  async function prepare(attachment, state) {
    const result = await page(attachment, 'prepare', { decision: state.decision });
    if (result?.error === 'card_changed') {
      await fail(attachment, state.runId, 'card_changed');
      return;
    }
    if (!opaqueId(result?.operationId) || !validPaper(result?.paper)) {
      await waitForPage(attachment, state, result?.wait === 'capture_unavailable' ? result.wait : 'controls_unavailable');
      return;
    }
    if (result.paper.paperKey !== state.decision.paperKey) {
      await fail(attachment, state.runId, 'card_changed');
      return;
    }
    const latest = await poll(attachment, true);
    if (latest.phase !== 'ready' || latest.runId !== state.runId || !sameDecision(latest.decision, state.decision)) return;
    const keys = { runId: state.runId, decisionId: state.decision.id, paperKey: state.decision.paperKey };
    attachment.waiting = null;
    const pending = { keys, paper: result.paper, operationId: result.operationId, stage: 'claiming', until: now() + submitWaitMs };
    // Losing a claim response can leave the host in submitting. Persist before making the claim.
    attachment.pending = pending;
    await save(attachment);
    const claim = await request(attachment, 'claim', keys);
    if (claim?.claimed !== true) throw new BridgeError(null);
    const current = await poll(attachment, true);
    if (current.runId !== keys.runId || current.phase !== 'submitting' ||
        (current.decision && !sameDecision(current.decision, state.decision))) return;
    pending.stage = 'dispatch';
    attachment.phase = 'submitting';
    // Only this invocation sends commit. Recovery uses the journal to observe and report.
    await save(attachment);
    const response = await page(attachment, 'commit', { operationId: pending.operationId, until: pending.until });
    if (response?.clicked === pending.operationId) {
      pending.stage = 'clicked';
      await save(attachment);
    } else if (response?.error === 'card_changed' || response?.error === 'controls_unavailable') {
      await fail(attachment, keys.runId, response.error);
    }
  }

  async function finishReport(attachment, pending, sent) {
    if (sent && !pending.report.ended) {
      attachment.expectedNext = { runId: pending.keys.runId, paperKey: pending.report.nextPaperKey };
    }
    attachment.pending = null;
    await save(attachment);
  }

  async function report(attachment, pending) {
    await request(attachment, 'submitted', { ...pending.keys, ...pending.report });
    await finishReport(attachment, pending, true);
  }

  async function recover(attachment, state) {
    const pending = attachment.pending;
    if (state.runId !== pending.keys.runId || !activePhases.has(state.phase)) {
      await finishReport(attachment, pending, false);
      return;
    }
    if (pending.report && state.phase === 'capture') {
      await finishReport(attachment, pending, true);
      return;
    }
    if (now() >= pending.until) {
      const code = pending.stage === 'claiming' && state.phase === 'ready' ? 'bridge_failure' : 'submit_unconfirmed';
      await fail(attachment, pending.keys.runId, code);
      return;
    }
    if (pending.stage !== 'clicked' || !reportPhases.has(state.phase)) return;
    if (pending.report) {
      await report(attachment, pending);
      return;
    }
    const observation = await page(attachment, 'observe');
    const prior = pending.paper;
    const sameQueue = observation?.origin === prior.origin &&
      (observation.question !== null && prior.question !== null ? observation.question === prior.question :
        observation.routeKey === prior.routeKey);
    if (observation?.ended && sameQueue) {
      pending.report = { nextPaperKey: null, ended: true };
    } else if (isNextPaper(pending.paper, observation?.paper)) {
      const key = observation.paper.paperKey;
      if (pending.next?.key !== key) pending.next = { key, since: now() };
      else if (now() - pending.next.since >= nextStableMs) pending.report = { nextPaperKey: key, ended: false };
    } else {
      pending.next = null;
    }
    await save(attachment);
    if (pending.report && now() < pending.until) await report(attachment, pending);
  }

  async function noteClick(tabId, executorId, operationId) {
    const attachment = await load();
    if (!attachment || attachment.tabId !== tabId || executorId !== attachment.executorId) return false;
    const pending = attachment.pending;
    if (pending?.stage === 'dispatch' && operationId === pending.operationId) {
      pending.stage = 'clicked';
      await save(attachment);
    }
    return true;
  }

  async function tick(tabId, tabClosed = false) {
    const attachment = await load();
    if (!attachment || (tabId !== undefined && tabId !== attachment.tabId)) return;
    try {
      const probe = await page(attachment, 'probe');
      const pageReady = probe?.ready === true;
      const state = await poll(attachment, pageReady);
      const previousRun = attachment.runId;
      if (attachment.phase !== state.phase || previousRun !== state.runId || attachment.offline || attachment.pageReady !== pageReady) {
        attachment.pageReady = pageReady;
        attachment.phase = state.phase;
        attachment.runId = state.runId;
        attachment.offline = false;
        if (previousRun !== state.runId || !activePhases.has(state.phase)) {
          attachment.waiting = null;
          attachment.expectedNext = null;
        }
        await save(attachment);
      }
      if (tabClosed && state.runId && activePhases.has(state.phase)) {
        const pending = attachment.pending;
        let code = 'controls_unavailable';
        if (state.phase === 'capture') code = 'capture_unavailable';
        if (reportPhases.has(state.phase) || (pending && !pending.report)) code = 'submit_unconfirmed';
        if (pending?.report && reportPhases.has(state.phase)) {
          await report(attachment, pending);
          if (pending.report.ended) return;
          code = 'capture_unavailable';
        }
        await fail(attachment, state.runId, code);
      } else if (attachment.pending) await recover(attachment, state);
      else if (state.runId && state.phase === 'capture') await capture(attachment, state, probe);
      else if (state.runId && state.phase === 'ready') await prepare(attachment, state);
    } catch (error) {
      // Host conflicts can mean that another tick advanced, or that the operator stopped the run.
      if (error instanceof BridgeError && error.status === 409) return;
      attachment.offline = true;
      await save(attachment);
    }
  }

  return { attach, detach, noteClick, tick };
}
