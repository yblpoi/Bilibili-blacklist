import test from 'node:test';
import assert from 'node:assert/strict';
import {
  endpointPreview,
  loadSettings,
  protocolDefaultSettings,
  saveSettings,
  validateBaseUrl,
  validateSettings,
} from '../src/core/settings.js';
import { createMemoryStorage } from '../src/core/storage.js';
import { STORAGE_KEYS, defaultSettings } from '../src/core/constants.js';

test('Base URL validation accepts HTTPS and local loopback HTTP only', () => {
  for (const ok of [
    'https://api.openai.com/v1',
    'https://api.anthropic.com',
    'http://localhost:8080/v1',
    'http://127.0.0.1:11434/v1',
    'http://[::1]:11434/v1',
  ]) {
    assert.equal(validateBaseUrl(ok).ok, true, ok);
  }
  for (const bad of [
    '',
    'not a url',
    'http://example.com/v1',
    'ftp://example.com/v1',
    'https://user:pass@example.com/v1',
    'https://example.com/v1#fragment',
    'javascript:alert(1)',
  ]) {
    assert.equal(validateBaseUrl(bad).ok, false, bad);
  }
});

test('valid settings produce endpoint preview', () => {
  const result = validateSettings({
    protocol: 'openai-responses',
    baseUrl: 'https://gateway.example/v1',
    model: 'gpt-test',
    effort: 'high',
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.endpoint, 'https://gateway.example/v1/responses');
  assert.equal('endpoint' in result.value, true);
  assert.equal(
    endpointPreview('anthropic-messages', 'https://api.anthropic.com'),
    'https://api.anthropic.com/v1/messages',
  );
});

test('invalid settings report actionable errors', () => {
  const result = validateSettings({
    protocol: 'unknown',
    baseUrl: 'http://public.example/v1',
    model: '  ',
    effort: 'extreme',
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((item) => item.includes('协议')));
  assert.ok(result.errors.some((item) => item.includes('HTTPS')));
  assert.ok(result.errors.some((item) => item.includes('模型')));
  assert.ok(result.errors.some((item) => item.includes('思考强度')));
  assert.equal(result.value, null);
});

test('save/load round-trip strips the derived endpoint from storage', () => {
  const storage = createMemoryStorage();
  const initial = loadSettings(storage);
  assert.equal(initial.valid, false);
  assert.deepEqual(initial.settings, defaultSettings());

  const saved = saveSettings(storage, {
    version: 1,
    protocol: 'anthropic-messages',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-test',
    effort: 'medium',
  });
  assert.equal(saved.ok, true);
  const persisted = storage.get(STORAGE_KEYS.SETTINGS);
  assert.ok(!('endpoint' in persisted));
  assert.equal(persisted.protocol, 'anthropic-messages');

  const loaded = loadSettings(storage);
  assert.equal(loaded.valid, true);
  assert.equal(loaded.settings.model, 'claude-test');
  assert.equal(loaded.settings.effort, 'medium');
});

test('protocol defaults select each provider base URL', () => {
  assert.equal(protocolDefaultSettings('openai-chat').baseUrl, 'https://api.openai.com/v1');
  assert.equal(protocolDefaultSettings('openai-responses').baseUrl, 'https://api.openai.com/v1');
  assert.equal(protocolDefaultSettings('anthropic-messages').baseUrl, 'https://api.anthropic.com');
});

