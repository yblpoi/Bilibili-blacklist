/**
 * Thin adapter around ScriptCat / Tampermonkey-style synchronous GM storage.
 * Tests use createMemoryStorage; browser code uses createGMStorage.
 */
export function createGMStorage() {
  return {
    get(key, fallback) {
      try {
        if (typeof GM_getValue === 'function') {
          const value = GM_getValue(key, fallback);
          return value === undefined ? fallback : value;
        }
        if (globalThis.GM && typeof globalThis.GM.getValue === 'function') {
          // The synchronous API is present in ScriptCat and Tampermonkey.
          // A Promise cannot be consumed by callers synchronously; the caller
          // will fall back to defaults only in managers without GM_getValue.
          return fallback;
        }
      } catch (error) {
        console.warn('[Bilibili 黑名单] 读取本地存储失败：', error?.name || 'Error');
      }
      return fallback;
    },
    set(key, value) {
      try {
        if (typeof GM_setValue === 'function') {
          GM_setValue(key, value);
          return true;
        }
        if (globalThis.GM && typeof globalThis.GM.setValue === 'function') {
          void globalThis.GM.setValue(key, value);
          return true;
        }
      } catch (error) {
        console.warn('[Bilibili 黑名单] 写入本地存储失败：', error?.name || 'Error');
      }
      return false;
    },
    remove(key) {
      try {
        if (typeof GM_deleteValue === 'function') {
          GM_deleteValue(key);
          return true;
        }
        if (globalThis.GM && typeof globalThis.GM.deleteValue === 'function') {
          void globalThis.GM.deleteValue(key);
          return true;
        }
      } catch (error) {
        console.warn('[Bilibili 黑名单] 删除本地存储失败：', error?.name || 'Error');
      }
      return false;
    },
  };
}

export function createMemoryStorage(initial = {}) {
  const map = new Map(
    Object.entries(initial).map(([key, value]) => [key, structuredClone(value)]),
  );
  return {
    get(key, fallback) {
      return map.has(key) ? structuredClone(map.get(key)) : fallback;
    },
    set(key, value) {
      map.set(key, structuredClone(value));
      return true;
    },
    remove(key) {
      map.delete(key);
      return true;
    },
    dump() {
      return Object.fromEntries(
        [...map.entries()].map(([key, value]) => [key, structuredClone(value)]),
      );
    },
  };
}

