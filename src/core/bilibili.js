import { BILIBILI_API_BASE } from './constants.js';

export class BiliApiError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = 'BiliApiError';
    this.code = code;
    this.httpStatus = options.httpStatus ?? null;
    this.kind = options.kind ?? '';
  }
}

const ERROR_HINTS = new Map([
  [-101, 'B 站账号未登录'],
  [-111, 'CSRF 校验失败，请刷新页面或重新登录'],
  [-352, '请求被 B 站风控校验拦截'],
  [-400, 'B 站拒绝了请求参数'],
  [-404, '目标不存在或已不可用'],
  [-412, '请求被 B 站风控拦截'],
  [-509, '请求过于频繁'],
  [-799, '请求过于频繁'],
  [22003, '用户位于黑名单中'],
  [22015, 'B 站账号异常或操作过快'],
]);

export function isRiskControlCode(code) {
  return new Set([-352, -412, -509, -799, 22015]).has(Number(code));
}

export function describeBiliError(code, message) {
  const numeric = Number(code);
  const hint = ERROR_HINTS.get(numeric) || 'B 站接口返回错误';
  const raw = String(message ?? '').trim();
  const detail = raw && raw !== '0' ? `；服务端信息：${raw.slice(0, 120)}` : '';
  return `${hint}（code ${Number.isFinite(numeric) ? numeric : String(code)}${detail}）`;
}

export function parseCookieValue(cookieString, name) {
  if (typeof cookieString !== 'string' || !name) return '';
  for (const part of cookieString.split(';')) {
    const trimmed = part.trim();
    const index = trimmed.indexOf('=');
    if (index <= 0) continue;
    if (trimmed.slice(0, index) !== name) continue;
    const raw = trimmed.slice(index + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return '';
}

export function parseUidFromHref(href) {
  if (typeof href !== 'string' || !href.trim()) return '';
  try {
    const url = new URL(href.trim(), 'https://www.bilibili.com');
    if (url.hostname !== 'space.bilibili.com') return '';
    const match = url.pathname.match(/^\/(\d{1,20})(?:\/|$)/);
    if (!match || /^0+$/.test(match[1])) return '';
    return match[1];
  } catch {
    return '';
  }
}

export function normalizeUid(uid) {
  const value = typeof uid === 'number' ? String(uid) : String(uid ?? '').trim();
  if (!/^\d{1,20}$/.test(value) || /^0+$/.test(value)) {
    throw new BiliApiError(-400, 'UID 格式无效。');
  }
  return value;
}

export function isBlockedAttribute(attribute) {
  const numeric = Number(attribute);
  return Number.isFinite(numeric) && (numeric & 128) === 128;
}

export function parseBlacklistPage(json) {
  if (!json || typeof json !== 'object' || typeof json.code !== 'number') {
    throw new BiliApiError(-1, '黑名单接口返回格式异常。');
  }
  if (json.code !== 0) {
    throw new BiliApiError(json.code, describeBiliError(json.code, json.message));
  }
  const data = json.data;
  if (!data || typeof data !== 'object' || !Array.isArray(data.list)) {
    throw new BiliApiError(-1, '黑名单接口缺少列表数据。');
  }
  return {
    total: Number.isFinite(Number(data.total)) ? Number(data.total) : data.list.length,
    list: data.list,
    reVersion: data.re_version ?? 0,
  };
}

export function buildBiliRequest(kind, params = {}, csrf = '') {
  if (kind === 'relation.get') {
    const uid = normalizeUid(params.uid);
    return {
      url: `${BILIBILI_API_BASE}/x/relation?fid=${encodeURIComponent(uid)}`,
      method: 'GET',
      headers: { Accept: 'application/json, text/plain, */*' },
    };
  }
  if (kind === 'blacklist.list') {
    const page = Number(params.page);
    const pageSize = 20;
    if (!Number.isInteger(page) || page < 1 || page > 100000) {
      throw new BiliApiError(-400, '黑名单页码无效。');
    }
    return {
      url: `${BILIBILI_API_BASE}/x/relation/blacks?re_version=0&ps=${pageSize}&pn=${page}`,
      method: 'GET',
      headers: { Accept: 'application/json, text/plain, */*' },
    };
  }
  if (kind === 'user.card') {
    const uid = normalizeUid(params.uid);
    return {
      url: `${BILIBILI_API_BASE}/x/web-interface/card?mid=${encodeURIComponent(uid)}&photo=false`,
      method: 'GET',
      headers: { Accept: 'application/json, text/plain, */*' },
    };
  }
  if (kind === 'relation.modify') {
    const uid = normalizeUid(params.uid);
    const act = Number(params.act);
    if (act !== 5 && act !== 6) {
      throw new BiliApiError(-400, '仅支持拉黑（act=5）与取消拉黑（act=6）。');
    }
    if (typeof csrf !== 'string' || csrf.length < 4 || /[&\s]/.test(csrf)) {
      throw new BiliApiError(-111, '未登录或无法读取 CSRF 校验信息，请刷新页面后重试。');
    }
    const body = new URLSearchParams({
      fid: uid,
      act: String(act),
      re_src: '11',
      csrf,
    }).toString();
    return {
      url: `${BILIBILI_API_BASE}/x/relation/modify`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json, text/plain, */*',
      },
      body,
    };
  }
  throw new BiliApiError(-400, '不支持的 B 站请求类型。');
}

export function isModifySuccess(json) {
  return Boolean(json && json.code === 0);
}

