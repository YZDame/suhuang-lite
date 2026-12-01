import { randomUUID } from 'node:crypto';

const EXECUTOR_TTL = 90_000;
const SUBMIT_TIMEOUT = 28_000;
const ACTIVE_PHASES = new Set(['capture', 'grading', 'ready', 'submitting', 'stopping']);
export const PAPER_KEY = /^[a-f0-9]{64}$/;
const QUESTION_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const OPAQUE_ID = /^[a-zA-Z0-9_-]{8,100}$/;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

const bridgeErrors = {
  capture_unavailable: '无法读取当前答题卡。请检查智学网页面和答题图片。',
  card_changed: '答卷已变化。本次运行已停止，请确认当前答卷后重新启动。',
  controls_unavailable: '当前页的分数输入框或提交按钮不可用。',
  submit_unconfirmed: '无法确认智学网是否已提交。请查看网页结果，系统会保留这份答卷的提交标记。',
  bridge_failure: 'Chrome 与本机阅卷服务的通信中断。',
};

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export class GradeDecisionError extends RequestError {
  constructor(message) {
    super(422, message);
  }
}

export function validateImage(dataUrl) {
  if (typeof dataUrl !== 'string' || dataUrl.length > 4 * Math.ceil(MAX_IMAGE_BYTES / 3) + 24) {
    throw new RequestError(422, '答题图片超过 6 MiB 或格式无效。');
  }
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) throw new RequestError(422, '答题图片需要 PNG、JPEG 或 WebP。');
  const [, mediaType, base64] = match;
  const bytes = Buffer.from(base64, 'base64');
  const imageSignatures = {
    'image/png': () => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/jpeg': () => bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    'image/webp': () => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP',
  };
  if (bytes.length > MAX_IMAGE_BYTES || bytes.toString('base64') !== base64 || !imageSignatures[mediaType]()) {
    throw new RequestError(422, '答题图片内容与格式不匹配。');
  }
  return { dataUrl, mediaType, bytes };
}

function runReport(run) {
  return {
    runId: run.id, questionId: run.spec.id, type: run.spec.type, maxScore: run.spec.maxScore,
    startedAt: run.startedAt, endedAt: run.endedAt, phase: run.phase, submitted: run.completed,
    reviewStop: run.reviewStop,
    scores: [...run.scores].sort(([a], [b]) => a - b).map(([score, count]) => ({ score, count })),
    confidence: { count: run.confidenceCount, sum: run.confidenceSum },
    blanks: (run.spec.blanks ?? []).map(({ id, maxScore }) => ({
      id, maxScore, total: run.blankTotals.get(id) ?? 0,
    })),
  };
}

export class RunController {
  constructor(journal, { now = Date.now } = {}) {
    this.journal = journal;
    this.now = now;
    this.executors = new Map();
    this.run = null;
  }

  sweep() {
    const now = this.now();
    for (const [id, executor] of this.executors) {
      if (now - executor.seen > EXECUTOR_TTL) this.executors.delete(id);
    }
    const run = this.run;
    if (!run || !ACTIVE_PHASES.has(run.phase)) return;
    if (run.phase === 'submitting' || run.phase === 'stopping') {
      if (now - run.claimedAt > SUBMIT_TIMEOUT) {
        run.blockedPaperKey = run.decision?.paperKey ?? null;
        this.finish(run, 'error', bridgeErrors.submit_unconfirmed);
      }
    } else if (!this.executors.has(run.executorId)) {
      this.finish(run, 'error', bridgeErrors.bridge_failure);
    }
  }

