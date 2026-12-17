import { STORAGE_KEYS } from './constants.js';
import {
  decryptSecret,
  encryptSecret,
  generateDeviceKey,
} from './crypto.js';

export class VaultError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'VaultError';
    this.code = code;
  }
}

const MAX_API_KEY_LENGTH = 8192;

export function isVaultRecord(record) {
  return Boolean(
    record &&
      typeof record === 'object' &&
      record.version === 1 &&
      record.alg === 'AES-GCM' &&
      typeof record.iv === 'string' &&
      typeof record.ciphertext === 'string',
  );
}

function normalizeApiKey(apiKey) {
  if (typeof apiKey !== 'string') {
    throw new VaultError('INVALID_API_KEY', 'API Key 必须是文本。');
  }
  const normalized = apiKey.trim();
  if (normalized.length === 0) {
    throw new VaultError('INVALID_API_KEY', '请输入 API Key。');
  }
  if (normalized.length > MAX_API_KEY_LENGTH) {
    throw new VaultError('INVALID_API_KEY', 'API Key 过长。');
  }
  if (/[\r\n\u0000]/.test(normalized)) {
    throw new VaultError('INVALID_API_KEY', 'API Key 不能包含换行或控制字符。');
  }
  return normalized;
}

/**
 * Auto-unlock encrypted vault. It stores only ciphertext in GM storage and a
 * non-extractable AES-GCM CryptoKey in the origin-scoped keyStore (IndexedDB).
 *
 * Multi-source LLM profiles store their encrypted key record inside the
 * profile entry via encryptToRecord/useRecordSecret. The single-key methods
 * (saveApiKey/withApiKey) remain for backward compatibility and migration.
 */
export function createVault(options = {}) {
  const storage = options.storage;
  const keyStore = options.keyStore;
  const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
  const storageKey = options.storageKey ?? STORAGE_KEYS.VAULT;
  const now = options.now ?? (() => new Date().toISOString());
  if (!storage || !keyStore) {
    throw new Error('createVault 需要 storage 与 keyStore。');
  }

  async function getDeviceKey(create = false) {
    let deviceKey = null;
    try {
      deviceKey = await keyStore.getKey();
    } catch {
      deviceKey = null;
    }
    if (!deviceKey && create) {
      deviceKey = await generateDeviceKey(cryptoImpl);
      await keyStore.setKey(deviceKey);
    }
    return deviceKey;
  }

  async function getStatus() {
    const record = storage.get(storageKey, null);
    if (!record) return { status: 'empty', hasKey: false };
    if (!isVaultRecord(record)) return { status: 'corrupt', hasKey: false };
    try {
      const key = await keyStore.getKey();
      if (!key) return { status: 'missing-device-key', hasKey: false };
      return { status: 'ready', hasKey: true };
    } catch (error) {
      if (error instanceof VaultError) throw error;
      return { status: 'missing-device-key', hasKey: false };
    }
  }

  /**
   * Encrypt a secret into a standalone ciphertext record. The caller stores
   * the returned JSON-safe record (for example, inside an LLM source entry).
   */
  async function encryptToRecord(secret) {
    const normalized = normalizeApiKey(secret);
    let deviceKey;
    try {
      deviceKey = await getDeviceKey(true);
    } catch {
      throw new VaultError(
        'DEVICE_KEY_FAILED',
        '无法创建或读取本机设备密钥，API Key 未保存。',
      );
    }
    let record;
    try {
      record = await encryptSecret(normalized, deviceKey, { cryptoImpl });
    } catch {
      throw new VaultError('ENCRYPT_FAILED', 'API Key 加密失败，未保存。');
    }
    record.updatedAt = now();
    return record;
  }

  /**
   * Decrypt a ciphertext record only for the duration of callback. The key is
   * never returned from this method and is dropped in finally.
   */
  async function useRecordSecret(record, callback) {
    if (typeof callback !== 'function') {
      throw new TypeError('useRecordSecret 需要回调函数。');
    }
    if (!isVaultRecord(record)) {
      throw new VaultError('CORRUPT_VAULT', '已保存的 API Key 记录格式无效，请重新保存。');
    }
    let deviceKey;
    try {
      deviceKey = await getDeviceKey(false);
    } catch {
      deviceKey = null;
    }
    if (!deviceKey) {
      throw new VaultError(
        'DEVICE_KEY_MISSING',
        '本机设备密钥不存在或已失效（可能清除了站点数据），请重新保存 API Key。',
      );
    }
    let plaintext;
    try {
      plaintext = await decryptSecret(record, deviceKey, { cryptoImpl });
    } catch {
      throw new VaultError(
        'DECRYPT_FAILED',
        '无法解密已保存的 API Key（密文损坏或设备密钥不匹配），请重新保存。',
      );
    }
    try {
      return await callback(plaintext);
    } finally {
      // JavaScript strings are immutable, so this only drops our reference.
      plaintext = null;
    }
  }

  async function saveApiKey(apiKey) {
    const record = await encryptToRecord(apiKey);
    const stored = storage.set(storageKey, record);
    if (stored === false) {
      throw new VaultError('STORAGE_FAILED', 'API Key 密文写入本地存储失败。');
    }
    return { hasKey: true };
  }

  async function readApiKey() {
    const record = storage.get(storageKey, null);
    if (!record) {
      throw new VaultError('NO_API_KEY', '尚未保存 API Key，请先在“模型设置”中配置。');
    }
    return useRecordSecret(record, async (plaintext) => plaintext);
  }

  async function deleteApiKey() {
    storage.remove(storageKey);
    try {
      await keyStore.deleteKey();
    } catch {
      // Removing the ciphertext already makes the key unusable. Report success
      // so a broken IndexedDB transaction cannot trap the user.
    }
    return { hasKey: false };
  }

  async function withApiKey(callback) {
    if (typeof callback !== 'function') {
      throw new TypeError('withApiKey 需要回调函数。');
    }
    const record = storage.get(storageKey, null);
    if (!record) {
      throw new VaultError('NO_API_KEY', '尚未保存 API Key，请先在“模型设置”中配置。');
    }
    return useRecordSecret(record, callback);
  }

  const hasKey = async () => (await getStatus()).hasKey;

  return {
    getStatus,
    hasKey,
    saveApiKey,
    readApiKey,
    deleteApiKey,
    withApiKey,
    encryptToRecord,
    useRecordSecret,
  };
}

export function createMemoryKeyStore(initialKey = null) {
  let key = initialKey;
  return {
    async getKey() {
      return key;
    },
    async setKey(nextKey) {
      key = nextKey;
    },
    async deleteKey() {
      key = null;
    },
  };
}
