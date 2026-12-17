import {
  LLM_TEST_TIMEOUT_MS,
  LLM_TIMEOUT_MS,
  MAX_LLM_SOURCES,
} from './constants.js';
import {
  buildLLMRequest,
  buildModelTestRequest,
  extractErrorMessage,
  extractLLMText,
  extractProviderError,
  sanitizeLLMErrorText,
} from './llm-protocols.js';
import {
  buildAnalysisInput,
  canonicalJson,
  finalizeAnalysisRun,
} from './ai-analysis.js';
import {
  createSourceId,
  getActiveSource,
  getSourceById,
  loadLlmConfig,
  publicState,
  saveLlmConfig,
  validateEffort,
  validateSourceDraft,
} from './llm-config.js';
import { isVaultRecord } from './vault.js';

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
 * Trusted LLM service for multiple saved source entries.
 *
 * Each source entry stores protocol, Base URL, model ID and its AES-GCM
 * ciphertext record (API Key). Thinking effort is a separate global
 * preference. Only this service reads the model-facing key; it is decrypted
 * inside vault.useRecordSecret for one outbound request and never returned.
 */
export function createLlmService(options = {}) {
  const storage = options.storage;
  const vault = options.vault;
  const httpRequest = options.httpRequest ?? createGmHttpRequester();
  const prompt = options.prompt || '';
  const specVersion = options.specVersion || '';
  const timeoutMs = options.timeoutMs ?? LLM_TIMEOUT_MS;
  const testTimeoutMs = options.testTimeoutMs ?? LLM_TEST_TIMEOUT_MS;
  const now = options.now ?? (() => new Date().toISOString());
  const clock = options.clock ?? (() => Date.now());
  if (!storage || !vault) throw new Error('createLlmService 需要 storage 与 vault。');
  if (!prompt) throw new Error('createLlmService 缺少固定系统提示词。');

  function loadConfig() {
    return loadLlmConfig(storage);
  }

  function getState() {
    return publicState(loadConfig());
  }

  async function saveSource(payload = {}) {
    const config = loadConfig();
    const editingId = typeof payload.id === 'string' && payload.id ? payload.id : null;
    const existing = editingId ? getSourceById(config, editingId) : null;
    if (editingId && !existing) {
      throw new LLMServiceError('SOURCE_NOT_FOUND', '要编辑的 LLM 来源不存在，可能已被删除。');
    }
    const checked = validateSourceDraft(payload);
    if (!checked.ok) {
      throw new LLMServiceError('INVALID_SOURCE', checked.errors.join('；'));
    }
    const incomingKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '';
    let keyRecord = existing?.key && isVaultRecord(existing.key) ? existing.key : null;
    if (incomingKey) {
      keyRecord = await vault.encryptToRecord(incomingKey);
    } else if (!existing) {
      throw new LLMServiceError('API_KEY_REQUIRED', '新来源必须填写 API Key。');
    } else if (!keyRecord) {
      throw new LLMServiceError('API_KEY_REQUIRED', '该来源缺少 API Key，请输入新的 API Key 后再保存。');
    }

    const timestamp = now();
    let sourceId;
    if (existing) {
      sourceId = existing.id;
      Object.assign(existing, {
        name: checked.value.name,
        protocol: checked.value.protocol,
        baseUrl: checked.value.baseUrl,
        model: checked.value.model,
        key: keyRecord,
        updatedAt: timestamp,
      });
    } else {
      if (config.sources.length >= MAX_LLM_SOURCES) {
        throw new LLMServiceError('TOO_MANY_SOURCES', `最多保存 ${MAX_LLM_SOURCES} 个 LLM 来源。`);
      }
      sourceId = createSourceId();
      config.sources.push({
        id: sourceId,
        name: checked.value.name,
        protocol: checked.value.protocol,
        baseUrl: checked.value.baseUrl,
        model: checked.value.model,
        key: keyRecord,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
    if (
      payload.makeActive === true ||
      !config.activeId ||
      !config.sources.some((source) => source.id === config.activeId)
    ) {
      config.activeId = sourceId;
    }
    saveLlmConfig(storage, config);
    return { state: publicState(config), sourceId };
  }

  async function deleteSource(payload = {}) {
    const config = loadConfig();
    const id = typeof payload.id === 'string' ? payload.id : '';
    const index = config.sources.findIndex((source) => source.id === id);
    if (index < 0) {
      throw new LLMServiceError('SOURCE_NOT_FOUND', '要删除的 LLM 来源不存在。');
    }
    config.sources.splice(index, 1);
    if (config.activeId === id) config.activeId = config.sources[0]?.id || null;
    saveLlmConfig(storage, config);
    return { state: publicState(config) };
  }

  async function setActive(payload = {}) {
    const config = loadConfig();
    const id = typeof payload.id === 'string' ? payload.id : '';
    if (!getSourceById(config, id)) {
      throw new LLMServiceError('SOURCE_NOT_FOUND', '所选 LLM 来源不存在。');
    }
    config.activeId = id;
    saveLlmConfig(storage, config);
    return { state: publicState(config) };
  }

  async function setEffort(payload = {}) {
    const config = loadConfig();
    const effort = validateEffort(payload.effort);
    if (!effort) throw new LLMServiceError('INVALID_EFFORT', '不支持的思考强度。');
    config.effort = effort;
    saveLlmConfig(storage, config);
    return { state: publicState(config) };
  }

  async function sendProviderRequest(built, apiKey, hooks, requestTimeoutMs) {
    hooks.emit?.('llm.requesting', {});
    let response;
    try {
      response = await httpRequest({
        method: built.method,
        url: built.url,
        headers: built.headers,
        data: built.body,
        timeout: requestTimeoutMs,
      });
    } catch (error) {
      if (error?.code === 'GM_TIMEOUT') {
        throw new LLMServiceError('TIMEOUT', 'LLM 请求超时，请稍后重试或检查当前来源。');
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
    const providerError = extractProviderError(parsedResponse);
    if (providerError) {
      throw new LLMServiceError(
        'PROVIDER_ERROR',
        `LLM 服务返回错误：${sanitizeLLMErrorText(providerError, apiKey)}`,
      );
    }
    return parsedResponse;
  }

  async function testSource(payload = {}, hooks = {}) {
    const config = loadConfig();
    const source = payload.sourceId ? getSourceById(config, payload.sourceId) : null;
    if (payload.sourceId && !source) {
      throw new LLMServiceError('SOURCE_NOT_FOUND', '要测试的 LLM 来源不存在。');
    }
    const draft =
      payload.draft && typeof payload.draft === 'object' ? payload.draft : null;
    const checked = draft
      ? validateSourceDraft({
          name: draft.name ?? source?.name ?? '',
          protocol: draft.protocol ?? source?.protocol,
          baseUrl: draft.baseUrl ?? source?.baseUrl,
          model: draft.model ?? source?.model,
        })
      : source
        ? validateSourceDraft(source)
        : { ok: false, errors: ['请先填写模型来源信息，或保存来源后再测试。'] };
    if (!checked.ok) {
      throw new LLMServiceError('INVALID_SOURCE', checked.errors.join('；'));
    }

    let rawKey = typeof payload.apiKey === 'string' ? payload.apiKey.trim() : '';
    const started = clock();
    const runWithKey = async (apiKey) => {
      let built;
      try {
        built = buildModelTestRequest({
          protocol: checked.value.protocol,
          baseUrl: checked.value.baseUrl,
          model: checked.value.model,
          apiKey,
        });
      } catch (error) {
        throw new LLMServiceError(
          error?.code || 'REQUEST_BUILD_FAILED',
          sanitizeLLMErrorText(error?.message || '无法构造测试请求。', apiKey),
        );
      }
      await sendProviderRequest(built, apiKey, hooks, testTimeoutMs);
      return {
        ok: true,
        protocol: checked.value.protocol,
        model: checked.value.model,
        host: new URL(built.url).host,
        latencyMs: Math.max(0, clock() - started),
        thinking: 'off',
      };
    };

    if (rawKey) {
      try {
        return await runWithKey(rawKey);
      } finally {
        // Drop the local reference as soon as the request settles.
        rawKey = '';
      }
    }
    if (source && isVaultRecord(source.key)) {
      return vault.useRecordSecret(source.key, (apiKey) => runWithKey(apiKey));
    }
    throw new LLMServiceError('API_KEY_REQUIRED', '请先输入该来源的 API Key，再测试模型。');
  }

  async function analyze(payload = {}, hooks = {}) {
    const config = loadConfig();
    const source = getActiveSource(config);
    if (!source) {
      throw new LLMServiceError(
        'INVALID_SETTINGS',
        '尚未配置 LLM 来源。请先在“模型设置”中添加来源并设为当前使用。',
      );
    }
    const checked = validateSourceDraft(source);
    if (!checked.ok) {
      throw new LLMServiceError('INVALID_SETTINGS', checked.errors.join('；'));
    }
    if (!isVaultRecord(source.key)) {
      throw new LLMServiceError('API_KEY_REQUIRED', '当前 LLM 来源缺少 API Key，请重新保存该来源。');
    }
    const input = buildAnalysisInput({
      categoryDescription: payload.categoryDescription,
      samples: payload.samples,
    });
    const sampleScope = payload.sampleScope === 'manual' ? 'manual' : 'page';
    const userContent = canonicalJson(input);
    const effort = validateEffort(config.effort) || 'off';

    return vault.useRecordSecret(source.key, async (apiKey) => {
      let built;
      try {
        built = buildLLMRequest({
          protocol: checked.value.protocol,
          baseUrl: checked.value.baseUrl,
          model: checked.value.model,
          effort,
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

      const parsedResponse = await sendProviderRequest(built, apiKey, hooks, timeoutMs);
      let rawText;
      try {
        rawText = extractLLMText(checked.value.protocol, parsedResponse);
      } catch (error) {
        throw new LLMServiceError(
          error?.code || 'RESPONSE_ERROR',
          sanitizeLLMErrorText(error?.message || '无法读取 LLM 返回内容。', apiKey),
        );
      }

      const record = await finalizeAnalysisRun({
        rawText,
        input,
        specVersion,
        meta: {
          protocol: checked.value.protocol,
          endpoint: checked.value.baseUrl,
          model: checked.value.model,
          effort,
          sampleScope,
          createdAt: now(),
        },
      });
      record.source_id = source.id;
      record.source_name = source.name;
      return record;
    });
  }

  return {
    getState,
    saveSource,
    deleteSource,
    setActive,
    setEffort,
    testSource,
    analyze,
  };
}