  status() {
    this.sweep();
    const run = this.run;
    const active = Boolean(run && ACTIVE_PHASES.has(run.phase));
    const elapsedEnd = active ? this.now() : (run?.endedAt ?? this.now());
    const averageMs = run && run.completed > 0 && Number.isFinite(run.startedAt)
      ? Math.max(1, Math.round((elapsedEnd - run.startedAt) / run.completed))
      : null;
    return {
      connected: this.executors.size > 0,
      readyTabs: [...this.executors.values()].filter(executor => executor.ready).length,
      phase: run?.phase ?? 'idle',
      active,
      completed: run?.completed ?? 0,
      averageMs,
      specName: run?.specName ?? null,
      lastScore: run?.lastDecision?.score ?? null,
      lastConfidence: run?.lastDecision?.confidence ?? null,
      lastReason: run?.lastDecision?.reason ?? null,
      lastBlanks: run?.lastDecision ? run.lastDecision.blanks.map(blank => ({ ...blank })) : null,
      blockedPaperKey: run?.blockedPaperKey ?? null,
      activeModel: run?.activeModel ?? null,
      reviewStop: Boolean(run?.reviewStop),
      error: run?.error ?? null,
      previewAvailable: Boolean(run?.imageData),
    };
  }

  clearBlockedPaperKey(paperKey) {
    if (this.run?.blockedPaperKey === paperKey) this.run.blockedPaperKey = null;
  }

  preview() {
    this.sweep();
    return { imageData: this.run?.imageData ?? null };
  }

  start({ spec, specName, grade, confidenceOverride = null, keepFlaggedPreview = true, activeModel = null }) {
    const status = this.status();
    if (status.active) throw new RequestError(409, '已有一轮阅卷正在运行。');
    if (status.readyTabs !== 1) {
      throw new RequestError(409, status.readyTabs === 0
        ? '请在 Chrome 打开智学网阅卷页，再点扩展图标连接该标签页。'
        : '检测到多个阅卷标签页，请只连接一个标签页。');
    }
    const [executorId] = [...this.executors].find(([, executor]) => executor.ready);
    this.run = {
      id: randomUUID(),
      executorId,
      spec,
      specName,
      grade,
      confidenceOverride,
      keepFlaggedPreview,
      activeModel,
      phase: 'capture',
      completed: 0,
      scores: new Map(),
      confidenceCount: 0,
      confidenceSum: 0,
      blankTotals: new Map(),
      startedAt: this.now(),
      endedAt: null,
      reviewStop: false,
    };
    return this.status();
  }

  stop() {
    this.sweep();
    const run = this.run;
    if (run?.phase === 'submitting') run.phase = 'stopping';
    else if (run && ACTIVE_PHASES.has(run.phase) && run.phase !== 'stopping') this.finish(run, 'stopped');
    return this.status();
  }

  dispose() {
    this.run?.abort?.abort();
    this.run = null;
    this.executors.clear();
  }

  finish(run, phase, error = null, { preserveImage = false, reviewStop = false } = {}) {
    run.abort?.abort();
    run.abort = undefined;
    run.decision = null;
    run.pendingDecision = null;
    if (!preserveImage) run.imageData = null;
    run.phase = phase;
    run.error = error;
    run.reviewStop = Boolean(reviewStop);
    run.endedAt = this.now();
    this.journal.saveRunStats?.(runReport(run));
  }

  handleBridge(body) {
    const { action, executorId, runId } = body;
    if (typeof executorId !== 'string' || !OPAQUE_ID.test(executorId)) {
      throw new RequestError(400, 'Chrome 连接身份无效。');
    }
    this.sweep();
    const run = this.run;
    if (action === 'poll') {
      if (this.executors.size >= 32 && !this.executors.has(executorId)) {
        throw new RequestError(429, 'Chrome 连接过多。');
      }
      this.executors.set(executorId, { seen: this.now(), ready: body.ready === true });
      if (run?.executorId !== executorId) return { phase: 'idle', runId: null, decision: null };
      return { phase: run.phase, runId: run.id, decision: run.phase === 'ready' ? run.decision : null };
    }
    if (!run || run.id !== runId || run.executorId !== executorId) {
      throw new RequestError(409, '这条消息不属于当前阅卷。');
    }
    switch (action) {
      case 'card':
        return this.acceptCard(run, body);
      case 'claim':
        return this.claim(run, body);
      case 'submitted':
        return this.submitted(run, body);
      case 'end':
        if (run.phase !== 'capture') throw new RequestError(409, '当前不在等待答卷阶段。');
        this.finish(run, 'completed');
        return { accepted: true };
      case 'fail':
        if (!ACTIVE_PHASES.has(run.phase)) return { accepted: false };
        if (body.code === 'submit_unconfirmed' || run.phase === 'submitting' || run.phase === 'stopping') {
          run.blockedPaperKey = run.decision?.paperKey ?? null;
        }
        this.finish(run, 'error', Object.hasOwn(bridgeErrors, body.code) ? bridgeErrors[body.code] : bridgeErrors.bridge_failure);
        return { accepted: true };
      default:
        throw new RequestError(400, '未知的 Chrome 桥操作。');
    }
  }

