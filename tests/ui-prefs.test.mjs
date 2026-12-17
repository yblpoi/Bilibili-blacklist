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
    fab: { side: 'right', top: null, idleOpacityPercent: 22 },
  });
  updateUiPrefs(storage, { theme: 'dark' });
  updateUiPrefs(storage, { fab: { side: 'left', top: 240, idleOpacityPercent: 45 } });
  assert.deepEqual(loadUiPrefs(storage), {
    version: 1,
    theme: 'dark',
    fab: { side: 'left', top: 240, idleOpacityPercent: 45 },
  });
  updateUiPrefs(storage, { theme: 'invalid', fab: { side: 'up', top: -1 } });
  assert.deepEqual(loadUiPrefs(storage), {
    version: 1,
    theme: 'dark',
    fab: { side: 'left', top: 240, idleOpacityPercent: 45 },
  });
});

test('invalid stored UI prefs fall back safely', () => {
  const storage = createMemoryStorage();
  storage.set('bb:v2:ui-prefs', { version: 1, theme: 'neon', fab: { side: 'middle', top: 'x' } });
  assert.deepEqual(loadUiPrefs(storage), {
    version: 1,
    theme: 'system',
    fab: { side: 'right', top: null, idleOpacityPercent: 22 },
  });
});

test('floating button idle opacity can be changed and is clamped to 0–100%', () => {
  const storage = createMemoryStorage();
  updateUiPrefs(storage, { fab: { idleOpacityPercent: 0 } });
  assert.equal(loadUiPrefs(storage).fab.idleOpacityPercent, 0);
  updateUiPrefs(storage, { fab: { idleOpacityPercent: 65 } });
  assert.equal(loadUiPrefs(storage).fab.idleOpacityPercent, 65);
  updateUiPrefs(storage, { fab: { idleOpacityPercent: 250 } });
  assert.equal(loadUiPrefs(storage).fab.idleOpacityPercent, 100);
  updateUiPrefs(storage, { fab: { idleOpacityPercent: -20 } });
  assert.equal(loadUiPrefs(storage).fab.idleOpacityPercent, 0);
  updateUiPrefs(storage, { fab: { idleOpacityPercent: 'oops' } });
  assert.equal(loadUiPrefs(storage).fab.idleOpacityPercent, 0);
  updateUiPrefs(storage, { theme: 'light' });
  assert.equal(loadUiPrefs(storage).fab.idleOpacityPercent, 0);
});
