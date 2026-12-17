import { PROTOCOL_META } from './constants.js';
import { buildEndpoint } from './llm-protocols.js';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const MAX_URL_LENGTH = 2048;

export function validateBaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return { ok: false, error: 'Base URL 必须是文本。' };
  const value = rawUrl.trim();
  if (!value) return { ok: false, error: '请填写 Base URL。' };
  if (value.length > MAX_URL_LENGTH) return { ok: false, error: 'Base URL 过长。' };
  let url;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, error: 'Base URL 不是有效的网址。' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'Base URL 中不能包含用户名或密码。' };
  }
  if (url.hash) {
    return { ok: false, error: 'Base URL 不能包含 # 片段。' };
  }
  if (url.protocol === 'http:') {
    if (!LOOPBACK_HOSTS.has(url.hostname)) {
      return { ok: false, error: '仅允许 HTTPS 地址；本机 localhost / 127.0.0.1 可使用 HTTP。' };
    }
  } else if (url.protocol !== 'https:') {
    return { ok: false, error: '仅支持 HTTPS 或本机 HTTP 地址。' };
  }
  return { ok: true, value };
}

export function endpointPreview(protocol, baseUrl) {
  try {
    return buildEndpoint(protocol, baseUrl);
  } catch {
    return '';
  }
}

export function defaultBaseUrlFor(protocol) {
  return PROTOCOL_META[protocol]?.defaultBaseUrl || PROTOCOL_META['openai-chat'].defaultBaseUrl;
}