  acceptCard(run, { paperKey, imageData, questionId }) {
    if (run.phase !== 'capture') throw new RequestError(409, '当前不接收新的答题卡。');
    if (typeof paperKey !== 'string' || !PAPER_KEY.test(paperKey)) throw new RequestError(422, '答卷身份无效。');
    if (questionId != null && (typeof questionId !== 'string' || !QUESTION_ID.test(questionId))) {
      throw new RequestError(422, '智学网题目标识无效。');
    }
    if ((run.expectedPaperKey && run.expectedPaperKey !== paperKey)
      || (run.questionId && questionId && run.questionId !== questionId)) {
      this.finish(run, 'error', bridgeErrors.card_changed);
      return { accepted: false };
    }
    run.questionId ??= questionId;
    if (this.journal.hasClaim(paperKey)) {
      run.blockedPaperKey = paperKey;
      this.finish(run, 'error', '这份答卷已有提交标记。请先在智学网确认状态。');
      return { accepted: false };
    }
    let image;
    try {
      image = validateImage(imageData);
    } catch (error) {
      this.finish(run, 'error', error.message);
      throw error;
    }
    const abort = new AbortController();
    run.phase = 'grading';
    run.abort = abort;
    run.imageData = image.dataUrl;
    void this.gradeCard(run, paperKey, image, abort);
    return { accepted: true };
  }

  async gradeCard(run, paperKey, image, abort) {
    try {
      const decision = await run.grade({ spec: run.spec, image, signal: abort.signal });
      if (this.run !== run || run.abort !== abort || abort.signal.aborted) return;
      run.abort = undefined;
      const reason = typeof decision.reason === 'string' ? decision.reason : '';
      if (decision.reviewRequired === true) {
        run.lastDecision = {
          score: null,
          confidence: decision.confidence,
          reason,
          blanks: [],
          paperKey,
        };
        const ids = decision.uncertainBlankIds.join('、');
        const detail = reason ? `；理由：${reason}` : '';
        this.finish(run, 'error', `第 ${ids} 空无法确定，请人工复核当前答卷${detail}。`, {
          preserveImage: run.keepFlaggedPreview !== false, reviewStop: true,
        });
        return;
      }
      const blanks = Array.isArray(decision.blanks) ? decision.blanks.map(({ id, score }) => ({ id, score })) : [];
      const summary = {
        score: decision.score,
        confidence: decision.confidence,
        reason,
        blanks,
        paperKey,
      };
      const reviewThreshold = run.confidenceOverride ?? run.spec.reviewConfidenceThreshold ?? 0.9;
      const flaggedThreshold = run.spec.flaggedImageConfidenceThreshold ?? reviewThreshold;
      const matchedMarkers = (run.spec.reviewReasonMarkers ?? []).filter(marker => reason.includes(marker));
      const lowConfidence = decision.confidence < reviewThreshold;
      const hasMarkers = matchedMarkers.length > 0;
      if (lowConfidence || hasMarkers) {
        run.lastDecision = summary;
        const preserveImage = run.keepFlaggedPreview !== false && (decision.confidence < flaggedThreshold || hasMarkers);
        const thresholdSource = run.confidenceOverride != null ? '设置阈值' : 'Spec 阈值';
        const parts = lowConfidence
          ? [
              `模型置信度 ${decision.confidence.toFixed(2)} 低于${thresholdSource} ${reviewThreshold.toFixed(2)}`,
              `建议得分 ${decision.score}`,
              ...(hasMarkers ? [`触发复核词：${matchedMarkers.join('、')}`] : []),
            ]
          : [
              `模型评分理由触发复核词（${matchedMarkers.join('、')}），本次阅卷已停止`,
              `建议得分 ${decision.score}`,
              `置信度 ${decision.confidence.toFixed(2)}`,
            ];
        if (reason) parts.push(`理由：${reason}`);
        this.finish(run, 'error', `${parts.join('；')}。`, { preserveImage, reviewStop: true });
        return;
      }
      run.decision = { id: randomUUID(), paperKey, score: decision.score, blanks };
      run.pendingDecision = summary;
      run.phase = 'ready';
    } catch (error) {
      if (this.run !== run || run.abort !== abort || abort.signal.aborted) return;
      const reviewStop = error instanceof GradeDecisionError;
      this.finish(run, 'error', error instanceof RequestError ? error.message : '模型评分未完成。请检查模型设置后重新启动。', {
        preserveImage: reviewStop && run.keepFlaggedPreview,
        reviewStop,
      });
    }
  }

