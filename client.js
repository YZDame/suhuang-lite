window.__ModuleLoader__.load({
  id: 'dsh-suhuang-lite',
  factory(require) {
    const React = require('react');
    const { createElement: h, useEffect, useRef, useState } = React;
    const panelId = 'suhuang-lite';
    const ns = 'suhuang-lite';
    const messages = {
      zh: {
        title: '苏黄共阅轻量版', connected: '智学网已连接', disconnected: '智学网未连接', loading: '正在连接本机服务…',
        offline: '无法读取本机阅卷状态。', pair: '复制 Chrome 配对码', copied: '配对码已复制', code: 'Chrome 配对码',
        pairHelp: '在 Chrome 打开智学网阅卷页，点扩展图标并粘贴配对码，再连接当前标签页。',
        spec: '评分规范（.md）', tooLarge: 'Spec 超过 48 KiB。', fileType: '请选择 .md 文件。',
        fileEmpty: 'Spec 文件为空。', fileEncoding: 'Spec 需要使用 UTF-8 编码。',
        needTab: '请先连接一个智学网阅卷页。', needSpec: '请选择当前题目的 Spec。', needModel: '请先完成所选模型的配置。',
        codeVisible: '配对码已显示，可手动复制。', finishOne: '停止时，正在提交的一份可能先收尾。',
        model: '模型连接', api: '自填 DeepSeek API Key', harness: '使用 Harness 的 DeepSeek 账户',
        accountReady: 'Harness 已保存 DeepSeek 登录凭据。', accountOut: '请先在 Harness 登录 DeepSeek 账户。',
        accountUnavailable: '当前 Harness 配置没有可用的 DeepSeek 账户模型通道。',
        accountFiles: '账户模式会把答题图保存到 Harness 附件库，并可能通过 DeepSeek Files 上传。自填 API Key 模式使用内联图片。',
        key: 'DeepSeek API Key', save: '保存', remove: '移除', keySet: 'API Key 已保存。',
        start: '启动阅卷', stop: '停止', submitting: '正在提交，等待智学网翻页',
        dataUse: '启动后，答题图会发送给 DeepSeek Flash。扩展填分并点击一次智学网原生提交。',
        count: '已完成', lastScore: '最近得分', confidence: '置信度', blanks: '分空得分', reason: '评分理由',
        preview: '查看当前答题卡', hide: '关闭预览', image: '当前答题卡',
        blockedPaper: '被阻止的答卷标记', releaseThis: '解除此卷标记',
        showClaims: '最近提交标记', hideClaims: '收起提交标记', refresh: '刷新', noClaims: '暂无提交标记。',
        claimConfirmed: '已确认', claimUnconfirmed: '未确认', releaseClaim: '解除标记',
        releaseWarn: '请先在智学网确认该卷未提交后再解除。',
        idle: '等待启动', capture: '等待读取答题卡', grading: '正在评分', ready: '评分通过，准备提交',
        stopping: '正在停止，等待当前提交完成', stopped: '已停止', completed: '队列已完成', error: '阅卷已停止',
        multiple: '检测到多个已连接的阅卷标签页，请只保留一个。', requestError: '本机阅卷操作失败。',
      },
      en: {
        title: 'Suhuang Lite', connected: 'Zhixue connected', disconnected: 'Zhixue disconnected', loading: 'Connecting to the local service…',
        offline: 'Unable to read local grading status.', pair: 'Copy Chrome pairing code', copied: 'Pairing code copied', code: 'Chrome pairing code',
        pairHelp: 'Open a Zhixue grading page in Chrome. Click the extension icon, paste the code, and connect the current tab.',
        spec: 'Marking spec (.md)', tooLarge: 'The spec exceeds 48 KiB.', fileType: 'Choose a .md file.',
        fileEmpty: 'The spec file is empty.', fileEncoding: 'The spec must use UTF-8 encoding.',
        needTab: 'Connect one Zhixue grading tab first.', needSpec: 'Choose the spec for the current question.', needModel: 'Set up the selected model connection first.',
        codeVisible: 'The pairing code is ready to copy manually.', finishOne: 'A submission already in progress may finish when you stop.',
        model: 'Model connection', api: 'Use a DeepSeek API key', harness: 'Use the DeepSeek account in Harness',
        accountReady: 'Harness has saved DeepSeek sign-in credentials.', accountOut: 'Sign in to DeepSeek in Harness first.',
        accountUnavailable: 'This Harness configuration has no DeepSeek account model route.',
        accountFiles: 'Account mode stores answer images in Harness attachments and may upload them through DeepSeek Files. API-key mode sends images inline.',
        key: 'DeepSeek API key', save: 'Save', remove: 'Remove', keySet: 'API key saved.',
        start: 'Start grading', stop: 'Stop', submitting: 'Submitted to Zhixue. Waiting for the next paper.',
        dataUse: 'Starting sends answer images to DeepSeek Flash. The extension enters scores and clicks Zhixue’s native submit button once.',
        count: 'Completed', lastScore: 'Latest score', confidence: 'Confidence', blanks: 'Blank scores', reason: 'Reason',
        preview: 'View current answer card', hide: 'Close preview', image: 'Current answer card',
        blockedPaper: 'Blocked paper claim', releaseThis: 'Release this claim',
        showClaims: 'Recent claims', hideClaims: 'Hide claims', refresh: 'Refresh', noClaims: 'No recent claims.',
        claimConfirmed: 'Confirmed', claimUnconfirmed: 'Unconfirmed', releaseClaim: 'Release',
        releaseWarn: 'Confirm in Zhixue that this paper was not submitted before releasing.',
        idle: 'Ready to start', capture: 'Waiting for an answer card', grading: 'Grading', ready: 'Score validated. Preparing to submit.',
        stopping: 'Stopping after the current submission', stopped: 'Stopped', completed: 'Queue completed', error: 'Grading stopped',
        multiple: 'More than one grading tab is connected. Leave only one connected.', requestError: 'The local grading operation failed.',
      },
    };

    const css = `
      .suhuang-lite{flex:1 1 0;min-height:0;width:100%;overflow-y:auto;color:var(--dsw-alias-label-primary,currentColor);line-height:1.5}
      .suhuang-lite-inner{max-width:580px;margin:0 auto;padding:calc(24px + var(--dsh-frame-top-clearance,0px)) 24px 24px}
      .suhuang-lite h1{font-size:1.35rem;margin:0 0 14px}
      .suhuang-lite p{margin:0 0 10px}
      .suhuang-lite .sl-connection,.suhuang-lite .sl-run,.suhuang-lite fieldset{padding:14px 0;border:0;border-top:1px solid var(--dsw-alias-border-l3,currentColor);margin:0;min-width:0}
      .suhuang-lite .sl-field{display:grid;gap:5px;margin:0 0 12px;font-weight:500}
      .suhuang-lite input,.suhuang-lite select,.suhuang-lite button{font:inherit;color:inherit;border:1px solid var(--dsw-alias-border-l3,currentColor);border-radius:6px;background:var(--dsw-alias-bg-layer-1,transparent);padding:6px 9px}
      .suhuang-lite input,.suhuang-lite select{width:100%;box-sizing:border-box;min-width:0}
      .suhuang-lite button{cursor:pointer}
      .suhuang-lite button:disabled{opacity:.55;cursor:default}
      .suhuang-lite .sl-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 10px}
      .suhuang-lite .sl-connection input{margin-top:8px}
      .suhuang-lite .sl-primary{font-weight:600;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}
      .suhuang-lite .sl-status{font-weight:600}
      .suhuang-lite .sl-decision{margin:8px 0 10px;padding:6px 10px;border-left:2px solid var(--dsw-alias-border-l3,currentColor);overflow-wrap:anywhere}
      .suhuang-lite .sl-decision p:last-child{margin-bottom:0}
      .suhuang-lite .sl-error{margin-top:10px;overflow-wrap:anywhere;color:var(--dsw-alias-state-error-primary,currentColor)}
      .suhuang-lite .sl-preview{display:block;max-width:100%;height:auto;margin-top:8px}
      .suhuang-lite .sl-blocked{margin-top:10px;padding:10px;border:1px solid var(--dsw-alias-border-l3,currentColor);border-radius:6px}
      .suhuang-lite .sl-claims-box{margin-top:12px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l3,currentColor)}
      .suhuang-lite .sl-claims{list-style:none;padding:0;margin:8px 0 0;display:grid;gap:6px}
      .suhuang-lite .sl-claim-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 8px;border:1px solid var(--dsw-alias-border-l3,currentColor);border-radius:6px;font-size:.92em}
      .suhuang-lite .sl-claim-blocked{border-color:var(--dsw-alias-state-error-primary,currentColor)}
      .suhuang-lite .sl-claim-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .suhuang-lite .sl-claim-pending{color:var(--dsw-alias-state-error-primary,currentColor);font-weight:500}
      .suhuang-lite .sl-warn{font-size:.92em;opacity:.88}
      .suhuang-lite .sl-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
    `;

    function shortHash(hash) {
      return typeof hash === 'string' && hash.length > 12 ? `${hash.slice(0, 12)}…` : (hash || '');
    }

    function formatTime(timestamp) {
      return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString() : '';
    }

    async function request(action, body, signal) {
      const response = await fetch('api/suhuang-lite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action, ...body }),
        signal: signal ?? AbortSignal.timeout(8_000),
        cache: 'no-store',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) throw new Error(result?.error || `HTTP ${response.status}`);
      return result;
    }

    function Console({ t }) {
      const [status, setStatus] = useState(null);
      const [offline, setOffline] = useState(false);
      const [spec, setSpec] = useState(null);
      const [mode, setMode] = useState('api');
      const [key, setKey] = useState('');
      const [busy, setBusy] = useState(false);
      const [stopping, setStopping] = useState(false);
      const [error, setError] = useState('');
      const [pairing, setPairing] = useState('');
      const [copied, setCopied] = useState(false);
      const [preview, setPreview] = useState(null);
      const [claimsOpen, setClaimsOpen] = useState(false);
      const [claims, setClaims] = useState(null);
      const revision = useRef(0);
      const specRevision = useRef(0);

      useEffect(() => {
        let timer;
        const lifetime = new AbortController();
        async function refresh() {
          const version = revision.current;
          try {
            const value = await request('status', {}, AbortSignal.any([lifetime.signal, AbortSignal.timeout(5_000)]));
            if (!lifetime.signal.aborted && version === revision.current) {
              setStatus(value);
              setOffline(false);
            }
          } catch {
            if (!lifetime.signal.aborted && version === revision.current) setOffline(true);
          } finally {
            if (!lifetime.signal.aborted) timer = setTimeout(refresh, 1_200);
          }
        }
        void refresh();
        return () => { lifetime.abort(); clearTimeout(timer); };
      }, []);

      useEffect(() => {
        if (!status?.previewAvailable) setPreview(null);
      }, [status?.previewAvailable]);

      useEffect(() => {
        setPreview(null);
      }, [status?.completed]);

      useEffect(() => {
        if (status?.active) {
          setPreview(null);
          setClaimsOpen(false);
        }
      }, [status?.active]);

      async function perform(operation) {
        revision.current += 1;
        setBusy(true);
        setError('');
        try {
          await operation();
          setOffline(false);
        } catch (failure) {
          setError(failure.message || t('requestError'));
        } finally {
          revision.current += 1;
          setBusy(false);
        }
      }

      async function loadClaims() {
        await perform(async () => {
          const result = await request('claims');
          setClaims(result.claims);
          setClaimsOpen(true);
        });
      }

      async function releaseClaim(paperKey) {
        await perform(async () => {
          const { claims: nextClaims, released: _released, ...nextStatus } = await request('release-claim', { paperKey });
          setStatus(nextStatus);
          setClaims(nextClaims);
        });
      }

      async function selectSpec(event) {
        const file = event.target.files?.[0];
        const version = ++specRevision.current;
        setError('');
        setSpec(null);
        if (!file) return;
        if (!/\.md$/i.test(file.name)) return setError(t('fileType'));
        if (!file.size) return setError(t('fileEmpty'));
        if (file.size > 48 * 1024) return setError(t('tooLarge'));
        try {
          const specText = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
          if (version === specRevision.current) setSpec({ specName: file.name, specText });
        } catch {
          if (version === specRevision.current) setError(t('fileEncoding'));
        }
      }

      const running = status?.active === true;
      const modelReady = mode === 'api' ? status?.apiKeySet : status?.accountStatus === 'ready';
      const startReady = !offline && status?.bridgeListening && status?.readyTabs === 1 && spec && modelReady;
      const browserConnected = !offline && status?.readyTabs === 1;
      const startHint = !browserConnected ? 'needTab' : !spec ? 'needSpec' : !modelReady ? 'needModel' : null;
      const accountHint = status?.accountStatus === 'ready' ? 'accountReady'
        : status?.accountStatus === 'signed-out' ? 'accountOut' : 'accountUnavailable';

      return h('main', { className: 'suhuang-lite' },
        h('style', null, css),
        h('div', { className: 'suhuang-lite-inner' },
          h('h1', null, t('title')),
          h('section', { className: 'sl-connection' },
            h('p', { className: 'sl-status', role: 'status' }, !status && !offline ? t('loading') : t(browserConnected ? 'connected' : 'disconnected')),
            status?.readyTabs > 1 && h('p', null, t('multiple')),
            !browserConnected && h('p', null, t('pairHelp')),
            status?.bridgeError && h('p', { className: 'sl-error', role: 'alert' }, status.bridgeError),
            h('button', {
              type: 'button', disabled: busy || !status || offline,
              onClick: () => perform(async () => {
                const { token } = await request('pair');
                setCopied(false);
                try { await navigator.clipboard.writeText(token); setPairing(''); setCopied(true); }
                catch { setPairing(token); }
              }),
            }, t(copied ? 'copied' : 'pair')),
            pairing && h('input', { 'aria-label': t('code'), value: pairing, readOnly: true, onFocus: event => event.target.select() }),
            (copied || pairing) && h('p', { role: 'status' }, t(copied ? 'copied' : 'codeVisible')),
          ),
          h('fieldset', { disabled: running || busy },
            h('label', { className: 'sl-field' }, t('spec'), h('input', { type: 'file', accept: '.md,text/markdown', onChange: selectSpec })),
            h('label', { className: 'sl-field' }, t('model'), h('select', { value: mode, onChange: event => setMode(event.target.value) },
              h('option', { value: 'api' }, t('api')),
              h('option', { value: 'harness' }, t('harness')),
            )),
            mode === 'api' ? h(React.Fragment, null,
              h('label', { className: 'sl-field' }, t('key'), h('input', {
                type: 'password', value: key, autoComplete: 'off', onChange: event => setKey(event.target.value),
              })),
              h('div', { className: 'sl-actions' },
                h('button', {
                  type: 'button', disabled: !key.trim() || offline,
                  onClick: () => perform(async () => { setStatus(await request('save-key', { key })); setKey(''); }),
                }, t('save')),
                status?.apiKeySet && h('button', {
                  type: 'button', disabled: offline, onClick: () => perform(async () => setStatus(await request('clear-key'))),
                }, t('remove')),
                status?.apiKeySet && h('span', { role: 'status' }, t('keySet')),
              ),
            ) : h(React.Fragment, null, h('p', null, t(accountHint)), h('p', null, t('accountFiles'))),
          ),
          h('section', { className: 'sl-run' },
            h('p', null, t('dataUse')),
            h('div', { className: 'sl-actions' }, h('button', {
              type: 'button', className: 'sl-primary',
              disabled: running ? stopping || status.phase === 'stopping' : busy || !startReady,
              onClick: running ? async () => {
                setStopping(true);
                revision.current += 1;
                setError('');
                try { setStatus(await request('stop')); }
                catch (failure) { setError(failure.message || t('requestError')); }
                finally { revision.current += 1; setStopping(false); }
              } : () => perform(async () => setStatus(await request('start', { ...spec, mode }))),
            }, t(running ? 'stop' : 'start'))),
            (running || startHint) && h('p', null, t(running ? 'finishOne' : startHint)),
            status && h('p', { className: 'sl-status', role: 'status' },
              t(status.phase),
              ' · ', t('count'), ' ', status.completed,
              status.lastScore == null ? '' : ` · ${t('lastScore')} ${status.lastScore}`,
              status.lastConfidence == null ? '' : ` · ${t('confidence')} ${Number(status.lastConfidence).toFixed(2)}`,
            ),
            status && (status.lastBlanks?.length > 0 || status.lastReason) && h('div', { className: 'sl-decision' },
              status.lastBlanks?.length > 0 && h('p', null,
                h('strong', null, t('blanks')), ' ',
                status.lastBlanks.map(blank => `${blank.id}: ${blank.score}`).join(' · '),
              ),
              status.lastReason && h('p', null, h('strong', null, t('reason')), ' ', status.lastReason),
            ),
            status?.specName && h('p', null, status.specName),
            status?.previewAvailable && h('button', { type: 'button', disabled: busy, onClick: () => {
              if (preview) setPreview(null);
              else void perform(async () => setPreview((await request('preview')).imageData));
            } }, t(preview ? 'hide' : 'preview')),
            status?.previewAvailable && preview && h('img', { className: 'sl-preview', alt: t('image'), src: preview }),
            (error || status?.error || offline) && h('p', { className: 'sl-error', role: 'alert' },
              error || (offline ? t('offline') : status?.error)),
            !running && !offline && status?.blockedPaperKey && h('div', { className: 'sl-blocked' },
              h('p', null,
                h('strong', null, t('blockedPaper')), ' ',
                h('code', { className: 'sl-code', title: status.blockedPaperKey }, shortHash(status.blockedPaperKey)),
              ),
              h('p', { className: 'sl-warn' }, t('releaseWarn')),
              h('button', {
                type: 'button',
                disabled: busy,
                onClick: () => void releaseClaim(status.blockedPaperKey),
              }, t('releaseThis')),
            ),
            status && !running && !offline && h('div', { className: 'sl-claims-box' },
              h('div', { className: 'sl-actions' },
                h('button', {
                  type: 'button',
                  disabled: busy,
                  onClick: () => {
                    if (claimsOpen) setClaimsOpen(false);
                    else void loadClaims();
                  },
                }, t(claimsOpen ? 'hideClaims' : 'showClaims')),
                claimsOpen && h('button', {
                  type: 'button',
                  disabled: busy,
                  onClick: () => void loadClaims(),
                }, t('refresh')),
              ),
              claimsOpen && h('p', { className: 'sl-warn' }, t('releaseWarn')),
              claimsOpen && (!claims || claims.length === 0
                ? h('p', null, t('noClaims'))
                : h('ul', { className: 'sl-claims' }, claims.map(claim => h('li', {
                  key: claim.paperKey,
                  className: `sl-claim-row${claim.paperKey === status.blockedPaperKey ? ' sl-claim-blocked' : ''}`,
                },
                  h('div', { className: 'sl-claim-meta' },
                    h('code', { className: 'sl-code', title: claim.paperKey }, shortHash(claim.paperKey)),
                    h('span', null, formatTime(claim.claimedAt)),
                    h('span', { className: claim.confirmedAt ? 'sl-claim-ok' : 'sl-claim-pending' },
                      t(claim.confirmedAt ? 'claimConfirmed' : 'claimUnconfirmed')),
                  ),
                  h('button', {
                    type: 'button',
                    disabled: busy,
                    onClick: () => void releaseClaim(claim.paperKey),
                  }, t('releaseClaim')),
                )))),
            ),
          ),
        ),
      );
    }

    function Icon() {
      return h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': true },
        h('path', { d: 'M6 3h9l3 3v15H6z M14 3v4h4 M8.5 13l2 2 4.5-4.5', strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, messages), 'suhuang-lite locale');
        const t = ctx.locale.bind(ns);
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: panelId, order: 60, locale: ns, label: () => t('title'),
        }, Icon));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: panelId, locale: ns,
        }, props => h(Console, { t: props.t ?? t })));
      },
    };
  },
});
