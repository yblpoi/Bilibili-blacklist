import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { createMemoryStorage } from '../src/core/storage.js';
import {
  createMemoryKeyStore,
  createVault,
  VaultError,
} from '../src/core/vault.js';
import {
  base64ToBytes,
  bytesToBase64,
  generateDeviceKey,
} from '../src/core/crypto.js';
import { STORAGE_KEYS } from '../src/core/constants.js';

function makeVault(options = {}) {
  const storage = options.storage ?? createMemoryStorage();
  const keyStore = options.keyStore ?? createMemoryKeyStore();
  const vault = createVault({
    storage,
    keyStore,
    cryptoImpl: webcrypto,
    now: () => '2026-12-17T00:00:00.000Z',
  });
  return { storage, keyStore, vault };
}

test('base64 helpers round-trip binary values', () => {
  const bytes = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42]);
  assert.deepEqual(base64ToBytes(bytesToBase64(bytes)), bytes);
  assert.deepEqual(base64ToBytes(bytesToBase64(new Uint8Array(40_000))), new Uint8Array(40_000));
});

test('device key is AES-GCM-256 and non-extractable', async () => {
  const key = await generateDeviceKey(webcrypto);
  assert.equal(key.type, 'secret');
  assert.equal(key.extractable, false);
  assert.equal(key.algorithm.name, 'AES-GCM');
  assert.equal(key.algorithm.length, 256);
  await assert.rejects(() => webcrypto.subtle.exportKey('raw', key));
});

test('saving an API key stores only ciphertext in GM storage', async () => {
  const { storage, keyStore, vault } = makeVault();
  const apiKey = 'sk-test-super-secret-value-123456';

  assert.deepEqual(await vault.getStatus(), { status: 'empty', hasKey: false });
  assert.deepEqual(await vault.saveApiKey(`  ${apiKey}\n`), { hasKey: true });
  assert.deepEqual(await vault.getStatus(), { status: 'ready', hasKey: true });
  assert.equal(await vault.hasKey(), true);
  assert.equal(await vault.readApiKey(), apiKey);

  const savedRecord = storage.get(STORAGE_KEYS.VAULT);
  assert.equal(savedRecord.version, 1);
  assert.equal(savedRecord.alg, 'AES-GCM');
  assert.equal(savedRecord.updatedAt, '2026-12-17T00:00:00.000Z');
  assert.ok(base64ToBytes(savedRecord.iv).length === 12);
  assert.ok(base64ToBytes(savedRecord.ciphertext).length > apiKey.length);
  assert.ok(!JSON.stringify(savedRecord).includes(apiKey));
  assert.ok(!JSON.stringify(storage.dump()).includes(apiKey));

  const key = await keyStore.getKey();
  assert.equal(key.extractable, false);
  await assert.rejects(() => webcrypto.subtle.exportKey('raw', key));
});

test('withApiKey decrypts only for the callback and replaces ciphertext on save', async () => {
  const { storage, vault } = makeVault();
  await vault.saveApiKey('sk-first-secret');
  const first = storage.get(STORAGE_KEYS.VAULT);
  let seen = '';
  const result = await vault.withApiKey(async (key) => {
    seen = key;
    return key.length;
  });
  assert.equal(result, 'sk-first-secret'.length);
  assert.equal(seen, 'sk-first-secret');

  await vault.saveApiKey('sk-second-secret');
  const second = storage.get(STORAGE_KEYS.VAULT);
  assert.notEqual(second.iv, first.iv);
  assert.notEqual(second.ciphertext, first.ciphertext);
  assert.equal(await vault.readApiKey(), 'sk-second-secret');
  assert.ok(!JSON.stringify(storage.dump()).includes('sk-second-secret'));
});

test('missing device key is reported and a new save repairs the vault', async () => {
  const storage = createMemoryStorage();
  const broken = makeVault({ storage, keyStore: createMemoryKeyStore() }).vault;
  await broken.saveApiKey('sk-before-storage-was-cleared');
  await broken.deleteApiKey();

  // Recreate the ciphertext while deliberately lacking the device key.
  const anotherKeyStore = createMemoryKeyStore();
  const first = makeVault({ storage, keyStore: anotherKeyStore });
  await first.vault.saveApiKey('sk-encrypted-with-key-a');
  const locked = makeVault({ storage, keyStore: createMemoryKeyStore() });
  assert.deepEqual(await locked.vault.getStatus(), {
    status: 'missing-device-key',
    hasKey: false,
  });
  await assert.rejects(
    () => locked.vault.readApiKey(),
    (error) => error instanceof VaultError && error.code === 'DEVICE_KEY_MISSING',
  );
  await locked.vault.saveApiKey('sk-reencrypted-with-key-b');
  assert.equal(await locked.vault.readApiKey(), 'sk-reencrypted-with-key-b');
});

test('tampered ciphertext fails closed with a clear VaultError', async () => {
  const { storage, vault } = makeVault();
  await vault.saveApiKey('sk-very-secret');
  const record = storage.get(STORAGE_KEYS.VAULT);
  const bytes = base64ToBytes(record.ciphertext);
  bytes[bytes.length - 1] ^= 0xff;
  storage.set(STORAGE_KEYS.VAULT, { ...record, ciphertext: bytesToBase64(bytes) });

  await assert.rejects(
    () => vault.readApiKey(),
    (error) => error instanceof VaultError && error.code === 'DECRYPT_FAILED',
  );
  await assert.rejects(
    () =>
      vault.withApiKey(async () => {
        throw new Error('should not run');
      }),
    (error) => error.code === 'DECRYPT_FAILED',
  );
});

test('empty or invalid API keys are rejected without writing storage', async () => {
  const { storage, vault } = makeVault();
  for (const value of ['', '   ', 'abc\ndef', 'x'.repeat(9000)]) {
    await assert.rejects(
      () => vault.saveApiKey(value),
      (error) => error instanceof VaultError && error.code === 'INVALID_API_KEY',
    );
  }
  assert.equal(storage.get(STORAGE_KEYS.VAULT, null), null);
});

test('deleteApiKey removes ciphertext and device key', async () => {
  const { storage, keyStore, vault } = makeVault();
  await vault.saveApiKey('sk-to-delete');
  await vault.deleteApiKey();
  assert.deepEqual(await vault.getStatus(), { status: 'empty', hasKey: false });
  assert.equal(storage.get(STORAGE_KEYS.VAULT, null), null);
  assert.equal(await keyStore.getKey(), null);
});

test('standalone encrypted records share the device key and decrypt per callback', async () => {
  const { keyStore, vault } = makeVault();
  const first = await vault.encryptToRecord('sk-source-one-secret');
  const second = await vault.encryptToRecord('sk-source-two-secret');
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.ciphertext, second.ciphertext);
  assert.ok(!JSON.stringify([first, second]).includes('sk-source-'));
  assert.equal(await vault.useRecordSecret(first, async (value) => value), 'sk-source-one-secret');
  assert.equal(await vault.useRecordSecret(second, async (value) => value), 'sk-source-two-secret');
  const recordBefore = JSON.stringify(second);
  await assert.rejects(
    () => vault.useRecordSecret(second, async () => {
      throw new Error('callback failed');
    }),
    /callback failed/,
  );
  assert.equal(JSON.stringify(second), recordBefore, 'callback use must not mutate ciphertext');
  assert.ok(await keyStore.getKey(), 'multiple records share the same non-extractable device key');
  await assert.rejects(() => vault.useRecordSecret({ ciphertext: 'bad' }, async (value) => value), (error) => error.code === 'CORRUPT_VAULT');
});
