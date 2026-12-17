const VAULT_AAD = new TextEncoder().encode('bb-blacklist:vault:v1');

function requireSubtle(cryptoImpl) {
  const subtle = cryptoImpl?.subtle;
  if (!subtle) {
    throw new Error('当前页面不支持 WebCrypto，无法加密保存 API Key。');
  }
  return subtle;
}

export function bytesToBase64(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (typeof globalThis.Buffer !== 'undefined') {
    return globalThis.Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error('无效的 Base64 数据。');
  }
  if (typeof globalThis.Buffer !== 'undefined') {
    return new Uint8Array(globalThis.Buffer.from(value, 'base64'));
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function generateDeviceKey(cryptoImpl = globalThis.crypto) {
  const subtle = requireSubtle(cryptoImpl);
  return subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptSecret(secret, key, options = {}) {
  const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
  const subtle = requireSubtle(cryptoImpl);
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new Error('待加密内容为空。');
  }
  const iv = cryptoImpl.getRandomValues(new Uint8Array(12));
  const ciphertext = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: VAULT_AAD, tagLength: 128 },
    key,
    new TextEncoder().encode(secret),
  );
  return {
    version: 1,
    alg: 'AES-GCM',
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
  };
}

export async function decryptSecret(record, key, options = {}) {
  const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
  const subtle = requireSubtle(cryptoImpl);
  if (
    !record ||
    record.version !== 1 ||
    record.alg !== 'AES-GCM' ||
    typeof record.iv !== 'string' ||
    typeof record.ciphertext !== 'string'
  ) {
    throw new Error('密钥记录的格式无效。');
  }
  const iv = base64ToBytes(record.iv);
  const ciphertext = base64ToBytes(record.ciphertext);
  if (iv.length !== 12 || ciphertext.length === 0) {
    throw new Error('密钥记录的长度无效。');
  }
  const plaintext = await subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: VAULT_AAD, tagLength: 128 },
    key,
    ciphertext,
  );
  return new TextDecoder().decode(plaintext);
}

