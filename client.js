window.__ModuleLoader__.load({
  id: 'dsh-suhuang-lite',
  factory(require) {
    const React = require('react');
    const { createElement: h, useCallback, useEffect, useRef, useState } = React;

    let primitives = {};
    try {
      primitives = require('@deepseek-ai/dsh-client-ui-primitives') || {};
    } catch {
      primitives = {};
    }

    const panelId = 'suhuang-lite';
    const ns = 'suhuang-lite';
    const RIGHT_TAB_ID = 'dsh-suhuang-lite/console';
    const RIGHT_TAB_KIND = 'suhuang-lite';

    const messages = {
      zh: {
        title: '苏黄共阅 Lite',
        subtitle: '自动读取智学网答卷并调用模型评分',
        tabHint: '在右侧边栏打开苏黄共阅阅卷台，边看会话边控制智学网自动阅卷。',
        rightPanelHint: '当前没有打开的会话，已改在主面板打开；如需停靠右侧栏，请先打开或新建一个会话。',
        openInRightPanel: '停靠右侧栏',
        openConsole: '打开阅卷面板',
        refresh: '刷新',
        adjustSetup: '调整',
        collapseSetup: '收起',
        connected: '智学网已连接',
        tabConnectedWaiting: '智学网标签页已连接',
        disconnected: '智学网未连接',
        loading: '正在连接…',
        offline: '无法读取本机阅卷状态。',
        connectHelp: '在 Chrome 打开智学网阅卷页，点扩展图标一键连接。',
        tabReadyDetail: '已连接 1 个阅卷标签页',
        tabWaitingReadyDetail: '已连接扩展，请进入具体题目批改画面（可见答题卡与给分框）',
        multiple: '检测到多个已连接的阅卷页，请只保留一个。',
        spec: '评分细则',
        chooseSpec: '选择细则',
        changeSpec: '更换细则',
        noSpecSelected: '尚未选择评分细则（.md）',
        tooLarge: '评分细则超过 48 KiB。',
        fileType: '请选择 .md 文件。',
        fileEmpty: '评分细则文件为空。',
        fileEncoding: '评分细则需要使用 UTF-8 编码。',
        specTypeSingle: '单题',
        specTypeFill: '填空',
        specBlankUnit: '空',
        scoreUnit: '分',
        stepUnit: '步长',
        model: '模型连接',
        api: 'API Key',
        harness: 'Harness 模型',
        apiFull: '自填 DeepSeek API Key',
        harnessFull: '使用 DeepSeek Harness 模型（默认）',
        harnessFollowing: '自动同步 DeepSeek Harness 当前模型',
        harnessNoModel: '当前未就绪可用模型，请在 Harness 配置默认模型或改用 API Key。',
        harnessOut: '请先在 DeepSeek Harness 登录账户。',
        sourceSession: '当前会话模型',
        sourceDefault: 'Harness 默认模型',
        sourceFallback: '内置账户通道',
        sourceApi: '官方 API Key',
        accountFiles: 'Harness 模式使用当前会话或默认模型通道；图片仅在当前评分流程中传给所选模型。',
        key: 'DeepSeek API Key',
        save: '保存',
        remove: '移除',
        changeKey: '更换密钥',
        cancel: '取消',
        keySet: 'API Key 已就绪',
        keyMissing: '尚未配置 DeepSeek API Key',
        start: '启动阅卷',
        stop: '停止阅卷',
        stoppingBtn: '正在停止…',
        needTab: '请先连接一个智学网阅卷页。',
        needPageReady: '请先在智学网进入具体题目批改画面。',
        needSpec: '请先选择当前题目的评分细则。',
        needModel: '请先完成模型连接配置。',
        finishOne: '停止时，已进入提交阶段的一份会先收尾。',
        dataUse: '启动后将自动读取答题卡、评分并点击一次智学网提交。',
        count: '已评',
        lastScore: '最近得分',
        confidence: '把握度',
        pacePrefix: '平均',
        paceUnit: 's/份',
        blanks: '分空',
        reason: '依据',
        preview: '查看答题卡',
        hide: '收起答题卡',
        image: '当前答题卡',
        reviewResumeHint: '在智学网手动给分翻页后，点上方「启动阅卷」继续。',
        blockedPaper: '疑似已提交答卷',
        releaseThis: '允许重评此卷',
        claimsTitle: '防重记录',
        loadClaims: '查看记录',
        noClaims: '暂无防重记录。',
        claimConfirmed: '已确认',
        claimUnconfirmed: '未确认',
        releaseClaim: '允许重评',
        releaseWarn: '请先在智学网确认该卷未提交后再解除，避免重复提交。',
        detailsTitle: '运行详情与说明',
        bridgeLabel: 'Chrome 本机桥',
        bridgeListening: '监听中 (127.0.0.1:17647)',
        bridgeStopped: '未监听',
        thresholdLabel: '复核阈值',
        followSpecThreshold: '遵循细则设定',
        previewPolicyLabel: '复核留图',
        enabledLabel: '开启',
        disabledLabel: '关闭',
        idle: '等待启动',
        capture: '读取答题卡',
        grading: 'AI 判分中',
        ready: '准备提交',
        submitting: '等待智学网翻页',
        stopping: '等待当前提交收尾',
        stopped: '已停止',
        completed: '队列已完成',
        review: '待人工复核',
        error: '已暂停',
        requestError: '本机阅卷操作失败。',
        settingsTitle: '苏黄共阅 Lite',
        settingsDesc: '配置默认模型通道、复核阈值、Chrome 扩展接入与本地防重记录。',
        settingsConsoleUnavailable: '无法打开阅卷面板，请从左侧边栏进入。',
        settingsEnvTitle: '运行环境',
        settingsModelTitle: '模型连接与同步',
        settingsModelHint: '默认与 DeepSeek Harness 保持一致（优先使用当前会话模型，其次 Harness 默认模型）。',
        settingsProvider: '通道 Provider',
        settingsModelId: '当前模型',
        settingsReasoning: '推理强度',
        settingsSource: '模型来源',
        settingsReviewTitle: '阅卷与复核策略',
        settingsReviewHint: '设置默认把握度复核阈值与复核暂停时的答题卡预览策略。',
        settingsThresholdMode: '把握度复核阈值',
        settingsThresholdSpec: '遵循细则设定（默认）',
        settingsThresholdCustom: '自定义覆盖阈值',
        settingsThresholdValue: '覆盖阈值',
        settingsKeepPreview: '复核暂停时在内存中保留当前答题卡预览（不落盘）',
        settingsSave: '保存阅卷设置',
        settingsSaved: '阅卷设置已保存。',
        settingsActiveHint: '阅卷进行中，停止后可修改设置或管理记录。',
        settingsChromeTitle: 'Chrome 扩展安装与连接',
        settingsChromeGuide: '在 Chrome 打开 chrome://extensions，开启开发者模式，加载本插件目录下的 chrome/ 文件夹；再打开智学网阅卷页点击扩展图标即可一键连接（无需配对码）。',
        settingsClaimsTitle: '本地防重记录管理',
        settingsClaimsHint: '查看最近写入本地 SQLite 的提交记录；仅在确认智学网页面未提交时手动允许重评。',
      },
      en: {
        title: 'Suhuang Lite',
        subtitle: 'Auto-grade Zhixue answer cards from your marking rules',
        tabHint: 'Open the Suhuang Lite grading console in the right sidebar alongside your session.',
        rightPanelHint: 'No active session is open, so the console opened in the main view. Open a session first to dock it in the right sidebar.',
        openInRightPanel: 'Dock to right sidebar',
        openConsole: 'Open grading console',
        refresh: 'Refresh',
        adjustSetup: 'Adjust',
        collapseSetup: 'Done',
        connected: 'Zhixue connected',
        tabConnectedWaiting: 'Zhixue tab connected',
        disconnected: 'Zhixue disconnected',
        loading: 'Connecting…',
        offline: 'Unable to read local grading status.',
        connectHelp: 'Open a Zhixue grading tab in Chrome, click the extension icon, and connect.',
        tabReadyDetail: '1 grading tab connected',
        tabWaitingReadyDetail: 'Extension connected; open a question grading screen with answer card and score box visible.',
        multiple: 'Multiple grading tabs connected. Leave only one connected.',
        spec: 'Marking rules',
        chooseSpec: 'Choose .md',
        changeSpec: 'Change',
        noSpecSelected: 'No marking rules (.md) selected',
        tooLarge: 'The spec exceeds 48 KiB.',
        fileType: 'Choose a .md file.',
        fileEmpty: 'The spec file is empty.',
        fileEncoding: 'The spec must use UTF-8 encoding.',
        specTypeSingle: 'Single',
        specTypeFill: 'Fill-in',
        specBlankUnit: 'blanks',
        scoreUnit: 'pt',
        stepUnit: 'step',
        model: 'Model connection',
        api: 'API key',
        harness: 'Harness model',
        apiFull: 'Use a DeepSeek API key',
        harnessFull: 'Use DeepSeek Harness model (default)',
        harnessFollowing: 'Synced with DeepSeek Harness active/default model',
        harnessNoModel: 'No usable model route in Harness. Configure a default model in Harness or switch to API key.',
        harnessOut: 'Sign in to DeepSeek in Harness first.',
        sourceSession: 'Active session model',
        sourceDefault: 'Harness default model',
        sourceFallback: 'Built-in account route',
        sourceApi: 'Official API key',
        accountFiles: 'Harness mode uses your active session or default Harness model; answer images stay scoped to this run.',
        key: 'DeepSeek API key',
        save: 'Save',
        remove: 'Remove',
        changeKey: 'Change key',
        cancel: 'Cancel',
        keySet: 'API key ready',
        keyMissing: 'No DeepSeek API key configured',
        start: 'Start grading',
        stop: 'Stop grading',
        stoppingBtn: 'Stopping…',
        needTab: 'Connect one Zhixue grading tab first.',
        needPageReady: 'Open a question grading screen in the connected Zhixue tab first.',
        needSpec: 'Select the marking rules (.md) for the current question.',
        needModel: 'Finish configuring the model connection first.',
        finishOne: 'A submission already in progress may finish before stopping.',
        dataUse: 'Starting captures answer images, scores with the selected model, and clicks Zhixue’s native submit once.',
        count: 'Graded',
        lastScore: 'Latest score',
        confidence: 'Confidence',
        pacePrefix: 'Avg',
        paceUnit: 's/paper',
        blanks: 'Blanks',
        reason: 'Note',
        preview: 'View answer card',
        hide: 'Hide answer card',
        image: 'Current answer card',
        reviewResumeHint: 'Score and advance this paper in Zhixue, then click Start grading above to continue.',
        blockedPaper: 'Previously claimed paper',
        releaseThis: 'Allow re-grade',
        claimsTitle: 'Deduplication log',
        loadClaims: 'Load log',
        noClaims: 'No recent claims.',
        claimConfirmed: 'Confirmed',
        claimUnconfirmed: 'Unconfirmed',
        releaseClaim: 'Allow re-grade',
        releaseWarn: 'Confirm in Zhixue that this paper was not submitted before releasing.',
        detailsTitle: 'Runtime details & notes',
        bridgeLabel: 'Chrome local bridge',
        bridgeListening: 'Listening (127.0.0.1:17647)',
        bridgeStopped: 'Not listening',
        thresholdLabel: 'Review threshold',
        followSpecThreshold: 'Follow rules',
        previewPolicyLabel: 'Flagged preview',
        enabledLabel: 'Enabled',
        disabledLabel: 'Disabled',
        idle: 'Ready',
        capture: 'Reading card',
        grading: 'AI scoring',
        ready: 'Submitting',
        submitting: 'Waiting for next paper',
        stopping: 'Finishing current submit',
        stopped: 'Stopped',
        completed: 'Queue completed',
        review: 'Review needed',
        error: 'Paused',
        requestError: 'The local grading operation failed.',
        settingsTitle: 'Suhuang Lite',
        settingsDesc: 'Configure default model routing, review thresholds, Chrome extension setup, and local deduplication records.',
        settingsConsoleUnavailable: 'Unable to open the grading console. Open it from the left sidebar.',
        settingsEnvTitle: 'Environment',
        settingsModelTitle: 'Model Connection & Sync',
        settingsModelHint: 'Follows DeepSeek Harness by default (active session model first, otherwise Harness default model).',
        settingsProvider: 'Provider',
        settingsModelId: 'Active model',
        settingsReasoning: 'Reasoning effort',
        settingsSource: 'Source',
        settingsReviewTitle: 'Grading & Review Policy',
        settingsReviewHint: 'Configure optional confidence threshold override and in-memory flagged image retention.',
        settingsThresholdMode: 'Confidence threshold',
        settingsThresholdSpec: 'Follow rules (default)',
        settingsThresholdCustom: 'Custom override',
        settingsThresholdValue: 'Override threshold',
        settingsKeepPreview: 'Keep flagged answer card preview in memory on review pause (never written to disk)',
        settingsSave: 'Save grading settings',
        settingsSaved: 'Grading settings saved.',
        settingsActiveHint: 'Grading is running. Stop the run before changing settings or releasing claims.',
        settingsChromeTitle: 'Chrome Extension Setup',
        settingsChromeGuide: 'Open chrome://extensions in Chrome, enable Developer mode, and load the chrome/ directory. Then open a Zhixue grading tab and click the extension icon to connect.',
        settingsClaimsTitle: 'Local Claim Deduplication',
        settingsClaimsHint: 'Inspect the latest 20 local SQLite submission claims; release an entry only after verifying in Zhixue it was not submitted.',
      },
    };

    const css = `
      .sl-console {
        container-type: inline-size;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100%;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
        background: var(--dsw-alias-bg-base, transparent);
        color: var(--dsw-alias-label-primary, currentColor);
        font: var(--dsw-font-s-14, 14px/22px system-ui, sans-serif);
        scrollbar-width: var(--dsh-scrollbar-width, thin);
      }
      .sl-console *, .sl-console *::before, .sl-console *::after,
      .sl-settings *, .sl-settings *::before, .sl-settings *::after {
        box-sizing: border-box;
      }
      .sl-console__inner {
        display: flex;
        flex-direction: column;
        gap: 14px;
        width: 100%;
        max-width: 720px;
        margin-inline: auto;
        padding: 22px clamp(18px, 4vw, 36px) 32px;
      }
      .sl-console--framed .sl-console__inner {
        padding-top: calc(22px + var(--dsh-frame-top-clearance, 0px));
      }
      .sl-console--compact .sl-console__inner {
        gap: 12px;
        max-width: none;
        padding: 12px 14px 18px;
      }
      .sl-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .sl-head__text {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .sl-head__title {
        margin: 0;
        font-size: 16px;
        line-height: 22px;
        font-weight: 600;
        letter-spacing: -0.015em;
      }
      .sl-console--framed .sl-head__title {
        font-size: 18px;
        line-height: 26px;
      }
      .sl-head__subtitle {
        margin: 0;
        color: var(--dsw-alias-label-secondary, currentColor);
        font-size: 12px;
        line-height: 18px;
      }
      .sl-head__actions {
        display: flex;
        flex: none;
        align-items: center;
        gap: 6px;
      }
      .sl-status {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: var(--dsw-alias-label-secondary, currentColor);
        font-size: 12px;
        line-height: 18px;
        font-weight: 500;
        white-space: nowrap;
      }
      .sl-dot {
        display: inline-block;
        flex: none;
        border-radius: 999px;
        background: var(--dsw-alias-label-secondary, currentColor);
      }
      .sl-dot[data-state="done"] { background: var(--dsw-alias-state-success-primary, currentColor); }
      .sl-dot[data-state="warning"] { background: var(--dsw-alias-state-warn-primary, currentColor); }
      .sl-dot[data-state="error"] { background: var(--dsw-alias-state-error-primary, currentColor); }
      .sl-dot[data-state="ongoing"] { background: var(--dsw-alias-label-primary, currentColor); }
      .sl-ready-summary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-width: 0;
        padding: 8px 11px;
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        border-radius: var(--dsw-radius-md, 10px);
        background: var(--dsw-alias-bg-module-platform, transparent);
      }
      .sl-ready-summary__left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1 1 auto;
      }
      .sl-ready-summary__text {
        overflow: hidden;
        color: var(--dsw-alias-label-secondary, currentColor);
        font-size: 12px;
        line-height: 18px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sl-checklist-wrap {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .sl-checklist {
        display: flex;
        flex-direction: column;
        margin: 0;
        padding: 0;
        list-style: none;
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        border-radius: var(--dsw-radius-md, 12px);
        background: var(--dsw-alias-bg-module-platform, transparent);
        overflow: hidden;
      }
      .sl-ready-row {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-width: 0;
        padding: 10px 12px;
      }
      .sl-ready-row + .sl-ready-row {
        border-top: 0.5px solid var(--dsw-alias-border-l2, currentColor);
      }
      .sl-ready-row__top {
        display: flex;
        align-items: center;
        gap: 9px;
        min-width: 0;
      }
      .sl-ready-row__dot {
        display: inline-flex;
        flex: none;
        align-items: center;
      }
      .sl-ready-row__text {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
        flex: 1 1 auto;
      }
      .sl-ready-row__label {
        font-size: 13px;
        line-height: 19px;
        font-weight: 500;
      }
      .sl-ready-row__detail {
        overflow: hidden;
        color: var(--dsw-alias-label-secondary, currentColor);
        font-size: 12px;
        line-height: 17px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sl-ready-row__meta {
        overflow: hidden;
        color: var(--dsw-alias-label-secondary, currentColor);
        font-size: 11.5px;
        line-height: 16px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sl-ready-row__action {
        flex: none;
      }
      .sl-ready-row__extra {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding-left: 17px;
      }
      .sl-segmented {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        border-radius: var(--dsw-radius-sm, 8px);
        background: var(--dsw-alias-bg-base, transparent);
      }
      .sl-segmented__option {
        min-height: 24px;
        padding: 0 9px;
        border: 0.5px solid transparent;
        border-radius: calc(var(--dsw-radius-sm, 8px) - 2px);
        background: transparent;
        color: var(--dsw-alias-label-secondary, currentColor);
        font: inherit;
        font-size: 12px;
        line-height: 18px;
        cursor: pointer;
        transition: background-color 0.1s ease, color 0.1s ease;
      }
      .sl-segmented__option:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary, currentColor);
      }
      .sl-segmented__option[aria-pressed="true"] {
        border-color: var(--dsw-alias-border-l2, currentColor);
        background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-module-platform, transparent));
        color: var(--dsw-alias-label-primary, currentColor);
        font-weight: 500;
      }
      .sl-segmented__option:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .sl-input {
        width: 100%;
        min-width: 0;
        height: 30px;
        padding: 0 10px;
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        border-radius: var(--dsw-radius-sm, 8px);
        background: var(--dsw-alias-bg-layer-1, transparent);
        color: var(--dsw-alias-label-primary, currentColor);
        font: inherit;
        font-size: 13px;
        line-height: 20px;
      }
      .sl-input:focus-visible {
        outline: 1.5px solid var(--dsw-alias-label-primary, currentColor);
        outline-offset: 1px;
      }
      .sl-inline {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .sl-inline--between {
        justify-content: space-between;
      }
      .sl-inline--grow > .sl-input {
        flex: 1 1 140px;
      }
      .sl-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        border-radius: var(--dsw-radius-sm, 8px);
        background: var(--dsw-alias-bg-layer-1, transparent);
        color: var(--dsw-alias-label-primary, currentColor);
        font: inherit;
        font-size: 13px;
        line-height: 20px;
        padding: 5px 11px;
        cursor: pointer;
      }
      .sl-btn--sm {
        padding: 2px 8px;
        font-size: 12px;
        line-height: 18px;
      }
      .sl-btn--primary {
        border-color: transparent;
        background: var(--dsw-alias-label-primary, currentColor);
        color: var(--dsw-alias-bg-base, inherit);
        font-weight: 500;
      }
      .sl-btn--ghost {
        border-color: transparent;
        background: transparent;
        color: var(--dsw-alias-label-secondary, currentColor);
      }
      .sl-btn--ghost:hover:not(:disabled) {
        color: var(--dsw-alias-label-primary, currentColor);
      }
      .sl-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .sl-hero-bar {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .sl-btn--hero {
        width: 100%;
        min-height: 36px;
        justify-content: center;
      }
      .sl-surface {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 0;
        padding: 14px;
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        border-radius: var(--dsw-radius-md, 12px);
        background: var(--dsw-alias-bg-module-platform, transparent);
      }
      .sl-surface--review {
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, currentColor) 35%, var(--dsw-alias-border-l2, currentColor));
        background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, currentColor) 5%, var(--dsw-alias-bg-module-platform, transparent));
      }
      .sl-surface--error {
        border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, currentColor) 35%, var(--dsw-alias-border-l2, currentColor));
        background: color-mix(in srgb, var(--dsw-alias-state-error-primary, currentColor) 5%, var(--dsw-alias-bg-module-platform, transparent));
      }
      .sl-surface__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }
      .sl-surface__meta {
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary, currentColor);
        font-variant-numeric: tabular-nums;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 100%;
      }
      .sl-metrics {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        padding-top: 2px;
      }
      .sl-metric {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
      }
      .sl-metric__value {
        font-size: 19px;
        line-height: 24px;
        font-weight: 600;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
      }
      .sl-metric__label {
        font-size: 11.5px;
        line-height: 16px;
        color: var(--dsw-alias-label-secondary, currentColor);
      }
      .sl-decision {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-top: 10px;
        border-top: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        font-size: 12.5px;
        line-height: 18px;
        overflow-wrap: anywhere;
      }
      .sl-blank-pills {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
      }
      .sl-pill {
        display: inline-flex;
        align-items: center;
        padding: 1px 7px;
        border-radius: 6px;
        background: var(--dsw-alias-bg-layer-1, transparent);
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        font-size: 11.5px;
        font-variant-numeric: tabular-nums;
      }
      .sl-note {
        margin: 0;
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary, currentColor);
        overflow-wrap: anywhere;
      }
      .sl-note--warn {
        color: var(--dsw-alias-label-primary, currentColor);
      }
      .sl-note--error {
        color: var(--dsw-alias-state-error-primary, currentColor);
      }
      .sl-note--success {
        color: var(--dsw-alias-state-success-primary, currentColor);
      }
      .sl-preview {
        display: block;
        width: 100%;
        max-width: 100%;
        height: auto;
        border-radius: var(--dsw-radius-sm, 8px);
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
      }
      .sl-blocked {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-top: 10px;
        border-top: 0.5px solid var(--dsw-alias-border-l2, currentColor);
      }
      .sl-details {
        padding-top: 2px;
      }
      .sl-details > summary {
        padding: 6px 2px;
        color: var(--dsw-alias-label-secondary, currentColor);
        font-size: 12px;
        line-height: 18px;
        cursor: pointer;
        user-select: none;
      }
      .sl-details__body {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 4px 0 6px;
      }
      .sl-claims {
        list-style: none;
        padding: 0;
        margin: 0;
        display: grid;
        gap: 6px;
      }
      .sl-claim-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        padding: 7px 10px;
        border: 0.5px solid var(--dsw-alias-border-l2, currentColor);
        border-radius: var(--dsw-radius-sm, 8px);
        background: var(--dsw-alias-bg-module-platform, transparent);
        font-size: 12px;
      }
      .sl-claim-row--blocked {
        border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary, currentColor) 45%, var(--dsw-alias-border-l2, currentColor));
      }
      .sl-claim-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        min-width: 0;
      }
      .sl-code {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      }
      .sl-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px 16px;
      }
      .sl-kv {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
      }
      .sl-kv__k {
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary, currentColor);
      }
      .sl-kv__v {
        font-size: 13px;
        line-height: 19px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .sl-settings {
        display: flex;
        flex-direction: column;
        gap: 20px;
        width: 100%;
        max-width: 720px;
        color: var(--dsw-alias-label-primary, currentColor);
        font: var(--dsw-font-s-14, 14px/22px system-ui, sans-serif);
      }
      .sl-settings__head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      }
      .sl-settings__title {
        margin: 0;
        font-size: 18px;
        line-height: 26px;
        font-weight: 600;
      }
      .sl-settings__desc {
        margin: 2px 0 0;
        font-size: 13px;
        line-height: 20px;
        color: var(--dsw-alias-label-secondary, currentColor);
      }
      .sl-settings__group {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding-top: 14px;
        border-top: 0.5px solid var(--dsw-alias-border-l2, currentColor);
      }
      .sl-settings__group-title {
        margin: 0;
        font-size: 14px;
        line-height: 20px;
        font-weight: 600;
      }
      .sl-settings__group-hint {
        margin: 0;
        font-size: 13px;
        line-height: 19px;
        color: var(--dsw-alias-label-secondary, currentColor);
      }
      .sl-form-row {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .sl-form-label {
        font-size: 13px;
        font-weight: 500;
      }
      .sl-check-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        cursor: pointer;
      }
      .sl-range {
        width: 100%;
        accent-color: var(--dsw-alias-label-primary, currentColor);
      }
      @container (max-width: 440px) {
        .sl-grid {
          grid-template-columns: minmax(0, 1fr);
        }
        .sl-ready-row__detail,
        .sl-ready-row__meta {
          white-space: normal;
        }
        .sl-ready-row__extra {
          padding-left: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .sl-console *, .sl-settings * {
          transition: none !important;
          animation: none !important;
        }
      }
    `;

    function NativeButton({ variant = 'outline', size = 'md', icon, className = '', children, ...rest }) {
      return h('button', {
        type: 'button',
        className: `sl-btn sl-btn--${variant} sl-btn--${size}${className ? ` ${className}` : ''}`,
        ...rest,
      }, icon || null, children);
    }

    function UiButton(props) {
      if (primitives.Button) return h(primitives.Button, { type: 'button', ...props });
      return h(NativeButton, props);
    }

    function UiStateDot({ state = 'idle', size = 8 }) {
      if (primitives.StateDot) return h(primitives.StateDot, { state, size });
      return h('span', {
        className: 'sl-dot',
        'data-state': state,
        'aria-hidden': true,
        style: { width: size, height: size },
      });
    }

    function SuhuangTabIcon({ size = 16 }) {
      if (primitives.IconListPenOutlineRegular) {
        return h(primitives.IconListPenOutlineRegular, { size });
      }
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        strokeWidth: 1.25,
        'aria-hidden': true,
      },
      h('path', { d: 'M4.9375 5.90295H11.0625', stroke: 'currentColor' }),
      h('path', { d: 'M4.9375 9.02991H8.27841', stroke: 'currentColor' }),
      h('path', {
        d: 'M12.5 1.32617C13.3039 1.32617 14 1.95171 14 2.77637V7.61328L13 8.68164V2.77637C13 2.55186 12.8007 2.32617 12.5 2.32617H3.5C3.1993 2.32617 3 2.55186 3 2.77637V13.2246C3.00044 13.4489 3.19963 13.6738 3.5 13.6738H8.32812L7.39258 14.6738H3.5C2.69637 14.6738 2.00042 14.0489 2 13.2246V2.77637C2 1.95171 2.69613 1.32617 3.5 1.32617H12.5Z',
        fill: 'currentColor',
      }),
      h('path', {
        d: 'M8.97212 14.3693C9.17511 14.5723 9.37811 14.7753 9.5811 14.9783C9.67012 14.8953 9.75914 14.8123 9.84815 14.7293C11.4505 13.2352 13.0528 11.7411 14.6551 10.247C14.7441 10.164 14.8331 10.081 14.9221 9.99803C14.5989 9.6748 14.2756 9.35157 13.9524 9.02834C13.8694 9.11736 13.7864 9.20637 13.7034 9.29539C12.2093 10.8977 10.7152 12.5 9.22113 14.1023C9.13813 14.1913 9.05513 14.2803 8.97212 14.3693Z',
        fill: 'currentColor',
      }),
      h('path', {
        d: 'M11.6323 13.7841C11.6323 14.0395 11.6323 14.295 11.6323 14.5504C11.6812 14.5523 11.7301 14.5543 11.779 14.5562C12.659 14.5913 13.539 14.6263 14.419 14.6614C14.4679 14.6633 14.5168 14.6653 14.5657 14.6672C14.5657 14.3339 14.5657 14.0006 14.5657 13.6672C14.5168 13.6692 14.4679 13.6711 14.419 13.6731C13.539 13.7081 12.659 13.7432 11.779 13.7783C11.7301 13.7802 11.6812 13.7821 11.6323 13.7841Z',
        fill: 'currentColor',
      }));
    }

    function RefreshIcon({ size = 14 }) {
      if (primitives.IconRefreshOutlineRegular) {
        return h(primitives.IconRefreshOutlineRegular, { size });
      }
      return h('svg', { viewBox: '0 0 16 16', width: size, height: size, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': true },
        h('path', { d: 'M13.5 8a5.5 5.5 0 1 1-1.3-3.55M13.5 2.5v2.75h-2.75', strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }

    function shortHash(hash) {
      return typeof hash === 'string' && hash.length > 12 ? `${hash.slice(0, 12)}…` : (hash || '');
    }

    function formatTime(timestamp) {
      return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString() : '';
    }

    function sameSelection(left, right) {
      return left?.provider === right?.provider
        && left?.model === right?.model
        && left?.reasoningEffort === right?.reasoningEffort;
    }

    function createSessionModelStore() {
      let current = null;
      const listeners = new Set();
      return {
        getSnapshot: () => current,
        set(next) {
          const normalized = next && typeof next.provider === 'string' && typeof next.model === 'string'
            ? {
                provider: next.provider,
                model: next.model,
                ...(typeof next.reasoningEffort === 'string' && next.reasoningEffort ? { reasoningEffort: next.reasoningEffort } : {}),
              }
            : null;
          if (sameSelection(current, normalized)) return;
          current = normalized;
          for (const listener of [...listeners]) {
            try { listener(); } catch {}
          }
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
      };
    }

    function useSessionModel(store) {
      const [selection, setSelection] = useState(() => store.getSnapshot());
      useEffect(() => {
        setSelection(store.getSnapshot());
        return store.subscribe(() => setSelection(store.getSnapshot()));
      }, [store]);
      return selection;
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

    const SUBJECT_LABELS_ZH = {
      math: '数学',
      chinese: '语文',
      english: '英语',
      physics: '物理',
      chemistry: '化学',
      biology: '生物',
      politics: '政治',
      history: '历史',
      geography: '地理',
    };

    function formatSubject(subject, t) {
      if (!subject) return '';
      const isZh = t('scoreUnit') === '分';
      const key = String(subject).toLowerCase();
      return (isZh && SUBJECT_LABELS_ZH[key]) || subject;
    }

    function formatSpecMeta(summary, t) {
      if (!summary || !summary.id) return '';
      const subject = formatSubject(summary.subject, t);
      const typeLabel = summary.type === 'fill_blank'
        ? `${t('specTypeFill')} ${summary.blankCount} ${t('specBlankUnit')}`
        : t('specTypeSingle');
      const scoreLabel = `${summary.maxScore} ${t('scoreUnit')}`;
      const stepLabel = summary.scoreStep === 0.5 ? `0.5 ${t('stepUnit')}` : null;
      return [subject, `#${summary.id}`, typeLabel, scoreLabel, stepLabel].filter(Boolean).join(' · ');
    }

    function formatSpecChip(summary, t) {
      if (!summary) return '';
      if (!summary.id) return summary.specName || '';
      const subject = formatSubject(summary.subject, t);
      return `${subject ? `${subject} ` : ''}#${summary.id} (${summary.maxScore}${t('scoreUnit')})`;
    }

    function phaseKey(phase, offline, reviewStop) {
      if (offline) return 'offline';
      if (phase === 'error' && reviewStop) return 'review';
      return phase || 'idle';
    }

    function phaseDotState(phase, offline, reviewStop) {
      if (offline) return 'error';
      if (phase === 'error') return reviewStop ? 'warning' : 'error';
      if (phase === 'completed') return 'done';
      if (phase === 'capture' || phase === 'grading' || phase === 'ready' || phase === 'submitting' || phase === 'stopping') return 'ongoing';
      return 'idle';
    }

    function sourceLabel(source, t) {
      if (source === 'session') return t('sourceSession');
      if (source === 'default') return t('sourceDefault');
      if (source === 'fallback') return t('sourceFallback');
      if (source === 'api-key') return t('sourceApi');
      return '—';
    }

    function StatusPill({ phase, offline, reviewStop, t }) {
      const key = phaseKey(phase, offline, reviewStop);
      const dotState = phaseDotState(phase, offline, reviewStop);
      return h('span', { className: 'sl-status', role: 'status', 'aria-live': 'polite' },
        h(UiStateDot, { state: dotState, size: 7 }),
        t(key));
    }

    function ClaimList({ claims, blockedPaperKey, busy, onRelease, t }) {
      if (!claims || claims.length === 0) {
        return h('p', { className: 'sl-note' }, t('noClaims'));
      }
      return h('ul', { className: 'sl-claims' }, claims.map(claim => h('li', {
        key: claim.paperKey,
        className: `sl-claim-row${claim.paperKey === blockedPaperKey ? ' sl-claim-row--blocked' : ''}`,
      },
      h('div', { className: 'sl-claim-meta' },
        h(UiStateDot, { state: claim.confirmedAt ? 'done' : 'warning', size: 7 }),
        h('code', { className: 'sl-code', title: claim.paperKey }, shortHash(claim.paperKey)),
        h('span', { className: 'sl-note' }, formatTime(claim.claimedAt)),
        h('span', { className: claim.confirmedAt ? 'sl-note' : 'sl-note sl-note--error' },
          t(claim.confirmedAt ? 'claimConfirmed' : 'claimUnconfirmed')),
      ),
      h(UiButton, {
        size: 'sm',
        variant: 'outline',
        disabled: busy,
        onClick: () => void onRelease(claim.paperKey),
      }, t('releaseClaim')))));
    }

    function Console({ t, variant = 'compact', onOpenRightTab, sessionModelStore }) {
      const compact = variant === 'compact';
      const sessionModel = useSessionModel(sessionModelStore);
      const selectionRef = useRef(sessionModel);
      selectionRef.current = sessionModel;

      const [status, setStatus] = useState(null);
      const [offline, setOffline] = useState(false);
      const [spec, setSpec] = useState(null);
      const [setupOpen, setSetupOpen] = useState(false);
      const [modeOverride, setModeOverride] = useState(null);
      const [key, setKey] = useState('');
      const [editingKey, setEditingKey] = useState(false);
      const [busy, setBusy] = useState(false);
      const [stopping, setStopping] = useState(false);
      const [error, setError] = useState('');
      const [preview, setPreview] = useState(null);
      const [claimsOpen, setClaimsOpen] = useState(false);
      const [claims, setClaims] = useState(null);
      const revision = useRef(0);
      const specRevision = useRef(0);
      const specInputRef = useRef(null);
      const autoPreviewKeyRef = useRef(null);

      const mode = modeOverride ?? (status?.settings?.defaultMode === 'api' ? 'api' : 'harness');

      const fetchStatus = useCallback(async signal => {
        const value = await request('status', { harnessSelection: selectionRef.current }, signal);
        setStatus(value);
        setOffline(false);
        return value;
      }, []);

      useEffect(() => {
        let timer;
        const lifetime = new AbortController();
        async function refresh() {
          const version = revision.current;
          try {
            const value = await request(
              'status',
              { harnessSelection: selectionRef.current },
              AbortSignal.any([lifetime.signal, AbortSignal.timeout(5_000)]),
            );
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
        const version = ++revision.current;
        request('status', { harnessSelection: sessionModel })
          .then(value => {
            if (version === revision.current) {
              setStatus(value);
              setOffline(false);
            }
          })
          .catch(() => {});
      }, [sessionModel]);

      useEffect(() => {
        if (!status?.previewAvailable) {
          autoPreviewKeyRef.current = null;
          setPreview(null);
        }
      }, [status?.previewAvailable]);

      useEffect(() => {
        setPreview(null);
      }, [status?.completed]);

      useEffect(() => {
        if (status?.active) {
          autoPreviewKeyRef.current = null;
          setPreview(null);
          setClaimsOpen(false);
          setSetupOpen(false);
        }
      }, [status?.active]);

      const reviewPreviewKey = status?.reviewStop && status?.previewAvailable
        ? `${status.completed}:${status.lastScore ?? ''}:${status.lastConfidence ?? ''}:${status.error ?? ''}`
        : null;

      useEffect(() => {
        if (!reviewPreviewKey || autoPreviewKeyRef.current === reviewPreviewKey) return;
        autoPreviewKeyRef.current = reviewPreviewKey;
        let cancelled = false;
        request('preview')
          .then(res => {
            if (!cancelled && res?.imageData) setPreview(res.imageData);
          })
          .catch(() => {});
        return () => { cancelled = true; };
      }, [reviewPreviewKey]);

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
          const { claims: nextClaims, released: _released, ...nextStatus } = await request('release-claim', {
            paperKey,
            harnessSelection: selectionRef.current,
          });
          setStatus(nextStatus);
          setClaims(nextClaims);
        });
      }

      async function selectSpec(event) {
        const file = event.target.files?.[0];
        event.target.value = '';
        const version = ++specRevision.current;
        setError('');
        if (!file) return;
        if (!/\.md$/i.test(file.name)) return setError(t('fileType'));
        if (!file.size) return setError(t('fileEmpty'));
        if (file.size > 48 * 1024) return setError(t('tooLarge'));
        let specText;
        try {
          specText = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
        } catch {
          if (version === specRevision.current) setError(t('fileEncoding'));
          return;
        }
        if (version !== specRevision.current) return;
        setSpec({ specName: file.name, specText });
        try {
          const nextStatus = await request('select-spec', {
            specName: file.name,
            specText,
            harnessSelection: selectionRef.current,
          });
          if (version === specRevision.current) {
            setStatus(nextStatus);
            setOffline(false);
          }
        } catch (failure) {
          if (version === specRevision.current) {
            setSpec(null);
            setError(failure.message || t('requestError'));
          }
        }
      }

      const running = status?.active === true;
      const browserConnected = !offline && status?.readyTabs === 1;
      const tabAttached = !offline && Boolean(status?.connected);
      const modelReady = mode === 'api' ? Boolean(status?.apiKeySet) : status?.accountStatus === 'ready';
      const savedSpec = status?.savedSpec ?? null;
      const activeSpec = spec
        ? (savedSpec?.specName === spec.specName ? { ...savedSpec, ...spec } : spec)
        : savedSpec;
      const hasSpec = Boolean(activeSpec);
      const startReady = !offline && status?.bridgeListening && browserConnected && hasSpec && modelReady;
      const startHint = !browserConnected
        ? (tabAttached ? 'needPageReady' : 'needTab')
        : !modelReady
          ? 'needModel'
          : !hasSpec
            ? 'needSpec'
            : null;
      const harnessTarget = status?.harnessModel ?? null;

      const tabRowStatus = offline ? 'idle' : browserConnected ? 'ok' : status?.bridgeError ? 'fail' : 'warn';
      const tabRowLabel = browserConnected
        ? t('connected')
        : tabAttached
          ? t('tabConnectedWaiting')
          : t('disconnected');
      const tabRowDetail = status?.bridgeError
        ? status.bridgeError
        : status?.readyTabs > 1
          ? t('multiple')
          : browserConnected
            ? t('tabReadyDetail')
            : tabAttached
              ? t('tabWaitingReadyDetail')
              : t('connectHelp');

      const conciseModelLabel = mode === 'api'
        ? 'deepseek-flash'
        : (harnessTarget?.model || t('harness'));

      const modelRowStatus = offline ? 'idle' : modelReady ? 'ok' : 'warn';
      const modelRowDetail = mode === 'api'
        ? `deepseek-flash · ${status?.apiKeySet ? t('keySet') : t('keyMissing')}`
        : harnessTarget?.available
          ? (status?.accountStatus === 'signed-out' ? `${harnessTarget.model} · ${t('harnessOut')}` : harnessTarget.model)
          : t('harnessNoModel');

      const specRowStatus = hasSpec ? 'ok' : 'idle';
      const specRowDetail = activeSpec ? activeSpec.specName : t('noSpecSelected');
      const specMetaLine = formatSpecMeta(activeSpec, t);
      const showKeyInput = mode === 'api' && (!status?.apiKeySet || editingKey);
      const showCollapsedSetup = startReady && !showKeyInput && (running || !setupOpen);

      const isReviewPause = !offline && !error && status?.phase === 'error' && Boolean(status?.reviewStop);
      const isHardError = Boolean(offline || error || (status?.phase === 'error' && !status?.reviewStop));
      const surfaceModifier = isHardError ? ' sl-surface--error' : isReviewPause ? ' sl-surface--review' : '';

      const paceLabel = status?.averageMs
        ? `${t('pacePrefix')} ${(status.averageMs / 1000).toFixed(1)}${t('paceUnit')}`
        : null;
      const surfaceMeta = [status?.specName || activeSpec?.specName, paceLabel].filter(Boolean).join(' · ');
      const confidenceDisplay = status?.lastConfidence == null
        ? '—'
        : `${Math.round(Number(status.lastConfidence) * 100)}%`;

      return h('main', { className: `sl-console${compact ? ' sl-console--compact' : ' sl-console--framed'}` },
        h('style', null, css),
        h('div', { className: 'sl-console__inner' },
          h('header', { className: 'sl-head' },
            h('div', { className: 'sl-head__text' },
              h('h1', { className: 'sl-head__title' }, t('title')),
              !compact && h('p', { className: 'sl-head__subtitle' }, t('subtitle')),
            ),
            h('div', { className: 'sl-head__actions' },
              h(StatusPill, {
                phase: !status && !offline ? 'loading' : (status?.phase ?? 'idle'),
                offline,
                reviewStop: status?.reviewStop,
                t,
              }),
              h(UiButton, {
                size: 'sm',
                variant: 'ghost',
                icon: h(RefreshIcon, { size: 14 }),
                'aria-label': t('refresh'),
                title: t('refresh'),
                disabled: busy,
                onClick: () => void perform(() => fetchStatus()),
              }, null),
              !compact && onOpenRightTab && h(UiButton, {
                size: 'sm',
                variant: 'ghost',
                onClick: () => {
                  try {
                    onOpenRightTab();
                  } catch (failure) {
                    setError(failure.message || t('rightPanelHint'));
                  }
                },
              }, t('openInRightPanel')),
            ),
          ),

          showCollapsedSetup ? h('div', { className: 'sl-ready-summary' },
            h('div', { className: 'sl-ready-summary__left' },
              h(UiStateDot, { state: 'done', size: 7 }),
              h('span', {
                className: 'sl-ready-summary__text',
                title: [t('connected'), conciseModelLabel, formatSpecChip(activeSpec, t)].filter(Boolean).join(' · '),
              }, [t('connected'), conciseModelLabel, formatSpecChip(activeSpec, t)].filter(Boolean).join(' · ')),
            ),
            !running && h(UiButton, {
              size: 'sm',
              variant: 'ghost',
              disabled: busy,
              onClick: () => setSetupOpen(true),
            }, t('adjustSetup')),
          ) : h('div', { className: 'sl-checklist-wrap' },
            h('ul', { className: 'sl-checklist' },
              h('li', { className: 'sl-ready-row', 'data-status': tabRowStatus },
                h('div', { className: 'sl-ready-row__top' },
                  h('span', { className: 'sl-ready-row__dot' }, h(UiStateDot, { state: tabRowStatus === 'ok' ? 'done' : tabRowStatus === 'fail' ? 'error' : 'warning', size: 7 })),
                  h('div', { className: 'sl-ready-row__text' },
                    h('span', { className: 'sl-ready-row__label' }, tabRowLabel),
                    h('span', { className: 'sl-ready-row__detail', title: tabRowDetail }, tabRowDetail),
                  ),
                ),
              ),

              h('li', { className: 'sl-ready-row', 'data-status': modelRowStatus },
                h('div', { className: 'sl-ready-row__top' },
                  h('span', { className: 'sl-ready-row__dot' }, h(UiStateDot, { state: modelRowStatus === 'ok' ? 'done' : 'warning', size: 7 })),
                  h('div', { className: 'sl-ready-row__text' },
                    h('span', { className: 'sl-ready-row__label' }, t('model')),
                    h('span', { className: 'sl-ready-row__detail', title: modelRowDetail }, modelRowDetail),
                  ),
                  h('div', { className: 'sl-ready-row__action' },
                    h('div', { className: 'sl-segmented', role: 'group', 'aria-label': t('model') },
                      h('button', {
                        type: 'button',
                        className: 'sl-segmented__option',
                        'aria-pressed': mode === 'harness' ? 'true' : 'false',
                        disabled: running || busy,
                        onClick: () => setModeOverride('harness'),
                      }, t('harness')),
                      h('button', {
                        type: 'button',
                        className: 'sl-segmented__option',
                        'aria-pressed': mode === 'api' ? 'true' : 'false',
                        disabled: running || busy,
                        onClick: () => setModeOverride('api'),
                      }, t('api')),
                    ),
                  ),
                ),
                mode === 'api' && h('div', { className: 'sl-ready-row__extra' },
                  showKeyInput ? h('div', { className: 'sl-inline sl-inline--grow' },
                    h('input', {
                      className: 'sl-input',
                      type: 'password',
                      placeholder: 'sk-…',
                      'aria-label': t('key'),
                      value: key,
                      autoComplete: 'off',
                      disabled: running || busy || offline,
                      onChange: event => setKey(event.target.value),
                    }),
                    h(UiButton, {
                      size: 'sm',
                      variant: 'primary',
                      disabled: running || busy || !key.trim() || offline,
                      onClick: () => perform(async () => {
                        setStatus(await request('save-key', { key, harnessSelection: selectionRef.current }));
                        setKey('');
                        setEditingKey(false);
                      }),
                    }, t('save')),
                    status?.apiKeySet && h(UiButton, {
                      size: 'sm',
                      variant: 'ghost',
                      disabled: running || busy,
                      onClick: () => { setEditingKey(false); setKey(''); },
                    }, t('cancel')),
                  ) : h('div', { className: 'sl-inline' },
                    h('span', { className: 'sl-note' }, t('keySet')),
                    h(UiButton, {
                      size: 'sm',
                      variant: 'ghost',
                      disabled: running || busy || offline,
                      onClick: () => setEditingKey(true),
                    }, t('changeKey')),
                    h(UiButton, {
                      size: 'sm',
                      variant: 'ghost',
                      disabled: running || busy || offline,
                      onClick: () => perform(async () => setStatus(await request('clear-key', { harnessSelection: selectionRef.current }))),
                    }, t('remove')),
                  ),
                ),
              ),

              h('li', { className: 'sl-ready-row', 'data-status': specRowStatus },
                h('div', { className: 'sl-ready-row__top' },
                  h('span', { className: 'sl-ready-row__dot' }, h(UiStateDot, { state: hasSpec ? 'done' : 'idle', size: 7 })),
                  h('div', { className: 'sl-ready-row__text' },
                    h('span', { className: 'sl-ready-row__label' }, t('spec')),
                    h('span', { className: 'sl-ready-row__detail', title: specRowDetail }, specRowDetail),
                    specMetaLine && h('span', { className: 'sl-ready-row__meta', title: specMetaLine }, specMetaLine),
                  ),
                  h('div', { className: 'sl-ready-row__action' },
                    h(UiButton, {
                      size: 'sm',
                      variant: hasSpec ? 'ghost' : 'outline',
                      disabled: running || busy,
                      onClick: () => specInputRef.current?.click(),
                    }, t(hasSpec ? 'changeSpec' : 'chooseSpec')),
                  ),
                ),
              ),
            ),
            startReady && setupOpen && !running && h('div', { className: 'sl-inline sl-inline--between' },
              h('span', null),
              h(UiButton, {
                size: 'sm',
                variant: 'ghost',
                onClick: () => setSetupOpen(false),
              }, t('collapseSetup')),
            ),
          ),

          h('input', {
            ref: specInputRef,
            type: 'file',
            accept: '.md,text/markdown',
            hidden: true,
            disabled: running || busy,
            onChange: selectSpec,
          }),

          h('div', { className: 'sl-hero-bar' },
            h(UiButton, {
              size: 'md',
              variant: 'primary',
              className: 'sl-btn--hero',
              disabled: running ? stopping || status?.phase === 'stopping' : busy || !startReady,
              onClick: running ? async () => {
                setStopping(true);
                revision.current += 1;
                setError('');
                try {
                  setStatus(await request('stop', { harnessSelection: selectionRef.current }));
                } catch (failure) {
                  setError(failure.message || t('requestError'));
                } finally {
                  revision.current += 1;
                  setStopping(false);
                }
              } : () => perform(async () => setStatus(await request('start', {
                ...(spec ? spec : {}),
                mode,
                harnessSelection: selectionRef.current,
              }))),
            }, running ? (stopping || status?.phase === 'stopping' ? t('stoppingBtn') : t('stop')) : t('start')),
            (running || startHint) && h('p', { className: 'sl-note' }, t(running ? 'finishOne' : startHint)),
          ),

          h('section', { className: `sl-surface${surfaceModifier}` },
            h('div', { className: 'sl-surface__head' },
              h('span', { className: 'sl-ready-row__label' },
                t(phaseKey(status?.phase ?? 'idle', offline, status?.reviewStop))),
              surfaceMeta && h('span', { className: 'sl-surface__meta' }, surfaceMeta),
            ),
            h('div', { className: 'sl-metrics' },
              h('div', { className: 'sl-metric' },
                h('span', { className: 'sl-metric__value' }, status ? String(status.completed) : '—'),
                h('span', { className: 'sl-metric__label' }, t('count')),
              ),
              h('div', { className: 'sl-metric' },
                h('span', { className: 'sl-metric__value' }, status?.lastScore == null ? '—' : String(status.lastScore)),
                h('span', { className: 'sl-metric__label' }, t('lastScore')),
              ),
              h('div', { className: 'sl-metric' },
                h('span', { className: 'sl-metric__value' }, confidenceDisplay),
                h('span', { className: 'sl-metric__label' }, t('confidence')),
              ),
            ),
            status && (status.lastBlanks?.length > 0 || status.lastReason) && h('div', { className: 'sl-decision' },
              status.lastBlanks?.length > 0 && h('div', { className: 'sl-blank-pills' },
                h('span', { className: 'sl-note' }, `${t('blanks')}:`),
                status.lastBlanks.map(blank => h('span', { key: blank.id, className: 'sl-pill' }, `${blank.id}: ${blank.score}`)),
              ),
              status.lastReason && h('p', { className: 'sl-note' }, `${t('reason')}: ${status.lastReason}`),
            ),
            (error || status?.error || offline) && h('p', {
              className: isReviewPause ? 'sl-note sl-note--warn' : 'sl-note sl-note--error',
              role: 'alert',
            }, error || (offline ? t('offline') : status?.error)),
            isReviewPause && h('p', { className: 'sl-note' }, t('reviewResumeHint')),
            status?.previewAvailable && preview && h('img', { className: 'sl-preview', alt: t('image'), src: preview }),
            status?.previewAvailable && h('div', { className: 'sl-inline' },
              h(UiButton, {
                size: 'sm',
                variant: 'ghost',
                disabled: busy,
                onClick: () => {
                  if (preview) setPreview(null);
                  else void perform(async () => setPreview((await request('preview')).imageData));
                },
              }, t(preview ? 'hide' : 'preview')),
            ),
            !running && !offline && status?.blockedPaperKey && h('div', { className: 'sl-blocked' },
              h('div', { className: 'sl-inline sl-inline--between' },
                h('div', { className: 'sl-inline' },
                  h('span', { className: 'sl-note sl-note--warn' }, t('blockedPaper')),
                  h('code', { className: 'sl-code sl-note', title: status.blockedPaperKey }, shortHash(status.blockedPaperKey)),
                ),
                h(UiButton, {
                  size: 'sm',
                  variant: 'outline',
                  disabled: busy,
                  onClick: () => void releaseClaim(status.blockedPaperKey),
                }, t('releaseThis')),
              ),
              h('p', { className: 'sl-note' }, t('releaseWarn')),
            ),
          ),

          status && !running && !offline && (status.blockedPaperKey || claimsOpen) && h('details', {
            className: 'sl-details',
            open: claimsOpen,
            onToggle: event => {
              const open = event.currentTarget.open;
              setClaimsOpen(open);
              if (open && claims === null && !busy) void loadClaims();
            },
          },
          h('summary', null, t('claimsTitle')),
          h('div', { className: 'sl-details__body' },
            h('div', { className: 'sl-inline' },
              h(UiButton, { size: 'sm', variant: 'outline', disabled: busy, onClick: () => void loadClaims() }, t('refresh')),
              h('span', { className: 'sl-note' }, t('releaseWarn')),
            ),
            h(ClaimList, {
              claims,
              blockedPaperKey: status.blockedPaperKey,
              busy,
              onRelease: releaseClaim,
              t,
            }),
          )),
        ),
      );
    }

    function SettingsSection({ t, onOpenConsole, close, sessionModelStore }) {
      const sessionModel = useSessionModel(sessionModelStore);
      const selectionRef = useRef(sessionModel);
      selectionRef.current = sessionModel;

      const [status, setStatus] = useState(null);
      const [offline, setOffline] = useState(false);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [savedNote, setSavedNote] = useState('');
      const [key, setKey] = useState('');
      const [claims, setClaims] = useState(null);
      const [draft, setDraft] = useState({
        defaultMode: 'harness',
        useOverride: false,
        confidenceValue: 0.9,
        keepFlaggedPreview: true,
      });
      const dirty = useRef(false);

      const syncDraft = useCallback(nextStatus => {
        if (dirty.current || !nextStatus?.settings) return;
        const s = nextStatus.settings;
        setDraft({
          defaultMode: s.defaultMode === 'api' ? 'api' : 'harness',
          useOverride: s.confidenceOverride != null,
          confidenceValue: s.confidenceOverride != null ? s.confidenceOverride : 0.9,
          keepFlaggedPreview: s.keepFlaggedPreview !== false,
        });
      }, []);

      const refreshAll = useCallback(async () => {
        setBusy(true);
        setError('');
        try {
          const [st, cl] = await Promise.all([
            request('status', { harnessSelection: selectionRef.current }),
            request('claims').catch(() => null),
          ]);
          setStatus(st);
          if (cl?.claims) setClaims(cl.claims);
          syncDraft(st);
          setOffline(false);
        } catch (failure) {
          setOffline(true);
          setError(failure.message || t('offline'));
        } finally {
          setBusy(false);
        }
      }, [syncDraft, t]);

      useEffect(() => {
        void refreshAll();
      }, [refreshAll]);

      useEffect(() => {
        request('status', { harnessSelection: sessionModel })
          .then(st => {
            setStatus(st);
            syncDraft(st);
            setOffline(false);
          })
          .catch(() => {});
      }, [sessionModel, syncDraft]);

      async function runOp(operation) {
        setBusy(true);
        setError('');
        setSavedNote('');
        try {
          await operation();
          setOffline(false);
        } catch (failure) {
          setError(failure.message || t('requestError'));
        } finally {
          setBusy(false);
        }
      }

      const running = status?.active === true;
      const harnessTarget = status?.harnessModel ?? null;
      const browserConnected = !offline && status?.readyTabs === 1;
      const tabAttached = !offline && Boolean(status?.connected);

      return h('div', { className: 'sl-settings', 'data-testid': 'suhuang-lite-settings' },
        h('style', null, css),
        h('div', { className: 'sl-settings__head' },
          h('div', null,
            h('h1', { className: 'sl-settings__title' }, t('settingsTitle')),
            h('p', { className: 'sl-settings__desc' }, t('settingsDesc')),
          ),
          h('div', { className: 'sl-inline' },
            h(UiButton, {
              size: 'sm',
              variant: 'outline',
              disabled: busy,
              onClick: () => void refreshAll(),
            }, t('refresh')),
            h(UiButton, {
              size: 'sm',
              variant: 'primary',
              onClick: () => {
                const opened = onOpenConsole?.();
                if (opened === false) setError(t('settingsConsoleUnavailable'));
                else close?.();
              },
            }, t('openConsole')),
          ),
        ),

        running && h('p', { className: 'sl-note sl-note--error' }, t('settingsActiveHint')),
        error && h('p', { className: 'sl-note sl-note--error', role: 'alert' }, error),
        savedNote && h('p', { className: 'sl-note sl-note--success', role: 'status' }, savedNote),

        h('div', { className: 'sl-settings__group' },
          h('h2', { className: 'sl-settings__group-title' }, t('settingsEnvTitle')),
          h('div', { className: 'sl-grid' },
            h('div', { className: 'sl-kv' },
              h('span', { className: 'sl-kv__k' }, t('bridgeLabel')),
              h('span', { className: 'sl-kv__v' }, status?.bridgeListening ? t('bridgeListening') : t('bridgeStopped')),
            ),
            h('div', { className: 'sl-kv' },
              h('span', { className: 'sl-kv__k' }, t(browserConnected ? 'connected' : tabAttached ? 'tabConnectedWaiting' : 'disconnected')),
              h('span', { className: 'sl-kv__v' },
                status?.readyTabs > 1
                  ? t('multiple')
                  : t(browserConnected ? 'tabReadyDetail' : tabAttached ? 'tabWaitingReadyDetail' : 'disconnected')),
            ),
          ),
        ),

        h('div', { className: 'sl-settings__group' },
          h('h2', { className: 'sl-settings__group-title' }, t('settingsModelTitle')),
          h('p', { className: 'sl-settings__group-hint' }, t('settingsModelHint')),
          h('div', { className: 'sl-form-row' },
            h('span', { className: 'sl-form-label' }, t('model')),
            h('div', { className: 'sl-segmented', role: 'group', 'aria-label': t('model') },
              h('button', {
                type: 'button',
                className: 'sl-segmented__option',
                'aria-pressed': draft.defaultMode === 'harness' ? 'true' : 'false',
                disabled: running || busy,
                onClick: () => {
                  dirty.current = true;
                  setSavedNote('');
                  setDraft(prev => ({ ...prev, defaultMode: 'harness' }));
                },
              }, t('harnessFull')),
              h('button', {
                type: 'button',
                className: 'sl-segmented__option',
                'aria-pressed': draft.defaultMode === 'api' ? 'true' : 'false',
                disabled: running || busy,
                onClick: () => {
                  dirty.current = true;
                  setSavedNote('');
                  setDraft(prev => ({ ...prev, defaultMode: 'api' }));
                },
              }, t('apiFull')),
            ),
          ),
          h('div', { className: 'sl-surface' },
            h('div', { className: 'sl-grid' },
              h('div', { className: 'sl-kv' },
                h('span', { className: 'sl-kv__k' }, t('settingsProvider')),
                h('span', { className: 'sl-kv__v' }, harnessTarget?.providerName || harnessTarget?.provider || '—'),
              ),
              h('div', { className: 'sl-kv' },
                h('span', { className: 'sl-kv__k' }, t('settingsModelId')),
                h('span', { className: 'sl-kv__v' }, harnessTarget?.model || '—'),
              ),
              h('div', { className: 'sl-kv' },
                h('span', { className: 'sl-kv__k' }, t('settingsSource')),
                h('span', { className: 'sl-kv__v' }, sourceLabel(harnessTarget?.source, t)),
              ),
              h('div', { className: 'sl-kv' },
                h('span', { className: 'sl-kv__k' }, t('settingsReasoning')),
                h('span', { className: 'sl-kv__v' }, harnessTarget?.reasoningEffort || '—'),
              ),
            ),
            h('p', { className: 'sl-note' }, t(
              status?.accountStatus === 'ready'
                ? 'harnessFollowing'
                : status?.accountStatus === 'signed-out'
                  ? 'harnessOut'
                  : 'harnessNoModel',
            )),
          ),
          h('div', { className: 'sl-form-row' },
            h('label', { className: 'sl-form-label', htmlFor: 'sl-settings-api-key' }, t('key')),
            h('div', { className: 'sl-inline sl-inline--grow' },
              h('input', {
                id: 'sl-settings-api-key',
                className: 'sl-input',
                type: 'password',
                placeholder: status?.apiKeySet ? '••••••••••••' : 'sk-…',
                value: key,
                autoComplete: 'off',
                disabled: running || busy || offline,
                onChange: event => setKey(event.target.value),
              }),
              h(UiButton, {
                size: 'sm',
                variant: 'outline',
                disabled: running || busy || !key.trim() || offline,
                onClick: () => runOp(async () => {
                  const next = await request('save-key', { key, harnessSelection: selectionRef.current });
                  setStatus(next);
                  setKey('');
                  setSavedNote(t('keySet'));
                }),
              }, t('save')),
              status?.apiKeySet && h(UiButton, {
                size: 'sm',
                variant: 'ghost',
                disabled: running || busy || offline,
                onClick: () => runOp(async () => {
                  setStatus(await request('clear-key', { harnessSelection: selectionRef.current }));
                }),
              }, t('remove')),
            ),
            h('p', { className: 'sl-note' }, t(status?.apiKeySet ? 'keySet' : 'keyMissing')),
          ),
        ),

        h('div', { className: 'sl-settings__group' },
          h('h2', { className: 'sl-settings__group-title' }, t('settingsReviewTitle')),
          h('p', { className: 'sl-settings__group-hint' }, t('settingsReviewHint')),
          h('div', { className: 'sl-form-row' },
            h('span', { className: 'sl-form-label' }, t('settingsThresholdMode')),
            h('div', { className: 'sl-segmented', role: 'group', 'aria-label': t('settingsThresholdMode') },
              h('button', {
                type: 'button',
                className: 'sl-segmented__option',
                'aria-pressed': !draft.useOverride ? 'true' : 'false',
                disabled: running || busy,
                onClick: () => {
                  dirty.current = true;
                  setSavedNote('');
                  setDraft(prev => ({ ...prev, useOverride: false }));
                },
              }, t('settingsThresholdSpec')),
              h('button', {
                type: 'button',
                className: 'sl-segmented__option',
                'aria-pressed': draft.useOverride ? 'true' : 'false',
                disabled: running || busy,
                onClick: () => {
                  dirty.current = true;
                  setSavedNote('');
                  setDraft(prev => ({ ...prev, useOverride: true }));
                },
              }, t('settingsThresholdCustom')),
            ),
          ),
          draft.useOverride && h('div', { className: 'sl-form-row' },
            h('div', { className: 'sl-inline' },
              h('label', { className: 'sl-form-label', htmlFor: 'sl-threshold-range' }, t('settingsThresholdValue')),
              h('strong', { className: 'sl-note sl-code' }, Number(draft.confidenceValue).toFixed(2)),
            ),
            h('input', {
              id: 'sl-threshold-range',
              className: 'sl-range',
              type: 'range',
              min: '0.50',
              max: '1.00',
              step: '0.01',
              value: draft.confidenceValue,
              disabled: running || busy,
              onChange: event => {
                dirty.current = true;
                setSavedNote('');
                setDraft(prev => ({ ...prev, confidenceValue: Number(event.target.value) }));
              },
            }),
          ),
          h('label', { className: 'sl-check-row' },
            h('input', {
              type: 'checkbox',
              checked: draft.keepFlaggedPreview,
              disabled: running || busy,
              onChange: event => {
                dirty.current = true;
                setSavedNote('');
                setDraft(prev => ({ ...prev, keepFlaggedPreview: event.target.checked }));
              },
            }),
            h('span', null, t('settingsKeepPreview')),
          ),
          h('div', null,
            h(UiButton, {
              size: 'sm',
              variant: 'primary',
              disabled: running || busy || offline,
              onClick: () => runOp(async () => {
                const payload = {
                  defaultMode: draft.defaultMode,
                  confidenceOverride: draft.useOverride ? Math.round(draft.confidenceValue * 100) / 100 : null,
                  keepFlaggedPreview: draft.keepFlaggedPreview,
                };
                const next = await request('save-settings', {
                  settings: payload,
                  harnessSelection: selectionRef.current,
                });
                dirty.current = false;
                setStatus(next);
                syncDraft(next);
                setSavedNote(t('settingsSaved'));
              }),
            }, t('settingsSave')),
          ),
        ),

        h('div', { className: 'sl-settings__group' },
          h('h2', { className: 'sl-settings__group-title' }, t('settingsChromeTitle')),
          h('p', { className: 'sl-note' }, t('settingsChromeGuide')),
        ),

        h('div', { className: 'sl-settings__group' },
          h('h2', { className: 'sl-settings__group-title' }, t('settingsClaimsTitle')),
          h('p', { className: 'sl-settings__group-hint' }, t('settingsClaimsHint')),
          h('div', { className: 'sl-inline' },
            h(UiButton, {
              size: 'sm',
              variant: 'outline',
              disabled: busy || offline,
              onClick: () => runOp(async () => {
                const res = await request('claims');
                setClaims(res.claims);
              }),
            }, t('loadClaims')),
          ),
          h(ClaimList, {
            claims,
            blockedPaperKey: status?.blockedPaperKey,
            busy: busy || running || offline,
            onRelease: paperKey => runOp(async () => {
              const { claims: nextClaims, released: _released, ...nextStatus } = await request('release-claim', {
                paperKey,
                harnessSelection: selectionRef.current,
              });
              setStatus(nextStatus);
              setClaims(nextClaims);
            }),
            t,
          }),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, messages), 'suhuang-lite locale');
        const t = ctx.locale.bind(ns);
        const sessionModelStore = createSessionModelStore();

        const layoutService = () => {
          try {
            return ctx.get?.('layout') ?? undefined;
          } catch {
            return undefined;
          }
        };

        let openRightTab;
        const redirectState = { inProgress: false, allowMainFallback: false };

        const selectMainPanel = () => {
          const layout = layoutService();
          if (typeof layout?.selectPanel !== 'function') return false;
          redirectState.allowMainFallback = true;
          try {
            layout.selectPanel(panelId);
          } finally {
            redirectState.allowMainFallback = false;
          }
          return true;
        };

        const openPreferredConsole = () => {
          if (openRightTab) {
            try {
              openRightTab();
              return true;
            } catch {
              // No active session or right sidebar unavailable -> fall back to main panel.
            }
          }
          return selectMainPanel();
        };

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: panelId,
          order: 60,
          locale: ns,
          label: () => t('title'),
        }, SuhuangTabIcon));

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: panelId,
          order: 120,
          locale: ns,
          label: () => t('title'),
          inject: () => ({ onOpenConsole: openPreferredConsole }),
        }, props => h(SettingsSection, {
          t: props?.t ?? t,
          onOpenConsole: props?.onOpenConsole ?? openPreferredConsole,
          close: props?.close,
          sessionModelStore,
        })));

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: panelId,
          locale: ns,
          inject: () => ({ onOpenRightTab: () => openRightTab?.() }),
        }, props => h(Console, {
          t: props?.t ?? t,
          variant: 'main',
          onOpenRightTab: openRightTab ? (props?.onOpenRightTab ?? openRightTab) : undefined,
          sessionModelStore,
        })));

        ctx.inject(['uiSession', 'modelDirectories'], modelCtx => {
          const uiSession = modelCtx.get?.('uiSession') ?? modelCtx.uiSession;
          const modelDirectories = modelCtx.get?.('modelDirectories') ?? modelCtx.modelDirectories;
          if (!uiSession?.current || !modelDirectories?.directoryFor) return;

          let unsubDirectory = () => {};
          const syncSessionModel = () => {
            unsubDirectory();
            unsubDirectory = () => {};
            const sessionId = uiSession.current.getSnapshot()?.key;
            if (!sessionId) {
              sessionModelStore.set(null);
              return;
            }
            try {
              const directory = modelDirectories.directoryFor(sessionId);
              sessionModelStore.set(directory?.store?.getSnapshot?.()?.current ?? null);
              if (typeof directory?.store?.subscribe === 'function') {
                unsubDirectory = directory.store.subscribe(() => {
                  sessionModelStore.set(directory.store.getSnapshot()?.current ?? null);
                });
              }
            } catch {
              sessionModelStore.set(null);
            }
          };

          syncSessionModel();
          const unsubSession = uiSession.current.subscribe(syncSessionModel);
          modelCtx.effect(() => () => {
            unsubDirectory();
            unsubSession();
            sessionModelStore.set(null);
          }, 'suhuang-lite: track session model');
        });

        ctx.inject(['sidebarRightTabs', 'sidebarRight', 'layout', 'uiSession'], rightCtx => {
          const registry = rightCtx.get?.('sidebarRightTabs') ?? rightCtx.sidebarRightTabs;
          const sidebarRight = rightCtx.get?.('sidebarRight') ?? rightCtx.sidebarRight;
          const layout = rightCtx.get?.('layout') ?? rightCtx.layout;
          const uiSession = rightCtx.get?.('uiSession') ?? rightCtx.uiSession;
          if (!registry || !sidebarRight || !layout || !uiSession) return;

          openRightTab = () => {
            if (!uiSession.current.getSnapshot()?.key) throw new Error(t('rightPanelHint'));
            const previousPanel = layout.panelInfo.getSnapshot()?.activePanelId ?? null;
            redirectState.inProgress = true;
            layout.selectPanel(null);
            try {
              sidebarRight.openTab(RIGHT_TAB_KIND);
            } catch (cause) {
              if (previousPanel === panelId) redirectState.allowMainFallback = true;
              try {
                layout.selectPanel(previousPanel);
              } finally {
                redirectState.allowMainFallback = false;
              }
              throw cause;
            } finally {
              redirectState.inProgress = false;
            }
          };

          rightCtx.effect(() => () => {
            openRightTab = undefined;
          }, 'suhuang-lite: reset right sidebar opener');

          rightCtx.effect(() => registry.register({
            id: RIGHT_TAB_ID,
            kind: RIGHT_TAB_KIND,
            title: () => t('title'),
            guide: [{
              id: 'console',
              order: 20,
              title: () => t('title'),
              description: () => t('tabHint'),
              icon: SuhuangTabIcon,
            }],
          }), 'suhuang-lite: right sidebar tab type');

          rightCtx.effect(() => rightCtx.slots.inject('sidebar.right.pane.tab.title', () => rightCtx.slots.register({
            name: 'sidebar.right.pane.tab.title',
            key: RIGHT_TAB_ID,
            locale: ns,
          }, props => h(React.Fragment, null,
            h(SuhuangTabIcon, { size: 16 }),
            h('span', { style: { marginInlineStart: 6 } }, (props?.t ?? t)('title'))))),
          'suhuang-lite: right sidebar tab title');

          rightCtx.effect(() => rightCtx.slots.inject('sidebar.right.pane.tab', () => rightCtx.slots.register({
            name: 'sidebar.right.pane.tab',
            key: RIGHT_TAB_ID,
            locale: ns,
          }, props => h(Console, {
            t: props?.t ?? t,
            variant: 'compact',
            sessionModelStore,
          }))), 'suhuang-lite: right sidebar tab body');

          const handlePanelChange = () => {
            const activePanelId = layout.panelInfo.getSnapshot()?.activePanelId ?? null;
            if (activePanelId !== panelId) return;
            if (redirectState.allowMainFallback) {
              redirectState.allowMainFallback = false;
              return;
            }
            if (redirectState.inProgress) return;
            if (!uiSession.current.getSnapshot()?.key) return;
            redirectState.inProgress = true;
            try {
              layout.selectPanel(null);
              sidebarRight.openTab(RIGHT_TAB_KIND);
            } catch {
              redirectState.allowMainFallback = true;
              try {
                layout.selectPanel(panelId);
              } finally {
                redirectState.allowMainFallback = false;
              }
            } finally {
              redirectState.inProgress = false;
            }
          };

          const unsubscribePanel = layout.panelInfo.subscribe(handlePanelChange);
          rightCtx.effect(() => unsubscribePanel, 'suhuang-lite: dock left click to right sidebar');
        });
      },
    };
  },
});
