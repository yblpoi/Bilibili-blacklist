import { PROTOCOLS, EFFORT_VALUES } from './constants.js';

export class LLMProtocolError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'LLMProtocolError';
    this.code = code;
  }
}

function trimTrailingSlashes(pathname) {
  if (!pathname || pathname === '/') return '';
  return pathname.replace(/\/+$/, '');
}

export function buildEndpoint(protocol, baseUrl) {
  if (!PROTOCOLS.includes(protocol)) {
    throw new LLMProtocolError('INVALID_PROTOCOL', '不支持的 LLM 协议。');
  }
  let url;
  try {
    url = new URL(String(baseUrl).trim());
  } catch {
    throw new LLMProtocolError('INVALID_URL', 'Base URL 不是有效的网址。');
  }
  const path = trimTrailingSlashes(url.pathname);
  let nextPath = path;

  if (protocol === 'openai-chat' || protocol === 'openai-responses') {
    const suffix = protocol === 'openai-chat' ? '/chat/completions' : '/responses';
    if (!path) nextPath = `/v1${suffix}`;
    else if (path.endsWith(suffix)) nextPath = path;
    else if (path.endsWith('/v1')) nextPath = `${path}${suffix}`;
    else nextPath = `${path}${suffix}`;
  } else {
    if (!path) nextPath = '/v1/messages';
    else if (path.endsWith('/messages')) nextPath = path;
    else if (path.endsWith('/v1')) nextPath = `${path}/messages`;
    else nextPath = `${path}/messages`;
  }

  url.pathname = nextPath;
  url.hash = '';
  return url.toString();
}

export function normalizeConversationText(value) {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) return '';
  return value
    .map((part) => {
      if (typeof part === 'string') return part;
      if (part && typeof part.text === 'string') return part.text;
      if (part && typeof part.content === 'string') return part.content;
      return '';
    })
    .join('');
}

export function buildLLMRequest(input) {
  const {
    protocol,
    baseUrl,
    model,
    effort = 'off',
    systemPrompt,
    userContent,
    apiKey,
  } = input;
  if (!PROTOCOLS.includes(protocol)) {
    throw new LLMProtocolError('INVALID_PROTOCOL', '不支持的 LLM 协议。');
  }
  if (!EFFORT_VALUES.includes(effort)) {
    throw new LLMProtocolError('INVALID_EFFORT', '不支持的思考强度。');
  }
  if (typeof model !== 'string' || !model.trim()) {
    throw new LLMProtocolError('MODEL_REQUIRED', '请填写模型 ID。');
  }
  if (typeof apiKey !== 'string' || !apiKey) {
    throw new LLMProtocolError('API_KEY_REQUIRED', 'API Key 为空。');
  }
  if (typeof systemPrompt !== 'string' || !systemPrompt) {
    throw new LLMProtocolError('PROMPT_REQUIRED', '系统提示词不能为空。');
  }

  const url = buildEndpoint(protocol, baseUrl);
  let headers;
  let payload;

  if (protocol === 'openai-chat') {
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    payload = {
      model: model.trim(),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: String(userContent) },
      ],
      stream: false,
    };
    // "off" now explicitly disables thinking instead of omitting the field.
    payload.reasoning_effort = effort === 'off' ? 'none' : effort;
  } else if (protocol === 'openai-responses') {
    headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    };
    payload = {
      model: model.trim(),
      instructions: systemPrompt,
      input: String(userContent),
      stream: false,
    };
    payload.reasoning = { effort: effort === 'off' ? 'none' : effort };
  } else {
    headers = {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    };
    payload = {
      model: model.trim(),
      max_tokens: 8192,
      system: systemPrompt,
      messages: [{ role: 'user', content: String(userContent) }],
    };
    if (effort === 'off') {
      payload.thinking = { type: 'disabled' };
    } else {
      payload.output_config = { effort };
    }
  }

  return {
    url,
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    payload,
  };
}

export const MODEL_TEST_LIMITS = Object.freeze({
  'openai-chat': 1,
  'openai-responses': 16,
  'anthropic-messages': 1,
});

