import { randomUUID } from 'node:crypto';
import { RequestError } from './run.js';

const PRODUCT_ID = 'pdt_0NhVrCU4vp1TsjQIVde9V';
const CREDENTIAL = 'dsh-suhuang-lite/pro-license';
const CHECK_INTERVAL = 15 * 60_000;
const OFFLINE_GRACE = 24 * 60 * 60_000;
const CODE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,255}$/;
const INSTANCE = /^lki_[A-Za-z0-9]+$/;

function readStored(record) {
  if (record?.kind !== 'grant') return null;
  try {
    const value = JSON.parse(record.payload.key);
    if (CODE.test(value.code) && INSTANCE.test(value.instance)
        && value.productId === PRODUCT_ID && Number.isSafeInteger(value.checkedAt)) return value;
  } catch {}
  return null;
}

export function createLicense({ credentials, fetchImpl = fetch, now = Date.now }) {
  let stored;
  let active = false;
  let retryAt = 0;
  let syncError = null;
  let pending = Promise.resolve();

  function queue(operation) {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  }

  async function load() {
    if (stored !== undefined) return;
    stored = readStored(await credentials.readRecord(CREDENTIAL));
    active = Boolean(stored?.checkedAt && now() - stored.checkedAt < OFFLINE_GRACE);
  }

  async function save(value) {
    await credentials.modifyRecord(CREDENTIAL, async () => ({
      kind: 'grant', payload: { key: JSON.stringify(value) },
    }));
    stored = value;
  }

  async function request(origin, path, payload) {
    try {
      return await fetchImpl(origin + path, {
        method: payload ? 'POST' : 'GET',
        headers: payload ? { 'Content-Type': 'application/json' } : { Accept: 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(6_000),
      });
    } catch {
      throw new RequestError(502, '暂时无法连接授权服务，请稍后重试。');
    }
  }

  const origin = 'https://live.dodopayments.com';
  async function deactivate(code, instance) {
    const response = await request(origin, '/licenses/deactivate', {
      license_key: code, license_key_instance_id: instance,
    });
    if (!response.ok && ![403, 404].includes(response.status)) {
      throw new RequestError(502, '暂时无法解除本机激活，请稍后重试。');
    }
  }

  async function validate() {
    await load();
    if (!stored) return;
    retryAt = now() + CHECK_INTERVAL;
    try {
      const response = await request(origin, '/licenses/validate', {
        license_key: stored.code, license_key_instance_id: stored.instance,
      });
      const result = response.ok ? await response.json().catch(() => null) : null;
      if (result?.valid === true) {
        await save({ ...stored, checkedAt: now() });
        active = true;
      } else if (result?.valid === false || [403, 404].includes(response.status)) {
        await save({ ...stored, checkedAt: 0 });
        active = false;
      } else {
        throw new RequestError(502, '暂时无法验证激活状态，请稍后重试。');
      }
      syncError = active ? null : '激活码已失效或本机激活已解除。';
    } catch (error) {
      active = Boolean(stored.checkedAt && now() - stored.checkedAt < OFFLINE_GRACE);
      syncError = error.message;
    }
  }

  return {
    view: () => queue(async () => {
      await load();
      if (stored && now() >= retryAt) await validate();
      return { active, stored: Boolean(stored), syncError };
    }),
    activate: raw => queue(async () => {
      const code = typeof raw === 'string' ? raw.trim() : '';
      if (!CODE.test(code)) throw new RequestError(422, '请输入 Dodo Payments 发出的 Suhuang Pro 激活码。');
      await load();
      if (stored) {
        if (code !== stored.code) throw new RequestError(409, '请先解除旧的本机激活。');
        await validate();
        if (!active) throw new RequestError(403, syncError);
        return;
      }
      const response = await request(origin, '/licenses/activate', {
        license_key: code, name: 'Suhuang Lite / ' + randomUUID().slice(0, 8),
      });
      if (response.status === 422) throw new RequestError(422, '激活次数已达上限，请先在旧客户端解除激活。');
      if ([400, 403, 404].includes(response.status)) throw new RequestError(403, '激活码无效或已失效。');
      const result = response.ok ? await response.json().catch(() => null) : null;
      if (!INSTANCE.test(result?.id)) throw new RequestError(502, '激活服务暂时不可用，请稍后重试。');
      if (result.product?.product_id !== PRODUCT_ID) {
        await deactivate(code, result.id);
        throw new RequestError(403, '这枚激活码不属于 Suhuang Pro。');
      }
      try {
        await save({ code, instance: result.id, productId: PRODUCT_ID, checkedAt: now() });
      } catch (error) {
        await deactivate(code, result.id).catch(() => {});
        throw error;
      }
      active = true;
      retryAt = now() + CHECK_INTERVAL;
      syncError = null;
    }),
    refresh: () => queue(validate),
    clear: () => queue(async () => {
      await load();
      if (stored) await deactivate(stored.code, stored.instance);
      await credentials.deleteRecord(CREDENTIAL);
      stored = null;
      active = false;
      syncError = null;
    }),
    authorize: () => queue(async () => {
      await load();
      if (stored && now() >= retryAt) await validate();
      if (!active) throw new RequestError(403, '请先在苏黄共阅设置中激活 Suhuang Pro。');
    }),
  };
}
