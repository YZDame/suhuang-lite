import { readFile } from 'node:fs/promises';
import { parseSpec } from '../../src/spec.js';

try {
  const path = process.argv[2];
  if (!path) throw new Error('用法：node validate.mjs <评分细则.md>');
  const file = await readFile(path);
  if (file.length > 48 * 1024) throw new Error('评分细则超过 48 KiB。');
  const spec = parseSpec(new TextDecoder('utf-8', { fatal: true }).decode(file));
  console.log(JSON.stringify({
    id: spec.id,
    type: spec.type,
    ...(spec.type === 'fill_blank' ? { blankMode: spec.blankMode } : {}),
    maxScore: spec.maxScore,
  }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
