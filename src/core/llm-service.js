import {
  LLM_TIMEOUT_MS,
} from './constants.js';
import {
  buildLLMRequest,
  extractErrorMessage,
  extractLLMText,
  sanitizeLLMErrorText,
} from './llm-protocols.js';
import {
  buildAnalysisInput,
  canonicalJson,
  finalizeAnalysisRun,
} from './ai-analysis.js';
import { loadSettings } from './settings.js';

export class LLMServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'LLMServiceError';
    this.code = code;
  }
}

class GmHttpError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'GmHttpError';
    this.code = code;
  }
}

/**
 * Promise wrapper around ScriptCat's GM_xmlhttpRequest. This runs in the
 * trusted www-origin vault frame (or www home page), so custom LLM hosts are
 * not constrained by Bilibili's page CORS policy. @connect * is declared in
 * the userscript metadata for arbitrary user-configured hosts.
 */
export function createGmHttpRequester(options = {}) {
  const gmRequest = options.gmRequest ?? globalThis.GM_xmlhttpRequest;
  return function request(details) {
    return new Promise((resolve, reject) => {
      if (typeof gmRequest !== 'function') {
        reject(new GmHttpError('GM_UNAVAILABLE', '当前脚本管理器不支持 GM_xmlhttpRequest。'));
        return;
      }
      let settled = false;
      let guardTimer = null;
      const finish = (kind, value) => {
        if (settled) return;
        settled = true;
        if (guardTimer) clearTimeout(guardTimer);
        if (kind === 'resolve') resolve(value);
        else reject(value);
      };
      const timeout = Number.isFinite(details.timeout) ? details.timeout : LLM_TIMEOUT_MS;
      guardTimer = setTimeout(() => {
        finish('reject', new GmHttpError('GM_TIMEOUT', 'LLM 请求超时。'));
      }, timeout + 3000);
      try {
        gmRequest({
          method: details.method,
          url: details.url,
          headers: details.headers,
          data: details.data,
          timeout,
          responseType: 'text',
          onload(response) {
            finish('resolve', {
              status: Number(response.status) || 0,
              statusText: response.statusText || '',
              responseText: typeof response.responseText === 'string' ? response.responseText : '',
            });
          },
          onerror() {
            finish('reject', new GmHttpError('GM_NETWORK', '无法连接 LLM 服务。'));
          },
          ontimeout() {
            finish('reject', new GmHttpError('GM_TIMEOUT', 'LLM 请求超时。'));
          },
          onabort() {
            finish('reject', new GmHttpError('GM_ABORTED', 'LLM 请求已取消。'));
          },
        });
      } catch {
        finish('reject', new GmHttpError('GM_UNAVAILABLE', '无法发起 LLM 请求。'));
      }
    });
  };
}

/**
 * Trusted LLM service. Settings and system prompt are read locally (never from
 * the RPC payload); the API key is decrypted inside vault.withApiKey for this
 * call and never leaves this function except in the outbound auth header.
 */
export function createLlmService(options = {}) {
  const storage = options.storage;
  const vault = options.vault;
  const httpRequest = options.httpRequest ?? createGmHttpRequester();
  const prompt = options.prompt || '';
  const specVersion = options.specVersion || '';
  const timeoutMs = options.timeoutMs ?? LLM_TIMEOUT_MS;
  const now = options.now ?? (() => new Date().toISOString());
  if (!storage || !vault) throw new Error('createLlmService 需要 storage 与 vault。');
  if (!prompt) throw new Error('createLlmService 缺少固定系统提示词。');

  async function analyze(payload = {}, hooks = {}) {
    const loaded = loadSettings(storage);
    if (!loaded.valid) {
      const detail = loaded.errors?.length ? `：${loaded.errors.join('；')}` : '';
      throw new LLMServiceError('INVALID_SETTINGS', `请先在“模型设置”中完成有效配置${detail}`);
    }
    const settings = loaded.settings;
    const input = buildAnalysisInput({
      categoryDescription: payload.categoryDescription,
      samples: payload.samples,
    });
    const sampleScope = payload.sampleScope === 'manual' ? 'manual' : 'page';
    const userContent = canonicalJson(input);

    return vault.withApiKey(async (apiKey) => {
      let built;
      try {
        built = buildLLMRequest({
          protocol: settings.protocol,
          baseUrl: settings.baseUrl,
          model: settings.model,
          effort: settings.effort,
          systemPrompt: prompt,
          userContent,
          apiKey,
        });
      } catch (error) {
        throw new LLMServiceError(
          error?.code || 'REQUEST_BUILD_FAILED',
          sanitizeLLMErrorText(error?.message || '无法构造 LLM 请求。', apiKey),
        );
      }

      hooks.emit?.('llm.requesting', {});
      let response;
      try {
        response = await httpRequest({
          method: built.method,
          url: built.url,
          headers: built.headers,
          data: built.body,
          timeout: timeoutMs,
        });
      } catch (error) {
        if (error?.code === 'GM_TIMEOUT') {
          throw new LLMServiceError('TIMEOUT', 'LLM 请求超时，请稍后重试或降低思考强度。');
        }
        if (error?.code === 'GM_ABORTED') {
          throw new LLMServiceError('ABORTED', 'LLM 请求已取消。');
        }
        if (error?.code === 'GM_UNAVAILABLE') {
          throw new LLMServiceError(
            'UNAVAILABLE',
            '当前脚本管理器不支持跨域 HTTP 请求（GM_xmlhttpRequest），无法调用自定义 LLM host。',
          );
        }
        throw new LLMServiceError(
          'NETWORK',
          '无法连接 LLM 服务，请检查 host URL、网络连接以及服务商是否允许浏览器跨域调用。',
        );
      }

      if (!response || response.status < 200 || response.status >= 300) {
        throw new LLMServiceError(
          'HTTP_ERROR',
          extractErrorMessage(response?.status || 0, response?.responseText || '', apiKey),
        );
      }

      let parsedResponse;
      try {
        parsedResponse = JSON.parse(response.responseText);
      } catch {
        throw new LLMServiceError('INVALID_PROVIDER_RESPONSE', 'LLM 服务返回的不是有效 JSON。');
      }

      let rawText;
      try {
        rawText = extractLLMText(settings.protocol, parsedResponse);
      } catch (error) {
        throw new LLMServiceError(
          error?.code || 'RESPONSE_ERROR',
          sanitizeLLMErrorText(error?.message || '无法读取 LLM 返回内容。', apiKey),
        );
      }

      return finalizeAnalysisRun({
        rawText,
        input,
        specVersion,
        meta: {
          protocol: settings.protocol,
          endpoint: settings.baseUrl,
          model: settings.model,
          effort: settings.effort,
          sampleScope,
          createdAt: now(),
        },
      });
    });
  }

  return { analyze };
}

