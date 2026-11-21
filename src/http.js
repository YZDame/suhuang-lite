import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { RequestError } from './run.js';

export const BRIDGE_PORT = 17647;
export const BRIDGE_PATH = '/v1/bridge';
export const UI_PATH = '/api/suhuang-lite';
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const EXTENSION_ORIGIN = /^chrome-extension:\/\/[a-p]{32}$/;
const MAX_UI_REQUEST_BYTES = 128 * 1024;
const MAX_BRIDGE_REQUEST_BYTES = 8 * 1024 * 1024 + 4096;

function reply(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(body));
}

function jsonAction(handler, limit) {
  return async (request, response) => {
    try {
      if (request.method !== 'POST') throw new RequestError(405, '请使用 POST。');
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) {
        throw new RequestError(415, '请求需要 JSON。');
      }
      if (Number(request.headers['content-length'] ?? '0') > limit) {
        throw new RequestError(413, '请求内容超过大小上限。');
      }
      let received = 0;
      const chunks = [];
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        received += chunk.length;
        if (received > limit) {
          request.resume();
          throw new RequestError(413, '请求内容超过大小上限。');
        }
        chunks.push(chunk);
      }
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        throw new RequestError(400, '请求 JSON 无效。');
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400, '请求 JSON 无效。');
      reply(response, 200, await handler(body));
    } catch (error) {
      const known = error instanceof RequestError;
      if (!response.destroyed) reply(response, known ? error.status : 500, {
        error: known ? error.message : '本机阅卷服务无法处理此次请求。',
      });
    }
  };
}

// The Harness Connection service authenticates this exact route and admits only owner peers.
export function createUiHandler(handler) {
  return async request => {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    try {
      if (request.method !== 'POST') throw new RequestError(405, '请使用 POST。');
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
        throw new RequestError(415, '请求需要 JSON。');
      }
      let received = 0;
      const chunks = [];
      for await (const chunk of request.body ?? []) {
        received += chunk.length;
        if (received > MAX_UI_REQUEST_BYTES) throw new RequestError(413, '请求内容超过大小上限。');
        chunks.push(chunk);
      }
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        throw new RequestError(400, '请求 JSON 无效。');
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400, '请求 JSON 无效。');
      return Response.json(await handler(body), { headers });
    } catch (error) {
      const known = error instanceof RequestError;
      return Response.json({ error: known ? error.message : '本机阅卷服务无法处理此次请求。' }, {
        status: known ? error.status : 500,
        headers,
      });
    }
  };
}

export function createBridgeServer({ token, handler }) {
  const dispatch = jsonAction(handler, MAX_BRIDGE_REQUEST_BYTES);
  const expected = Buffer.from(`Bearer ${token}`);
  return createServer({ requestTimeout: 15_000, headersTimeout: 5_000 }, (request, response) => {
    if (request.url !== BRIDGE_PATH) return reply(response, 404, { error: '未找到 Chrome 桥接口。' });
    if (!LOOPBACK.has(request.socket.remoteAddress) || request.headers.host !== `127.0.0.1:${request.socket.localPort}`) {
      return reply(response, 403, { error: 'Chrome 桥只接受本机连接。' });
    }
    const origin = request.headers.origin;
    if (origin && !EXTENSION_ORIGIN.test(origin)) return reply(response, 403, { error: '只接受 Chrome 扩展来源。' });
    if (origin) response.setHeader('Access-Control-Allow-Origin', origin);
    if (origin && request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      }).end();
      return;
    }
    const supplied = Buffer.from(request.headers.authorization ?? '');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return reply(response, 401, { error: 'Chrome 配对码无效。请从 DSH 面板重新复制。' });
    }
    return dispatch(request, response);
  });
}
