import { randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const PAPER_KEY = /^[a-f0-9]{64}$/;

export function openLocalState(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const tokenPath = join(directory, 'chrome-token');
  try {
    writeFileSync(tokenPath, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  const token = readFileSync(tokenPath, 'utf8');
  if (!PAPER_KEY.test(token)) throw new Error('The Suhuang Lite Chrome token is invalid.');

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

  return {
    token,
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
    close: () => db.close(),
  };
}
