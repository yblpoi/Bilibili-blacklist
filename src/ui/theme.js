import {
  loadUiPrefs,
  resolveTheme,
  THEME_VALUES,
  updateUiPrefs,
} from '../core/ui-prefs.js';

/**
 * Applies the theme to the shadow host and to the page root (the latter is
 * used by the injected light-DOM “拉黑” row buttons). When the preference is
 * "system", a prefers-color-scheme media query change is applied immediately.
 */
export function createThemeController(options = {}) {
  const storage = options.storage;
  const host = options.host;
  const doc = options.doc ?? document;
  const win = options.win ?? window;
  const onChange = options.onChange;
  if (!storage || !host) throw new Error('createThemeController 需要 storage 与 host。');
  const media =
    typeof win.matchMedia === 'function'
      ? win.matchMedia('(prefers-color-scheme: dark)')
      : null;
  let preference = loadUiPrefs(storage).theme;
  let resolved = 'light';

  function getResolved() {
    return resolveTheme(preference, Boolean(media?.matches));
  }

  function apply() {
    resolved = getResolved();
    host.setAttribute('data-bb-theme', resolved);
    if (doc.documentElement?.setAttribute) {
      doc.documentElement.setAttribute('data-bb-theme', resolved);
    }
    onChange?.(resolved, preference);
    return resolved;
  }

  function onMediaChange() {
    if (preference === 'system') apply();
  }

  if (media) {
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onMediaChange);
    } else if (typeof media.addListener === 'function') {
      media.addListener(onMediaChange);
    }
  }
  apply();

  return {
    get preference() {
      return preference;
    },
    get resolved() {
      return getResolved();
    },
    setTheme(nextTheme) {
      if (!THEME_VALUES.includes(nextTheme)) return;
      preference = nextTheme;
      updateUiPrefs(storage, { theme: nextTheme });
      apply();
    },
    refresh() {
      const stored = loadUiPrefs(storage).theme;
      if (stored !== preference) {
        preference = stored;
        apply();
      }
    },
    destroy() {
      if (!media) return;
      if (typeof media.removeEventListener === 'function') {
        media.removeEventListener('change', onMediaChange);
      } else if (typeof media.removeListener === 'function') {
        media.removeListener(onMediaChange);
      }
    },
  };
}

