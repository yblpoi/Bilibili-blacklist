import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultBaseUrlFor,
  endpointPreview,
  validateBaseUrl,
} from '../src/core/settings.js';
import {
  createEmptyConfig,
  createSourceId,
  getActiveSource,
  loadLlmConfig,
  publicState,
  sanitizeStoredConfig,
  saveLlmConfig,
  validateEffort,
  validateSourceDraft,
} from '../src/core/llm-config.js';
import {
  STORAGE_KEYS,
} from '../src/core/constants.js';
import { createMemoryStorage } from '../src/core/storage.js';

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

test('endpoint preview and protocol defaults stay aligned', () => {
  assert.equal(
    endpointPreview('openai-chat', 'https://api.openai.com/v1'),
    'https://api.openai.com/v1/chat/completions',
  );
  assert.equal(
    endpointPreview('openai-responses', 'https://gateway.example/v1'),
    'https://gateway.example/v1/responses',
  );
  assert.equal(
    endpointPreview('anthropic-messages', 'https://api.anthropic.com'),
    'https://api.anthropic.com/v1/messages',
  );
  assert.equal(defaultBaseUrlFor('openai-chat'), 'https://api.openai.com/v1');
  assert.equal(defaultBaseUrlFor('anthropic-messages'), 'https://api.anthropic.com');
  assert.equal(endpointPreview('unknown', 'https://x'), '');
});

test('source draft validates protocol, Base URL and model and derives a name', () => {
  const valid = validateSourceDraft({
    name: ' 工作用 OpenAI ',
    protocol: 'openai-chat',
    baseUrl: 'https://gateway.example/v1',
    model: 'model-a',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.value.name, '工作用 OpenAI');
  assert.equal(valid.value.endpoint, 'https://gateway.example/v1/chat/completions');
  const unnamed = validateSourceDraft({
    protocol: 'anthropic-messages',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-test',
  });
  assert.equal(unnamed.ok, true);
  assert.equal(unnamed.value.name, 'claude-test');
  const invalid = validateSourceDraft({
    protocol: 'unknown',
    baseUrl: 'http://public.example/v1',
    model: ' ',
  });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.some((item) => item.includes('协议')));
  assert.ok(invalid.errors.some((item) => item.includes('HTTPS')));
  assert.ok(invalid.errors.some((item) => item.includes('模型')));
  assert.equal(validateEffort('off'), 'off');
  assert.equal(validateEffort('medium'), 'medium');
  assert.equal(validateEffort('extreme'), '');
});

test('new config starts empty with effort off and a usable source id generator', () => {
  const config = createEmptyConfig(1000);
  assert.deepEqual(config.sources, []);
  assert.equal(config.activeId, null);
  assert.equal(config.effort, 'off');
  assert.equal(config.updatedAt, new Date(1000).toISOString());
  assert.match(createSourceId(1000), /^src-[a-z0-9]+-[0-9a-f]{12}$/);
  assert.equal(getActiveSource(config), null);
});

test('legacy v1 single-source settings and vault migrate into one v2 source entry', () => {
  const storage = createMemoryStorage({
    [STORAGE_KEYS.SETTINGS]: {
      version: 1,
      protocol: 'openai-responses',
      baseUrl: 'https://legacy.example/v1',
      model: 'legacy-model',
      effort: 'high',
    },
    [STORAGE_KEYS.VAULT]: {
      version: 1, alg: 'AES-GCM', iv: 'aXY=', ciphertext: 'Y2lwaGVydGV4dA==', updatedAt: '2026-01-01T00:00:00.000Z',
    },
  });
  const config = loadLlmConfig(storage);
  assert.equal(config.version, 2);
  assert.equal(config.effort, 'high');
  assert.equal(config.sources.length, 1);
  const source = config.sources[0];
  assert.equal(source.protocol, 'openai-responses');
  assert.equal(source.baseUrl, 'https://legacy.example/v1');
  assert.equal(source.model, 'legacy-model');
  assert.equal(source.key.ciphertext, 'Y2lwaGVydGV4dA==');
  assert.equal(config.activeId, source.id);
  const persisted = storage.get(STORAGE_KEYS.LLM_CONFIG);
  assert.equal(persisted.version, 2);
  const state = publicState(config);
  assert.equal(state.sources[0].hasKey, true);
  assert.ok(!JSON.stringify(state).includes('Y2lwaGVydGV4dA=='));
  assert.ok(!('key' in state.sources[0]));
  // A second load uses the migrated v2 config, not the legacy record again.
  assert.deepEqual(loadLlmConfig(storage).sources, config.sources);
});

test('saved config round-trips, sanitizes invalid entries and falls back active source', () => {
  const storage = createMemoryStorage();
  const config = createEmptyConfig(1000);
  config.sources = [
    {
      id: 'a', name: 'A', protocol: 'openai-chat', baseUrl: 'https://a.example/v1',
      model: 'model-a', key: { version: 1, alg: 'AES-GCM', iv: 'iv', ciphertext: 'ct' },
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'b', name: 'B', protocol: 'anthropic-messages', baseUrl: 'https://b.example',
      model: 'model-b', key: null,
      createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  config.activeId = 'missing';
  config.effort = 'bad';
  saveLlmConfig(storage, config, () => 2000);
  const loaded = loadLlmConfig(storage);
  assert.equal(loaded.activeId, 'a');
  assert.equal(loaded.effort, 'off');
  assert.equal(loaded.sources.length, 2);
  assert.equal(loaded.sources[0].key.ciphertext, 'ct');
  assert.equal(loaded.sources[1].key, null);

  const sanitized = sanitizeStoredConfig({
    version: 2,
    activeId: 'missing',
    effort: 'high',
    sources: [
      { id: 'ok', protocol: 'openai-chat', baseUrl: 'https://ok.example/v1', model: 'm' },
      { id: 'bad', protocol: 'openai-chat', baseUrl: 'http://insecure.example/v1', model: 'm' },
      { id: 'ok', protocol: 'openai-chat', baseUrl: 'https://duplicate.example/v1', model: 'm' },
      null,
    ],
  });
  assert.deepEqual(sanitized.sources.map((source) => source.id), ['ok']);
  assert.equal(sanitized.activeId, 'ok');
  assert.equal(sanitized.effort, 'high');
});

