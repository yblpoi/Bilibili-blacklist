import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadUiPrefs,
  resolveTheme,
  updateUiPrefs,
} from '../src/core/ui-prefs.js';
import { createMemoryStorage } from '../src/core/storage.js';

test('theme resolution supports light, dark and following the system', () => {
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('light', true), 'light');
});

test('UI prefs default to system theme and persisted floating-button docking', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(loadUiPrefs(storage), {
    version: 1,
    theme: 'system',
    fab: { side: 'right', top: null },
  });
  updateUiPrefs(storage, { theme: 'dark' });
  updateUiPrefs(storage, { fab: { side: 'left', top: 240 } });
  assert.deepEqual(loadUiPrefs(storage), {
    version: 1,
    theme: 'dark',
    fab: { side: 'left', top: 240 },
  });
  updateUiPrefs(storage, { theme: 'invalid', fab: { side: 'up', top: -1 } });
  assert.deepEqual(loadUiPrefs(storage), {
    version: 1,
    theme: 'dark',
    fab: { side: 'left', top: 240 },
  });
});

test('invalid stored UI prefs fall back safely', () => {
  const storage = createMemoryStorage();
  storage.set('bb:v2:ui-prefs', { version: 1, theme: 'neon', fab: { side: 'middle', top: 'x' } });
  assert.deepEqual(loadUiPrefs(storage), {
    version: 1,
    theme: 'system',
    fab: { side: 'right', top: null },
  });
});

