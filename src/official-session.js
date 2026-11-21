import { clearOfficialToken, normalizeOfficialToken, OFFICIAL_API_BASE, readOfficialToken, saveOfficialToken } from './model.js';
import { RequestError } from './run.js';

const SESSION_KEY = 'dsh-suhuang-lite/official-session';
const REFRESH_COOKIE = 'new_api_refresh';
const KEY_NAME = 'Suhuang Lite';
const CHECK_INTERVAL = 30_000;

export function createOfficialSession({ credentials, fetchImpl = fetch, state }) {
  let refreshToken;
  let accessToken;
  let profile;
  let checkedAt = 0;
  let syncError = null;
  let relayOwner;
  let pending = Promise.resolve();

  function queue(operation) {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  }

  async function request(path, { method = 'GET', body, bearer, refresh } = {}) {
    const headers = { Accept: 'application/json', 'Accept-Language': 'zh-CN' };
    if (body) headers['Content-Type'] = 'application/json';
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    if (refresh) {
      headers.Cookie = `${REFRESH_COOKIE}=${refresh}`;
      headers.Origin = OFFICIAL_API_BASE;
    }
    let response;
    let data;
    try {
      response = await fetchImpl(`${OFFICIAL_API_BASE}${path}`, {
        method, headers, body: body ? JSON.stringify(body) : undefined,
        redirect: 'error', signal: AbortSignal.timeout(4_000),
      });
      data = await response.json();
    } catch {
      throw new RequestError(502, '账户服务暂时无法连接，请稍后重试。');
    }
    if (response.status === 401 || response.status === 403) {
      throw new RequestError(401, '登录已失效，请重新登录。');
    }
    if (!response.ok || data?.success !== true) {
      const invalidLogin = path === '/api/user/login' && response.ok;
      throw new RequestError(invalidLogin ? 422 : 502, invalidLogin
        ? (data?.message || '用户名或密码不正确。')
        : '账户服务暂时无法完成操作，请稍后重试。');
    }
    return { response, data: data.data };
  }

  async function loadSession() {
    if (refreshToken !== undefined) return;
    const record = await credentials.readRecord(SESSION_KEY);
    const key = record?.kind === 'grant' ? record.payload?.key : null;
    refreshToken = typeof key === 'string' && /^[\w.~-]+$/.test(key) ? key : null;
  }

  async function forgetSession() {
    refreshToken = null;
    accessToken = null;
    profile = null;
    checkedAt = 0;
    syncError = null;
    relayOwner = null;
    await Promise.all([credentials.deleteRecord(SESSION_KEY), clearOfficialToken(credentials)]);
  }

  function readBundle({ response, data }) {
    const refresh = response.headers.getSetCookie().find(cookie => cookie.startsWith(`${REFRESH_COOKIE}=`))
      ?.match(/^new_api_refresh=([\w.~-]+);/)?.[1];
    if (typeof data?.access_token !== 'string' || !/^[\w.-]+$/.test(data.access_token) || !refresh) {
      throw new RequestError(403, '此账号需要额外验证，暂时无法在插件内登录。');
    }
    return { access: data.access_token, refresh };
  }

  async function remember(bundle) {
    await credentials.modifyRecord(SESSION_KEY, async () => ({ kind: 'grant', payload: { key: bundle.refresh } }));
    accessToken = bundle.access;
    refreshToken = bundle.refresh;
  }

  async function readProfile(bearer) {
    const [reply, status] = await Promise.all([
      request('/lite-pro/entitlement', { bearer }),
      request('/api/status'),
    ]);
    const user = reply.data;
    const pricing = status.data;
    if (!Number.isSafeInteger(user?.id) || user.id < 1 || typeof user.username !== 'string'
        || typeof user.hasPro !== 'boolean' || !Number.isSafeInteger(user.quota)
        || pricing?.quota_display_type !== 'CNY' || !Number.isFinite(pricing.quota_per_unit)
        || pricing.quota_per_unit <= 0 || !Number.isFinite(pricing.usd_exchange_rate)
        || pricing.usd_exchange_rate <= 0) {
      throw new RequestError(502, '账户服务返回的数据不完整。');
    }
    return {
      id: user.id,
      name: user.username,
      balance: Math.round(user.quota / pricing.quota_per_unit * pricing.usd_exchange_rate * 100) / 100,
      hasPro: user.hasPro,
    };
  }

  function applyProfile(value) {
    profile = value;
    checkedAt = Date.now();
    syncError = null;
  }

  async function sync() {
    await loadSession();
    if (!refreshToken) return;
    try {
      if (accessToken) {
        try {
          applyProfile(await readProfile(accessToken));
          return;
        } catch (error) {
          if (error.status !== 401) throw error;
        }
      }
      await remember(readBundle(await request('/api/user/auth/refresh', { method: 'POST', refresh: refreshToken })));
      applyProfile(await readProfile(accessToken));
    } catch (error) {
      if (error.status === 401) await forgetSession();
      else {
        profile = null;
        checkedAt = Date.now();
        syncError = error.message;
      }
      throw error;
    }
  }

  async function prepareRelay() {
    if (profile.id === relayOwner && await readOfficialToken(credentials)) return;
    const query = async () => {
      const { data } = await request('/api/token/search?keyword=Suhuang%20Lite', { bearer: accessToken });
      return data?.items?.find(item => item.name === KEY_NAME && item.status === 1
        && item.model_limits_enabled === true && item.model_limits === 'deepseek-flash' && item.unlimited_quota === true
        && Number.isSafeInteger(item.id) && item.id > 0 && item.expired_time === -1 && !item.allow_ips?.trim());
    };
    let key = await query();
    if (!key) {
      await request('/api/token/', { method: 'POST', bearer: accessToken, body: {
        name: KEY_NAME, expired_time: -1, unlimited_quota: true, model_limits_enabled: true,
        model_limits: 'deepseek-flash', allow_user_quota_query: true,
      } });
      key = await query();
    }
    if (!key) throw new RequestError(502, '阅卷凭据尚未就绪，请稍后重试。');
    const { data } = await request(`/api/token/${key.id}/key`, { method: 'POST', bearer: accessToken });
    const value = typeof data?.key === 'string' && !data.key.startsWith('sk-') ? `sk-${data.key}` : data?.key;
    await saveOfficialToken(credentials, normalizeOfficialToken(value));
    relayOwner = profile.id;
  }

  return {
    view: () => queue(async () => {
      await loadSession();
      if (refreshToken && Date.now() - checkedAt >= CHECK_INTERVAL) await sync().catch(() => {});
      const isPro = profile?.hasPro === true;
      const proEnabled = isPro && state.isProModeEnabled(profile.id);
      return {
        connected: Boolean(refreshToken), isPro, proEnabled, proUnlocked: proEnabled,
        name: profile?.name ?? null, balance: profile?.balance ?? null, syncError,
      };
    }),
    signIn: (rawUsername, password) => queue(async () => {
      const username = typeof rawUsername === 'string' ? rawUsername.trim() : '';
      if (!username || username.length > 128 || typeof password !== 'string' || !password || password.length > 128) {
        throw new RequestError(422, '请输入用户名和密码。');
      }
      const bundle = readBundle(await request('/api/user/login', { method: 'POST', body: { username, password } }));
      const value = await readProfile(bundle.access);
      await clearOfficialToken(credentials);
      relayOwner = null;
      await remember(bundle);
      applyProfile(value);
    }),
    refresh: () => queue(async () => {
      await sync();
      if (!profile) throw new RequestError(401, '请先登录苏黄共阅账号。');
    }),
    signOut: () => queue(async () => {
      await loadSession();
      try {
        if (refreshToken) await request('/api/user/auth/logout', { method: 'POST', bearer: accessToken, refresh: refreshToken });
      } finally {
        await forgetSession();
      }
    }),
    setProEnabled: enabled => queue(async () => {
      await sync();
      if (!profile?.hasPro) throw new RequestError(403, '当前账号尚未开通 Pro。');
      state.setProModeEnabled(profile.id, enabled);
    }),
    authorize: mode => queue(async () => {
      await sync();
      if (!profile) throw new RequestError(422, '请先在设置中登录苏黄共阅账号。');
      if (mode === 'official') {
        await prepareRelay();
      } else if (!profile.hasPro || !state.isProModeEnabled(profile.id)) {
        throw new RequestError(403, '请使用已开通 Pro 的账号，并在设置中启用 Pro。');
      }
    }),
  };
}