const MODEL_TEST_SYSTEM_PROMPT = '你是连接测试助手，只需按要求给出极短回复。';
const MODEL_TEST_USER_PROMPT = '只回复 OK，不要解释。';

/**
 * Build a minimal connectivity test request: thinking is always off and the
 * output budget is the smallest practical value for the protocol. A successful
 * HTTP 2xx response with no provider error is enough; the text may be truncated.
 */
export function buildModelTestRequest(input) {
  const built = buildLLMRequest({
    protocol: input.protocol,
    baseUrl: input.baseUrl,
    model: input.model,
    effort: 'off',
    systemPrompt: MODEL_TEST_SYSTEM_PROMPT,
    userContent: MODEL_TEST_USER_PROMPT,
    apiKey: input.apiKey,
  });
  if (input.protocol === 'openai-responses') {
    built.payload.max_output_tokens = MODEL_TEST_LIMITS['openai-responses'];
  } else {
    built.payload.max_tokens = MODEL_TEST_LIMITS[input.protocol];
  }
  built.body = JSON.stringify(built.payload);
  return built;
}

export function extractProviderError(data) {
  if (!data || typeof data !== 'object') return null;
  if (typeof data.error === 'string' && data.error.trim()) return data.error.trim();
  if (data.error && typeof data.error === 'object') {
    const error = data.error;
    return String(error.message || error.type || error.code || 'LLM 服务返回错误').trim();
  }
  if (data.type === 'error' && data.message) return String(data.message).trim();
  return null;
}

export function extractLLMText(protocol, data) {
  if (!PROTOCOLS.includes(protocol)) {
    throw new LLMProtocolError('INVALID_PROTOCOL', '不支持的 LLM 协议。');
  }
  const providerError = extractProviderError(data);
  if (providerError) {
    throw new LLMProtocolError('PROVIDER_ERROR', providerError);
  }

  let text = '';
  if (protocol === 'openai-chat') {
    text = normalizeConversationText(data?.choices?.[0]?.message?.content);
  } else if (protocol === 'openai-responses') {
    if (typeof data?.output_text === 'string' && data.output_text.trim()) {
      text = data.output_text;
    } else if (Array.isArray(data?.output)) {
      for (const item of data.output) {
        if (!item || item.type !== 'message' || !Array.isArray(item.content)) continue;
        for (const part of item.content) {
          if (
            part &&
            (part.type === 'output_text' || part.type === 'text') &&
            typeof part.text === 'string'
          ) {
            text += part.text;
          }
        }
      }
    }
  } else {
    if (Array.isArray(data?.content)) {
      text = data.content
        .filter((item) => item && item.type === 'text' && typeof item.text === 'string')
        .map((item) => item.text)
        .join('');
    }
  }

  if (!text || !text.trim()) {
    throw new LLMProtocolError('EMPTY_RESPONSE', 'LLM 返回了空文本，无法解析分析结果。');
  }
  return text.trim();
}

export function redactSecret(text, apiKey) {
  let output = String(text ?? '');
  if (typeof apiKey === 'string' && apiKey.length >= 4) {
    output = output.split(apiKey).join('[REDACTED]');
  }
  // Redact common bearer / API key shapes even when the exact secret is not known.
  output = output
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,})\b/g, '[REDACTED]');
  return output;
}

export function sanitizeLLMErrorText(text, apiKey) {
  return redactSecret(String(text ?? '').replace(/[\r\n\t]+/g, ' ').trim(), apiKey).slice(0, 400);
}

export function extractErrorMessage(status, responseText, apiKey) {
  let providerMessage = '';
  try {
    const parsed = JSON.parse(responseText);
    providerMessage = extractProviderError(parsed) || '';
  } catch {
    providerMessage = String(responseText ?? '');
  }
  const clean = sanitizeLLMErrorText(providerMessage, apiKey);
  if (clean) return `LLM 请求失败（HTTP ${status}）：${clean}`;
  return `LLM 请求失败（HTTP ${status}）。`;
}
