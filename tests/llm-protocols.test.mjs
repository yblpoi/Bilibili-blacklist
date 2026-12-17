import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEndpoint,
  buildLLMRequest,
  buildModelTestRequest,
  MODEL_TEST_LIMITS,
  extractErrorMessage,
  extractLLMText,
  extractProviderError,
  LLMProtocolError,
  redactSecret,
  sanitizeLLMErrorText,
} from '../src/core/llm-protocols.js';

test('endpoint normalization covers default, /v1 and full endpoints', () => {
  assert.equal(
    buildEndpoint('openai-chat', 'https://api.openai.com/v1'),
    'https://api.openai.com/v1/chat/completions',
  );
  assert.equal(
    buildEndpoint('openai-chat', 'https://api.openai.com'),
    'https://api.openai.com/v1/chat/completions',
  );
  assert.equal(
    buildEndpoint('openai-chat', 'https://gateway.example/openai/v1/'),
    'https://gateway.example/openai/v1/chat/completions',
  );
  assert.equal(
    buildEndpoint('openai-chat', 'https://gateway.example/custom/chat/completions'),
    'https://gateway.example/custom/chat/completions',
  );
  assert.equal(
    buildEndpoint('openai-responses', 'https://api.openai.com/v1'),
    'https://api.openai.com/v1/responses',
  );
  assert.equal(
    buildEndpoint('openai-responses', 'https://api.openai.com/v1/responses?x=1'),
    'https://api.openai.com/v1/responses?x=1',
  );
  assert.equal(
    buildEndpoint('anthropic-messages', 'https://api.anthropic.com'),
    'https://api.anthropic.com/v1/messages',
  );
  assert.equal(
    buildEndpoint('anthropic-messages', 'https://api.anthropic.com/v1'),
    'https://api.anthropic.com/v1/messages',
  );
  assert.equal(
    buildEndpoint('anthropic-messages', 'https://proxy.example/anthropic/v1/messages'),
    'https://proxy.example/anthropic/v1/messages',
  );
  assert.throws(() => buildEndpoint('unknown', 'https://x'), LLMProtocolError);
});

const baseInput = {
  baseUrl: 'https://example.test/v1',
  model: 'model-x',
  systemPrompt: 'SYSTEM',
  userContent: '{"samples":[]}',
  apiKey: 'sk-secret-key-123456',
};

test('OpenAI Chat request sets reasoning_effort, including explicit off', () => {
  const high = buildLLMRequest({ ...baseInput, protocol: 'openai-chat', effort: 'high' });
  assert.equal(high.url, 'https://example.test/v1/chat/completions');
  assert.equal(high.method, 'POST');
  assert.equal(high.headers.Authorization, 'Bearer sk-secret-key-123456');
  assert.equal(high.payload.model, 'model-x');
  assert.deepEqual(high.payload.messages, [
    { role: 'system', content: 'SYSTEM' },
    { role: 'user', content: '{"samples":[]}' },
  ]);
  assert.equal(high.payload.reasoning_effort, 'high');
  assert.equal(high.payload.stream, false);
  assert.ok(!('temperature' in high.payload));
  assert.ok(!JSON.stringify(high.payload).includes('sk-secret-key'));

  const off = buildLLMRequest({ ...baseInput, protocol: 'openai-chat', effort: 'off' });
  assert.equal(off.payload.reasoning_effort, 'none');
  assert.equal(JSON.parse(off.body).reasoning_effort, 'none');
});

test('OpenAI Responses request uses instructions/input and nested reasoning.effort', () => {
  const req = buildLLMRequest({ ...baseInput, protocol: 'openai-responses', effort: 'medium' });
  assert.equal(req.url, 'https://example.test/v1/responses');
  assert.equal(req.headers.Authorization, 'Bearer sk-secret-key-123456');
  assert.equal(req.payload.instructions, 'SYSTEM');
  assert.equal(req.payload.input, '{"samples":[]}');
  assert.deepEqual(req.payload.reasoning, { effort: 'medium' });
  assert.equal(req.payload.stream, false);
  assert.ok(!('reasoning_effort' in req.payload));
  assert.ok(!JSON.stringify(req.payload).includes('sk-secret-key'));

  const off = buildLLMRequest({ ...baseInput, protocol: 'openai-responses', effort: 'off' });
  assert.deepEqual(off.payload.reasoning, { effort: 'none' });
});

