import {
  API_DELAY_LIMIT_MS,
  API_DELAY_MAX_MS,
  API_DELAY_MIN_MS,
  STORAGE_KEYS,
} from './constants.js';

export const DEFAULT_REQUEST_DELAY = Object.freeze({
  minMs: API_DELAY_MIN_MS,
  maxMs: API_DELAY_MAX_MS,
});

export function validateRequestDelay(input) {
  const source = input && typeof input === 'object' ? input : {};
  const minMs = Number(source.minMs);
  const maxMs = Number(source.maxMs);
  const errors = [];
  if (!Number.isFinite(minMs) || !Number.isInteger(minMs)) {
    errors.push('最短等待时间必须是整数毫秒数。');
  } else if (minMs < API_DELAY_MIN_MS) {
    errors.push(`最短等待时间不得低于 ${API_DELAY_MIN_MS}ms。`);
  } else if (minMs > API_DELAY_LIMIT_MS) {
    errors.push(`等待时间不得超过 ${API_DELAY_LIMIT_MS}ms。`);
  }
  if (!Number.isFinite(maxMs) || !Number.isInteger(maxMs)) {
    errors.push('最长等待时间必须是整数毫秒数。');
  } else if (maxMs < API_DELAY_MIN_MS) {
    errors.push(`最长等待时间不得低于 ${API_DELAY_MIN_MS}ms。`);
  } else if (maxMs > API_DELAY_LIMIT_MS) {
    errors.push(`等待时间不得超过 ${API_DELAY_LIMIT_MS}ms。`);
  }
  if (errors.length === 0 && maxMs < minMs) {
    errors.push('最长等待时间不能小于最短等待时间。');
  }
  if (errors.length > 0) return { ok: false, errors, value: null };
  return { ok: true, errors: [], value: { minMs, maxMs } };
}

/**
 * Best-effort normalization for internal executor reads. Invalid stored values
 * fall back to the safe default 500–4000ms; floor is always 500ms.
 */
export function normalizeRequestDelay(input) {
  const checked = validateRequestDelay(input);
  if (checked.ok) return checked.value;
  const source = input && typeof input === 'object' ? input : {};
  const minCandidate = Number(source.minMs);
  const maxCandidate = Number(source.maxMs);
  const minMs = Number.isFinite(minCandidate)
    ? Math.min(Math.max(Math.round(minCandidate), API_DELAY_MIN_MS), API_DELAY_LIMIT_MS)
    : API_DELAY_MIN_MS;
  const fallbackMax = Number.isFinite(maxCandidate)
    ? Math.min(Math.max(Math.round(maxCandidate), API_DELAY_MIN_MS), API_DELAY_LIMIT_MS)
    : API_DELAY_MAX_MS;
  return { minMs, maxMs: Math.max(minMs, fallbackMax) };
}

export function loadRequestPrefs(storage) {
  const raw = storage.get(STORAGE_KEYS.REQUEST_PREFS, null);
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_REQUEST_DELAY };
  return normalizeRequestDelay(raw);
}

export function saveRequestPrefs(storage, input) {
  const checked = validateRequestDelay(input);
  if (!checked.ok) return checked;
  storage.set(STORAGE_KEYS.REQUEST_PREFS, {
    version: 1,
    minMs: checked.value.minMs,
    maxMs: checked.value.maxMs,
    updatedAt: new Date().toISOString(),
  });
  return { ok: true, errors: [], value: checked.value };
}

export function describeDelayRange(range) {
  const { minMs, maxMs } = normalizeRequestDelay(range);
  return minMs === maxMs ? `${minMs}ms` : `${minMs}–${maxMs}ms`;
}

