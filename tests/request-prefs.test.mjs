import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_REQUEST_DELAY,
  describeDelayRange,
  loadRequestPrefs,
  normalizeRequestDelay,
  saveRequestPrefs,
  validateRequestDelay,
} from '../src/core/request-prefs.js';
import { createMemoryStorage } from '../src/core/storage.js';
import { STORAGE_KEYS } from '../src/core/constants.js';

test('request delay defaults to 500–4000ms and validates the 500ms floor', () => {
  assert.deepEqual(DEFAULT_REQUEST_DELAY, { minMs: 500, maxMs: 4000 });
  assert.deepEqual(validateRequestDelay({ minMs: 500, maxMs: 4000 }), {
    ok: true, errors: [], value: { minMs: 500, maxMs: 4000 },
  });
  assert.deepEqual(validateRequestDelay({ minMs: 1200, maxMs: 1200 }), {
    ok: true, errors: [], value: { minMs: 1200, maxMs: 1200 },
  });
  for (const bad of [
    { minMs: 499, maxMs: 4000 },
    { minMs: 500, maxMs: 499 },
    { minMs: 100, maxMs: 300 },
    { minMs: 500.5, maxMs: 1000 },
    { minMs: '', maxMs: 4000 },
    { minMs: 2000, maxMs: 1000 },
    { minMs: 500, maxMs: 4_000_000 },
    {},
  ]) {
    const result = validateRequestDelay(bad);
    assert.equal(result.ok, false, JSON.stringify(bad));
    assert.ok(result.errors.length > 0);
  }
});

test('request delay saves, loads and describes random or fixed ranges', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(loadRequestPrefs(storage), { minMs: 500, maxMs: 4000 });
  const saved = saveRequestPrefs(storage, { minMs: 800, maxMs: 1600 });
  assert.equal(saved.ok, true);
  const raw = storage.get(STORAGE_KEYS.REQUEST_PREFS);
  assert.equal(raw.version, 1);
  assert.equal(raw.minMs, 800);
  assert.equal(raw.maxMs, 1600);
  assert.equal(typeof raw.updatedAt, 'string');
  assert.deepEqual(loadRequestPrefs(storage), { minMs: 800, maxMs: 1600 });
  assert.equal(describeDelayRange(loadRequestPrefs(storage)), '800–1600ms');
  assert.equal(describeDelayRange({ minMs: 1200, maxMs: 1200 }), '1200ms');
  const rejected = saveRequestPrefs(storage, { minMs: 100, maxMs: 200 });
  assert.equal(rejected.ok, false);
  assert.deepEqual(loadRequestPrefs(storage), { minMs: 800, maxMs: 1600 });
});

test('stored invalid ranges are clamped to at least 500ms and never reversed', () => {
  assert.deepEqual(normalizeRequestDelay({ minMs: 100, maxMs: 300 }), { minMs: 500, maxMs: 500 });
  assert.deepEqual(normalizeRequestDelay({ minMs: 1000, maxMs: 700 }), { minMs: 1000, maxMs: 1000 });
  assert.deepEqual(normalizeRequestDelay({ minMs: 2000, maxMs: 9000 }), { minMs: 2000, maxMs: 9000 });
  assert.deepEqual(normalizeRequestDelay(null), { minMs: 500, maxMs: 4000 });
  const storage = createMemoryStorage();
  storage.set(STORAGE_KEYS.REQUEST_PREFS, { minMs: 50, maxMs: 200 });
  assert.deepEqual(loadRequestPrefs(storage), { minMs: 500, maxMs: 500 });
});

