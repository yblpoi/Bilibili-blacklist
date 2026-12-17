import {
  PROTOCOLS,
  PROTOCOL_META,
  EFFORT_VALUES,
  STORAGE_KEYS,
  defaultSettings,
} from './constants.js';
import { buildEndpoint, LLMProtocolError } from './llm-protocols.js';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const MAX_URL_LENGTH = 2048;
const MAX_MODEL_LENGTH = 200;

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

export function validateSettings(input) {
  const errors = [];
  const source = input && typeof input === 'object' ? input : {};
  const protocol = PROTOCOLS.includes(source.protocol) ? source.protocol : '';
  if (!protocol) errors.push('请选择支持的 LLM 协议。');

  const baseCheck = validateBaseUrl(source.baseUrl);
  if (!baseCheck.ok) errors.push(baseCheck.error);

  const model = typeof source.model === 'string' ? source.model.trim() : '';
  if (!model) errors.push('请填写模型 ID。');
  else if (model.length > MAX_MODEL_LENGTH) errors.push('模型 ID 过长。');
  else if (/[\u0000-\u001f\u007f]/.test(model)) errors.push('模型 ID 包含非法控制字符。');

  const effort = EFFORT_VALUES.includes(source.effort) ? source.effort : '';
  if (!effort) errors.push('请选择有效的思考强度。');

  if (errors.length) return { ok: false, errors, value: null };

  let endpoint = '';
  try {
    endpoint = buildEndpoint(protocol, baseCheck.value);
  } catch (error) {
    if (error instanceof LLMProtocolError) errors.push(error.message);
    else errors.push('无法生成请求地址。');
  }
  if (errors.length) return { ok: false, errors, value: null };

  return {
    ok: true,
    errors: [],
    value: {
      version: 1,
      protocol,
      baseUrl: baseCheck.value,
      model,
      effort,
      endpoint,
    },
  };
}

export function endpointPreview(protocol, baseUrl) {
  try {
    return buildEndpoint(protocol, baseUrl);
  } catch {
    return '';
  }
}

export function loadSettings(storage) {
  const saved = storage.get(STORAGE_KEYS.SETTINGS, null);
  if (!saved) {
    const settings = defaultSettings();
    return { settings, valid: false, errors: [] };
  }
  const checked = validateSettings(saved);
  if (!checked.ok) {
    return {
      settings: { ...defaultSettings(), ...saved },
      valid: false,
      errors: checked.errors,
    };
  }
  const { endpoint: _endpoint, ...settings } = checked.value;
  return { settings, valid: true, errors: [] };
}

export function saveSettings(storage, input) {
  const checked = validateSettings(input);
  if (!checked.ok) return checked;
  const { endpoint: _endpoint, ...settings } = checked.value;
  const stored = storage.set(STORAGE_KEYS.SETTINGS, settings);
  if (stored === false) {
    return { ok: false, errors: ['写入本地设置失败。'], value: null };
  }
  return { ok: true, errors: [], value: checked.value };
}

export function protocolDefaultSettings(protocol) {
  const meta = PROTOCOL_META[protocol];
  const settings = defaultSettings();
  if (meta) {
    settings.protocol = protocol;
    settings.baseUrl = meta.defaultBaseUrl;
  }
  return settings;
}

