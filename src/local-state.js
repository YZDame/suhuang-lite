import { closeSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PAPER_KEY = /^[a-f0-9]{64}$/;
const DEFAULT_SETTINGS = Object.freeze({
  defaultMode: 'harness',
  confidenceOverride: null,
  keepFlaggedPreview: true,
});

function normalizeSettingsRow(rows) {
  const result = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    let parsed;
    try {
      parsed = JSON.parse(value);
    } catch {
      continue;
    }
    if (key === 'defaultMode' && (parsed === 'harness' || parsed === 'api')) {
      result.defaultMode = parsed;
    } else if (key === 'confidenceOverride' && (parsed === null || (typeof parsed === 'number' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 1))) {
      result.confidenceOverride = parsed === null ? null : Math.round(parsed * 100) / 100;
    } else if (key === 'keepFlaggedPreview' && typeof parsed === 'boolean') {
      result.keepFlaggedPreview = parsed;
    }
  }
  return result;
}

export function openLocalState(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });

  const path = join(directory, 'submissions.sqlite');
  closeSync(openSync(path, 'a', 0o600));
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS submissions (
      paper_key TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      claimed_at INTEGER NOT NULL,
      confirmed_at INTEGER
    ) STRICT;
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    ) STRICT;
  `);
  const lookup = db.prepare('SELECT 1 FROM submissions WHERE paper_key = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO submissions VALUES (?, ?, ?, NULL)');
  const update = db.prepare('UPDATE submissions SET confirmed_at = ? WHERE paper_key = ?');
  const list = db.prepare(`
    SELECT paper_key AS paperKey, run_id AS runId, claimed_at AS claimedAt, confirmed_at AS confirmedAt
    FROM submissions
    ORDER BY claimed_at DESC, rowid DESC
    LIMIT ?
  `);
  const remove = db.prepare('DELETE FROM submissions WHERE paper_key = ?');
  const listSettings = db.prepare('SELECT key, value FROM settings');
  const getSetting = db.prepare('SELECT value FROM settings WHERE key = ?');
  const upsertSetting = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);

  function getSettings() {
    return normalizeSettingsRow(listSettings.all());
  }

  function getLastSpec() {
    const row = getSetting.get('lastSpec');
    if (!row) return null;
    try {
      const parsed = JSON.parse(row.value);
      if (parsed && typeof parsed.specName === 'string' && typeof parsed.specText === 'string') {
        return { specName: parsed.specName, specText: parsed.specText };
      }
    } catch {}
    return null;
  }

  function saveLastSpec({ specName, specText }) {
    if (typeof specName !== 'string' || typeof specText !== 'string') return;
    upsertSetting.run('lastSpec', JSON.stringify({ specName, specText }));
  }

  function saveSettings(patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new Error('设置内容无效。');
    }
    const updates = [];
    if (Object.hasOwn(patch, 'defaultMode')) {
      if (patch.defaultMode !== 'harness' && patch.defaultMode !== 'api') {
        throw new Error('默认模型连接方式必须是 harness 或 api。');
      }
      updates.push(['defaultMode', JSON.stringify(patch.defaultMode)]);
    }
    if (Object.hasOwn(patch, 'confidenceOverride')) {
      const value = patch.confidenceOverride;
      if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)) {
        throw new Error('置信度阈值必须在 0 到 1 之间，或为默认不覆盖。');
      }
      const normalized = value === null ? null : Math.round(value * 100) / 100;
      updates.push(['confidenceOverride', JSON.stringify(normalized)]);
    }
    if (Object.hasOwn(patch, 'keepFlaggedPreview')) {
      if (typeof patch.keepFlaggedPreview !== 'boolean') {
        throw new Error('复核保留答题卡预览设置必须为布尔值。');
      }
      updates.push(['keepFlaggedPreview', JSON.stringify(patch.keepFlaggedPreview)]);
    }
    for (const [key, value] of updates) {
      upsertSetting.run(key, value);
    }
    return getSettings();
  }

  return {
    hasClaim: paperKey => lookup.get(paperKey) !== undefined,
    claim: (paperKey, runId) => insert.run(paperKey, runId, Date.now()).changes === 1,
    confirm: paperKey => update.run(Date.now(), paperKey),
    listClaims: (limit = 20) => {
      const count = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 200) : 20;
      return list.all(count).map(row => ({
        paperKey: row.paperKey,
        runId: row.runId,
        claimedAt: row.claimedAt,
        confirmedAt: row.confirmedAt ?? null,
      }));
    },
    releaseClaim: paperKey => {
      if (typeof paperKey !== 'string' || !PAPER_KEY.test(paperKey)) return false;
      return remove.run(paperKey).changes === 1;
    },
    getSettings,
    saveSettings,
    getLastSpec,
    saveLastSpec,
    close: () => db.close(),
  };
}