  claim(run, { decisionId, paperKey }) {
    const decision = run.decision;
    if (run.phase !== 'ready' || decision.id !== decisionId || decision.paperKey !== paperKey) {
      throw new RequestError(409, '当前答卷没有可用的提交许可。');
    }
    if (!this.journal.claim(paperKey, run.id)) {
      run.blockedPaperKey = paperKey;
      this.finish(run, 'error', '这份答卷已有提交标记。请先在智学网确认状态。');
      throw new RequestError(409, run.error);
    }
    run.phase = 'submitting';
    run.claimedAt = this.now();
    return { claimed: true };
  }

  submitted(run, { decisionId, paperKey, nextPaperKey, ended }) {
    const decision = run.decision;
    if (!['submitting', 'stopping'].includes(run.phase) || !decision || decision.id !== decisionId || decision.paperKey !== paperKey) {
      throw new RequestError(409, '没有对应的提交记录。');
    }
    if (ended !== true && (typeof nextPaperKey !== 'string' || !PAPER_KEY.test(nextPaperKey) || nextPaperKey === paperKey)) {
      throw new RequestError(422, '需要验证已翻到下一份答卷或队列已结束。');
    }
    const totals = {
      completed: run.completed + 1,
      lastDecision: run.pendingDecision ?? {
        score: decision.score,
        confidence: null,
        reason: '',
        blanks: decision.blanks.map(({ id, score }) => ({ id, score })),
        paperKey,
      },
      scores: new Map(run.scores),
      confidenceCount: run.confidenceCount,
      confidenceSum: run.confidenceSum,
      blankTotals: new Map(run.blankTotals),
    };
    totals.scores.set(decision.score, (totals.scores.get(decision.score) ?? 0) + 1);
    if (Number.isFinite(totals.lastDecision.confidence)) {
      totals.confidenceCount += 1;
      totals.confidenceSum += totals.lastDecision.confidence;
    }
    for (const { id, score } of decision.blanks) {
      totals.blankTotals.set(id, (totals.blankTotals.get(id) ?? 0) + score);
    }
    this.journal.confirm(paperKey, runReport({ ...run, ...totals }));
    Object.assign(run, totals);
    run.blockedPaperKey = null;
    run.decision = null;
    run.pendingDecision = null;
    run.imageData = null;
    if (run.phase === 'stopping') this.finish(run, 'stopped');
    else if (ended === true) this.finish(run, 'completed');
    else {
      run.expectedPaperKey = nextPaperKey;
      run.phase = 'capture';
    }
    return { accepted: true };
  }
}
