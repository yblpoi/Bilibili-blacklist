import {
  MAX_STORED_KEYWORDS,
  STORAGE_KEYS,
} from './constants.js';
import {
  isKeywordUsable,
  normalizeDisplayText,
  normalizeKeyword,
  parseKeywordLines,
} from './ai-analysis.js';

export function loadKeywords(storage) {
  const raw = storage.get(STORAGE_KEYS.KEYWORDS, null);
  const list = Array.isArray(raw?.keywords) ? raw.keywords : [];
  return normalizeStoredKeywords(list).slice(0, MAX_STORED_KEYWORDS);
}

export function normalizeStoredKeywords(rawList) {
  const seen = new Set();
  const result = [];
  for (const raw of rawList || []) {
    if (typeof raw !== 'string') continue;
    const display = normalizeDisplayText(raw)
      .replace(/^["'`“”‘’]+|["'`“”‘’]+$/g, '')
      .trim();
    if (!isKeywordUsable(display, { filterGeneric: true })) continue;
    const key = normalizeKeyword(display);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(display);
  }
  return result;
}

export function saveKeywords(storage, keywords) {
  const normalized = normalizeStoredKeywords(keywords).slice(-MAX_STORED_KEYWORDS);
  storage.set(STORAGE_KEYS.KEYWORDS, {
    version: 1,
    keywords: normalized,
    updatedAt: new Date().toISOString(),
  });
  return normalized;
}

/**
 * Append a generated keyword batch to the saved library. Existing user edits
 * are preserved; duplicate folded forms are ignored.
 */
export function mergeKeywords(storage, generated) {
  const existing = loadKeywords(storage);
  const before = new Set(existing.map(normalizeKeyword));
  const merged = normalizeStoredKeywords([...existing, ...(generated || [])]);
  if (merged.length > MAX_STORED_KEYWORDS) merged.splice(0, merged.length - MAX_STORED_KEYWORDS);
  storage.set(STORAGE_KEYS.KEYWORDS, {
    version: 1,
    keywords: merged,
    updatedAt: new Date().toISOString(),
  });
  const added = merged.filter((term) => !before.has(normalizeKeyword(term)));
  return { keywords: merged, added };
}

export function saveKeywordsFromText(storage, text) {
  const parsed = parseKeywordLines(text);
  const keywords = saveKeywords(storage, parsed.keywords);
  return { keywords, dropped: parsed.dropped };
}

export function keywordsToText(keywords) {
  return (keywords || []).join('\n');
}
