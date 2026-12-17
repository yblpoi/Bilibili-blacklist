import {
  VAULT_DB_NAME,
  VAULT_DB_STORE,
  VAULT_DEVICE_KEY_ID,
} from './constants.js';

/**
 * IndexedDB-backed store for a non-extractable CryptoKey.
 * A CryptoKey is structured-cloneable and IndexedDB preserves its
 * non-extractable flag, so page scripts cannot export the raw key material.
 */
export function createIdbKeyStore(options = {}) {
  const dbName = options.dbName ?? VAULT_DB_NAME;
  const storeName = options.storeName ?? VAULT_DB_STORE;
  const keyId = options.keyId ?? VAULT_DEVICE_KEY_ID;
  const idb = options.indexedDBImpl ?? globalThis.indexedDB;
  if (!idb) {
    return {
      available: false,
      async getKey() {
        throw new Error('当前浏览器不支持 IndexedDB。');
      },
      async setKey() {
        throw new Error('当前浏览器不支持 IndexedDB。');
      },
      async deleteKey() {},
    };
  }

  let dbPromise = null;
  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = idb.open(dbName, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName);
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('打开本地密钥库失败。'));
        request.onblocked = () => reject(new Error('本地密钥库被其他页面占用。'));
      }).catch((error) => {
        dbPromise = null;
        throw error;
      });
    }
    return dbPromise;
  }

  async function run(mode, operation) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      let request;
      let tx;
      try {
        tx = db.transaction(storeName, mode);
        request = operation(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(request?.result);
        tx.onerror = () => reject(tx.error || new Error('访问本地密钥库失败。'));
        tx.onabort = () => reject(tx.error || new Error('访问本地密钥库被中止。'));
      } catch (error) {
        reject(error);
      }
    });
  }

  return {
    available: true,
    async getKey() {
      const value = await run('readonly', (store) => store.get(keyId));
      if (!value) return null;
      if (value.type !== 'secret' || value.extractable !== false) {
        throw new Error('本地设备密钥状态异常，请清除密钥后重新保存。');
      }
      return value;
    },
    async setKey(key) {
      if (!key || key.type !== 'secret' || key.extractable !== false) {
        throw new Error('只能保存不可导出的 AES-GCM 设备密钥。');
      }
      await run('readwrite', (store) => store.put(key, keyId));
    },
    async deleteKey() {
      await run('readwrite', (store) => store.delete(keyId));
    },
  };
}

