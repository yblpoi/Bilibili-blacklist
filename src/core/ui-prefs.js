import { STORAGE_KEYS } from './constants.js';

export const THEME_OPTIONS = Object.freeze([
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]);

export const THEME_VALUES = Object.freeze(THEME_OPTIONS.map((item) => item.value));
export const FAB_SIDES = Object.freeze(['left', 'right']);
export const DEFAULT_IDLE_OPACITY_PERCENT = 22;

export function normalizeIdleOpacityPercent(value, fallback = DEFAULT_IDLE_OPACITY_PERCENT) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.round(Math.min(100, Math.max(0, numeric)));
}

export function resolveTheme(preference, systemPrefersDark = false) {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

export function loadUiPrefs(storage) {
  const raw = storage.get(STORAGE_KEYS.UI_PREFS, null);
  const theme = THEME_VALUES.includes(raw?.theme) ? raw.theme : 'system';
  const rawSide = raw?.fab?.side;
  const side = FAB_SIDES.includes(rawSide) ? rawSide : 'right';
  const rawTop = raw?.fab?.top;
  const top = typeof rawTop === 'number' && Number.isFinite(rawTop) && rawTop >= 0 ? rawTop : null;
  const idleOpacityPercent =
    raw?.fab?.idleOpacityPercent === undefined
      ? DEFAULT_IDLE_OPACITY_PERCENT
      : normalizeIdleOpacityPercent(raw.fab.idleOpacityPercent);
  return {
    version: 1,
    theme,
    fab: { side, top, idleOpacityPercent },
  };
}

export function updateUiPrefs(storage, patch = {}) {
  const current = loadUiPrefs(storage);
  const next = {
    version: 1,
    theme: THEME_VALUES.includes(patch.theme) ? patch.theme : current.theme,
    fab: {
      side: FAB_SIDES.includes(patch.fab?.side) ? patch.fab.side : current.fab.side,
      top:
        typeof patch.fab?.top === 'number' &&
        Number.isFinite(patch.fab.top) &&
        patch.fab.top >= 0
          ? patch.fab.top
          : current.fab.top,
      idleOpacityPercent:
        patch.fab && Object.prototype.hasOwnProperty.call(patch.fab, 'idleOpacityPercent')
          ? normalizeIdleOpacityPercent(
              patch.fab.idleOpacityPercent,
              current.fab.idleOpacityPercent,
            )
          : current.fab.idleOpacityPercent,
    },
  };
  storage.set(STORAGE_KEYS.UI_PREFS, next);
  return next;
}