test('Anthropic request uses x-api-key and output_config.effort', () => {
  const req = buildLLMRequest({ ...baseInput, protocol: 'anthropic-messages', effort: 'low' });
  assert.equal(req.url, 'https://example.test/v1/messages');
  assert.equal(req.headers['x-api-key'], 'sk-secret-key-123456');
  assert.equal(req.headers['anthropic-version'], '2023-06-01');
  assert.equal(req.headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.ok(!('Authorization' in req.headers));
  assert.equal(req.payload.system, 'SYSTEM');
  assert.deepEqual(req.payload.messages, [{ role: 'user', content: '{"samples":[]}' }]);
  assert.deepEqual(req.payload.output_config, { effort: 'low' });
  assert.equal(req.payload.max_tokens, 8192);
  assert.ok(!JSON.stringify(req.payload).includes('sk-secret-key'));

  const off = buildLLMRequest({ ...baseInput, protocol: 'anthropic-messages', effort: 'off' });
  assert.ok(!('output_config' in off.payload));
  assert.deepEqual(off.payload.thinking, { type: 'disabled' });
});

test('model test requests always use thinking off and minimum output-token limits', () => {
  const chat = buildModelTestRequest({ ...baseInput, protocol: 'openai-chat' });
  assert.equal(chat.url, 'https://example.test/v1/chat/completions');
  assert.equal(chat.payload.reasoning_effort, 'none');
  assert.equal(chat.payload.max_tokens, 1);
  assert.ok(!('max_output_tokens' in chat.payload));
  assert.equal(JSON.parse(chat.body).max_tokens, 1);
  assert.equal(chat.payload.messages.length, 2);

  const responses = buildModelTestRequest({ ...baseInput, protocol: 'openai-responses' });
  assert.equal(responses.url, 'https://example.test/v1/responses');
  assert.deepEqual(responses.payload.reasoning, { effort: 'none' });
  assert.equal(responses.payload.max_output_tokens, 16);
  assert.ok(!('max_tokens' in responses.payload));
  assert.equal(JSON.parse(responses.body).max_output_tokens, 16);

  const anthropic = buildModelTestRequest({ ...baseInput, protocol: 'anthropic-messages' });
  assert.equal(anthropic.url, 'https://example.test/v1/messages');
  assert.deepEqual(anthropic.payload.thinking, { type: 'disabled' });
  assert.ok(!('output_config' in anthropic.payload));
  assert.equal(anthropic.payload.max_tokens, 1);
  assert.equal(MODEL_TEST_LIMITS['openai-chat'], 1);
  assert.equal(MODEL_TEST_LIMITS['openai-responses'], 16);
  assert.equal(MODEL_TEST_LIMITS['anthropic-messages'], 1);
});

test('request builders reject missing fields and invalid effort', () => {
  assert.throws(
    () =>
      buildLLMRequest({
        ...baseInput,
        protocol: 'openai-chat',
        effort: 'off',
        model: ' ',
      }),
    (error) => error instanceof LLMProtocolError && error.code === 'MODEL_REQUIRED',
  );
  assert.throws(
    () => buildLLMRequest({ ...baseInput, protocol: 'openai-chat', effort: 'extreme' }),
    (error) => error.code === 'INVALID_EFFORT',
  );
  assert.throws(
    () => buildLLMRequest({ ...baseInput, protocol: 'openai-chat', effort: 'off', apiKey: '' }),
    (error) => error.code === 'API_KEY_REQUIRED',
  );
});

test('Chat Completions text extraction accepts strings and content part arrays', () => {
  assert.equal(
    extractLLMText('openai-chat', { choices: [{ message: { content: ' {"ok":true} ' } }] }),
    '{"ok":true}',
  );
  assert.equal(
    extractLLMText('openai-chat', {
      choices: [
        {
          message: {
            content: [
              { type: 'text', text: '{"ok":' },
              { type: 'text', text: 'true}' },
            ],
          },
        },
      ],
    }),
    '{"ok":true}',
  );
});

test('Responses text extraction ignores reasoning items and supports output_text aggregate', () => {
  const response = {
    output: [
      { type: 'reasoning', id: 'r1', summary: [{ type: 'summary_text', text: 'hidden' }] },
      {
        type: 'message',
        role: 'assistant',
        content: [
          { type: 'output_text', text: '{"features":' },
          { type: 'output_text', text: '[]}' },
        ],
      },
    ],
  };
  assert.equal(extractLLMText('openai-responses', response), '{"features":[]}');
  assert.equal(
    extractLLMText('openai-responses', { output_text: '{"x":1}', output: [] }),
    '{"x":1}',
  );
});

test('Anthropic text extraction skips thinking blocks and joins text blocks', () => {
  assert.equal(
    extractLLMText('anthropic-messages', {
      content: [
        { type: 'thinking', thinking: 'internal' },
        { type: 'text', text: '{"a":' },
        { type: 'text', text: '1}' },
      ],
    }),
    '{"a":1}',
  );
});

test('provider errors and empty responses fail clearly', () => {
  assert.equal(extractProviderError({ error: { message: 'bad key', type: 'auth' } }), 'bad key');
  assert.equal(extractProviderError({ error: 'oops' }), 'oops');
  assert.equal(extractProviderError({ type: 'error', message: 'overflow' }), 'overflow');
  assert.throws(
    () => extractLLMText('openai-chat', { error: { message: 'quota exceeded' } }),
    (error) => error.code === 'PROVIDER_ERROR' && /quota exceeded/.test(error.message),
  );
  assert.throws(
    () => extractLLMText('openai-chat', { choices: [{ message: { content: '   ' } }] }),
    (error) => error.code === 'EMPTY_RESPONSE',
  );
  assert.throws(() => extractLLMText('openai-chat', null), (error) => error.code === 'EMPTY_RESPONSE');
});

test('error messages redact the API key and token-shaped secrets', () => {
  const secret = 'sk-abc123-secret-value';
  assert.equal(
    redactSecret(`rejected ${secret} and Bearer abcdefghijklmnop`, secret),
    'rejected [REDACTED] and Bearer [REDACTED]',
  );
  assert.equal(
    sanitizeLLMErrorText(`bad\nkey ${secret}`, secret),
    'bad key [REDACTED]',
  );
  const msg = extractErrorMessage(
    401,
    JSON.stringify({ error: { message: `Incorrect API key provided: ${secret}` } }),
    secret,
  );
  assert.match(msg, /^LLM 请求失败（HTTP 401）：/);
  assert.ok(!msg.includes(secret));
  assert.match(msg, /\[REDACTED\]/);
  assert.equal(extractErrorMessage(502, '<html>bad gateway</html>', secret), 'LLM 请求失败（HTTP 502）：<html>bad gateway</html>');
});
