import {
  EFFORT_VALUES,
  MAX_LLM_SOURCES,
  MAX_SOURCE_NAME_LENGTH,
  PROTOCOLS,
  STORAGE_KEYS,
} from './constants.js';
import { buildEndpoint } from './llm-protocols.js';
import { validateBaseUrl } from './settings.js';
import { isVaultRecord } from './vault.js';

const MAX_MODEL_LENGTH = 200;
const SOURCE_ID_RE = /^[A-Za-z0-9._-]{1,80}$/;

function isoNow(now = Date.now) {
  const value = typeof now === 'function' ? now() : now;
  return new Date(value).toISOString();
}

function cleanText(value, maxLength) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function createEmptyConfig(now = Date.now) {
  return {
    version: 2,
    activeId: null,
    effort: 'off',
    sources: [],
    updatedAt: isoNow(now),
  };
}

export function createSourceId(now = Date.now, cryptoImpl = globalThis.crypto) {
  const timestamp = typeof now === 'function' ? now() : now;
  const bytes = new Uint8Array(6);
  if (cryptoImpl?.getRandomValues) cryptoImpl.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  const randomPart = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `src-${Number(timestamp).toString(36)}-${randomPart}`;
}

/**
 * Validate an LLM source draft (protocol, Base URL and model ID). The API Key
 * is intentionally not part of this function: it is encrypted into the same
 * source entry by the trusted vault/service layer.
 */
export function validateSourceDraft(input) {
  const source = input && typeof input === 'object' ? input : {};
  const errors = [];
  const protocol = PROTOCOLS.includes(source.protocol) ? source.protocol : '';
  if (!protocol) errors.push('请选择支持的 LLM 协议。');

  const baseCheck = validateBaseUrl(source.baseUrl);
  if (!baseCheck.ok) errors.push(baseCheck.error);

  const model = typeof source.model === 'string' ? source.model.trim() : '';
  if (!model) errors.push('请填写模型 ID。');
  else if (model.length > MAX_MODEL_LENGTH) errors.push('模型 ID 过长。');
  else if (/[\u0000-\u001f\u007f]/.test(model)) errors.push('模型 ID 包含非法控制字符。');

  if (errors.length) return { ok: false, errors, value: null };

  let endpoint = '';
  try {
    endpoint = buildEndpoint(protocol, baseCheck.value);
  } catch (error) {
    errors.push(error?.message || '无法生成请求地址。');
  }
  if (errors.length) return { ok: false, errors, value: null };

  const rawName = cleanText(source.name, MAX_SOURCE_NAME_LENGTH);
  const name = rawName || model.slice(0, MAX_SOURCE_NAME_LENGTH);
  return {
    ok: true,
    errors: [],
    value: {
      name,
      protocol,
      baseUrl: baseCheck.value,
      model,
      endpoint,
    },
  };
}

export function validateEffort(effort) {
  return EFFORT_VALUES.includes(effort) ? effort : '';
}

function sanitizeStoredSource(raw, seenIds) {
  if (!raw || typeof raw !== 'object') return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!SOURCE_ID_RE.test(id) || seenIds.has(id)) return null;
  const checked = validateSourceDraft(raw);
  if (!checked.ok) return null;
  seenIds.add(id);
  const timestamp = isoNow();
  return {
    id,
    name: checked.value.name,
    protocol: checked.value.protocol,
    baseUrl: checked.value.baseUrl,
    model: checked.value.model,
    key: isVaultRecord(raw.key) ? raw.key : null,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : timestamp,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : timestamp,
  };
}

export function sanitizeStoredConfig(raw, now = Date.now) {
  if (!raw || typeof raw !== 'object' || raw.version !== 2) return null;
  const seenIds = new Set();
  const sources = [];
  if (Array.isArray(raw.sources)) {
    for (const candidate of raw.sources) {
      const source = sanitizeStoredSource(candidate, seenIds);
      if (!source) continue;
      sources.push(source);
      if (sources.length >= MAX_LLM_SOURCES) break;
    }
  }
  let activeId = typeof raw.activeId === 'string' ? raw.activeId : null;
  if (!sources.some((source) => source.id === activeId)) {
    activeId = sources[0]?.id || null;
  }
  return {
    version: 2,
    activeId,
    effort: EFFORT_VALUES.includes(raw.effort) ? raw.effort : 'off',
    sources,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : isoNow(now),
  };
}

function migrateLegacyConfig(storage, now = Date.now) {
  const config = createEmptyConfig(now);
  const legacySettings = storage.get(STORAGE_KEYS.SETTINGS, null);
  const legacyVault = storage.get(STORAGE_KEYS.VAULT, null);
  if (!legacySettings || typeof legacySettings !== 'object') {
    return { config, migrated: false };
  }
  const checked = validateSourceDraft(legacySettings);
  if (!checked.ok) {
    return { config, migrated: true };
  }
  const timestamp = isoNow(now);
  const id = 'legacy-source-1';
  config.sources.push({
    id,
    name: checked.value.name,
    protocol: checked.value.protocol,
    baseUrl: checked.value.baseUrl,
    model: checked.value.model,
    key: isVaultRecord(legacyVault) ? legacyVault : null,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  config.activeId = id;
  if (EFFORT_VALUES.includes(legacySettings.effort)) config.effort = legacySettings.effort;
  return { config, migrated: true };
}

export function saveLlmConfig(storage, config, now = Date.now) {
  config.version = 2;
  config.updatedAt = isoNow(now);
  storage.set(STORAGE_KEYS.LLM_CONFIG, config);
  return config;
}

/**
 * Load the v2 multi-source LLM config. If it does not exist yet, migrate the
 * legacy single-source settings/vault one time (if present).
 */
export function loadLlmConfig(storage, options = {}) {
  const now = options.now ?? Date.now;
  const raw = storage.get(STORAGE_KEYS.LLM_CONFIG, null);
  if (raw && typeof raw === 'object' && raw.version === 2) {
    return sanitizeStoredConfig(raw, now) || createEmptyConfig(now);
  }
  const migrated = migrateLegacyConfig(storage, now);
  if (migrated.migrated) saveLlmConfig(storage, migrated.config, now);
  return migrated.config;
}

export function getActiveSource(config) {
  if (!config || !Array.isArray(config.sources)) return null;
  return config.sources.find((source) => source.id === config.activeId) || config.sources[0] || null;
}

export function getSourceById(config, id) {
  if (!config || !Array.isArray(config.sources) || typeof id !== 'string') return null;
  return config.sources.find((source) => source.id === id) || null;
}

export function publicSource(source) {
  return {
    id: source.id,
    name: source.name,
    protocol: source.protocol,
    baseUrl: source.baseUrl,
    model: source.model,
    hasKey: isVaultRecord(source.key),
    createdAt: source.createdAt,
    updatedAt: source.updatedAt,
  };
}

export function publicState(config) {
  return {
    version: 2,
    activeId: config.activeId,
    effort: config.effort,
    sources: config.sources.map(publicSource),
  };
}
