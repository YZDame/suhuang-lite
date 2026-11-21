const ENDPOINT = 'http://127.0.0.1:17647/v1/bridge';
export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const HEX_64 = /^[0-9a-f]{64}$/;
const QUESTION_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const PAPER_INDEX = /^[a-zA-Z0-9_-]{1,32}$/;

export function zhixueOrigin(address) {
  try {
    const url = new URL(address);
    const host = url.hostname;
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password &&
        /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*zhixue\.com$/.test(host)) return url.origin;
  } catch {
    // Chrome can omit the URL of an unsupported tab.
  }
  return null;
}

export function validImageData(data) {
  if (typeof data !== 'string' || data.length > 4 * Math.ceil(MAX_IMAGE_BYTES / 3) + 24) return false;
  const match = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!match || match[0].length !== data.length) return false;
  const encoded = match[1];
  const padding = encoded.endsWith('==') ? 2 : Number(encoded.endsWith('='));
  return encoded.length % 4 === 0 && encoded.length * 3 / 4 - padding <= MAX_IMAGE_BYTES;
}

export function imageType(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return 'png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
  if (bytes.length >= 12 && [82, 73, 70, 70].every((value, index) => bytes[index] === value) &&
      [87, 69, 66, 80].every((value, index) => bytes[index + 8] === value)) return 'webp';
  return null;
}

export function bytesToBase64(bytes) {
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  }
  return btoa(chunks.join(''));
}

export async function readImageResponse(response) {
  if (!response?.ok || !response.body || Number(response.headers.get('Content-Length')) > MAX_IMAGE_BYTES) return null;
  if (response.url) {
    try {
      const finalUrl = new URL(response.url);
      if (finalUrl.protocol !== 'https:') return null;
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
      if (length > MAX_IMAGE_BYTES) {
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

export async function fetchZhixueImage(url, request = fetch) {
  if (typeof url !== 'string' || !zhixueOrigin(url)) return null;
  try {
    const response = await request(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-cache',
      signal: AbortSignal.timeout(10_000),
    });
    const bytes = await readImageResponse(response);
    const type = bytes && imageType(bytes);
    if (!type) return null;
    const imageData = `data:image/${type};base64,${bytesToBase64(bytes)}`;
    return validImageData(imageData) ? imageData : null;
  } catch {
    return null;
  }
}

const PHASES = new Set(['idle', 'capture', 'grading', 'ready', 'submitting', 'stopping', 'stopped', 'completed', 'error']);
const score = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
export const opaqueId = value => typeof value === 'string' && value.length > 0 && value.length <= 256;
export const hexKey = value => typeof value === 'string' && value.length === 64 && HEX_64.test(value);
export const validQuestionId = value => value === null || (typeof value === 'string' && QUESTION_ID.test(value));
export const validPaperIndex = value => value === null || (typeof value === 'string' && PAPER_INDEX.test(value));

export function validDecision(decision) {
  return decision && opaqueId(decision.id) && hexKey(decision.paperKey) && score(decision.score) &&
    Array.isArray(decision.blanks) && decision.blanks.every(blank => blank && opaqueId(blank.id) && score(blank.score)) &&
    new Set(decision.blanks.map(blank => blank.id)).size === decision.blanks.length;
}

export function validPoll(data) {
  return data && PHASES.has(data.phase) && (data.runId === null || opaqueId(data.runId)) &&
    (data.decision === null || validDecision(data.decision)) &&
    (data.phase !== 'ready' || (opaqueId(data.runId) && validDecision(data.decision)));
}

export class BridgeError extends Error {
  constructor(status) {
    super('Bridge request failed');
    this.status = status;
  }
}

export async function bridgeRequest(attachment, action, fields, request = fetch) {
  try {
    const response = await request(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${attachment.token}`, 'Content-Type': 'application/json' },
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
      body: JSON.stringify({ ...fields, action, executorId: attachment.executorId }),
    });
    if (!response.ok) throw new BridgeError(response.status);
    if (action === 'poll' || action === 'claim') return await response.json();
    return null;
  } catch (error) {
    if (error instanceof BridgeError) throw error;
    throw new BridgeError(null);
  }
}
