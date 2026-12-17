import { STORAGE_KEYS } from './constants.js';

const MAX_KNOWN_BLOCKED = 5000;

export function loadKnownBlocked(storage) {
  const raw = storage.get(STORAGE_KEYS.KNOWN_BLOCKED, null);
  const uids = Array.isArray(raw?.uids) ? raw.uids.filter((uid) => /^\d{1,20}$/.test(String(uid))) : [];
  return new Set(uids.map(String));
}

function persistKnownBlocked(storage, set) {
  const uids = Array.from(set).slice(-MAX_KNOWN_BLOCKED);
  storage.set(STORAGE_KEYS.KNOWN_BLOCKED, { version: 1, uids, updatedAt: new Date().toISOString() });
}

export function rememberBlocked(storage, uid) {
  const set = loadKnownBlocked(storage);
  set.add(String(uid));
  persistKnownBlocked(storage, set);
  return set;
}

export function forgetBlocked(storage, uid) {
  const set = loadKnownBlocked(storage);
  set.delete(String(uid));
  persistKnownBlocked(storage, set);
  return set;
}

