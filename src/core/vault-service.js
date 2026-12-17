import { VaultError } from './vault.js';

/**
 * Trusted request dispatcher shared by the www page and hidden vault frame.
 * It never exposes a "read raw key" action. LLM analysis always uses the
 * active saved source from GM storage. Model testing may use a draft config
 * only through the token-authenticated parent channel.
 */
export function createVaultService(deps = {}) {
  const vault = deps.vault;
  const storage = deps.storage;
  const executor = deps.executor;
  const llmService = deps.llmService ?? null;
  if (!vault || !storage || !executor) {
    throw new Error('createVaultService 缺少必要依赖。');
  }

  async function handle(action, payload = {}, hooks = {}) {
    if (action === 'vault.status') {
      return vault.getStatus();
    }
    if (action === 'vault.saveKey') {
      if (!payload || typeof payload.apiKey !== 'string') {
        throw new VaultError('INVALID_API_KEY', '请输入 API Key。');
      }
      return vault.saveApiKey(payload.apiKey);
    }
    if (action === 'vault.deleteKey') {
      return vault.deleteApiKey();
    }
    if (action === 'bili.request') {
      const kind = typeof payload.kind === 'string' ? payload.kind : '';
      const params =
        payload.params && typeof payload.params === 'object' ? payload.params : {};
      return executor.request(kind, params, {
        skipDelay: payload.skipDelay === true,
        onWait(waitMs) {
          hooks.emit?.('waiting', { waitMs });
        },
        onSend() {
          hooks.emit?.('sending');
        },
      });
    }
    if (action === 'llm.analyze') {
      if (!llmService) {
        throw new VaultError('LLM_UNAVAILABLE', 'LLM 服务尚未配置。');
      }
      return llmService.analyze(payload, hooks);
    }
    if (action === 'llm.state') {
      if (!llmService) throw new VaultError('LLM_UNAVAILABLE', 'LLM 服务尚未配置。');
      return llmService.getState();
    }
    if (action === 'llm.saveSource') {
      if (!llmService) throw new VaultError('LLM_UNAVAILABLE', 'LLM 服务尚未配置。');
      return llmService.saveSource(payload);
    }
    if (action === 'llm.deleteSource') {
      if (!llmService) throw new VaultError('LLM_UNAVAILABLE', 'LLM 服务尚未配置。');
      return llmService.deleteSource(payload);
    }
    if (action === 'llm.setActive') {
      if (!llmService) throw new VaultError('LLM_UNAVAILABLE', 'LLM 服务尚未配置。');
      return llmService.setActive(payload);
    }
    if (action === 'llm.setEffort') {
      if (!llmService) throw new VaultError('LLM_UNAVAILABLE', 'LLM 服务尚未配置。');
      return llmService.setEffort(payload);
    }
    if (action === 'llm.test') {
      if (!llmService) throw new VaultError('LLM_UNAVAILABLE', 'LLM 服务尚未配置。');
      return llmService.testSource(payload, hooks);
    }
    throw new VaultError('UNKNOWN_ACTION', '不支持的操作。');
  }

  return { handle };
}

export function createSecureService(options = {}) {
  const localHandler = options.localHandler ?? null;
  const rpcClient = options.rpcClient ?? null;
  if (!localHandler && !rpcClient) throw new Error('需要 localHandler 或 rpcClient。');

  async function call(action, payload = {}, callOptions = {}) {
    if (localHandler) {
      return localHandler.handle(action, payload, {
        emit(eventName, data = {}) {
          if (eventName === 'waiting') callOptions.onWait?.(data.waitMs);
          else if (eventName === 'sending') callOptions.onSend?.();
        },
      });
    }
    return rpcClient.request(action, payload, {
      timeoutMs: callOptions.timeoutMs,
      onEvent(event) {
        if (event.event === 'waiting') callOptions.onWait?.(event.waitMs);
        else if (event.event === 'sending') callOptions.onSend?.();
      },
    });
  }

  return { call };
}
