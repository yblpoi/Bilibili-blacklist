import {
  LLM_TEST_TIMEOUT_MS,
  LLM_TIMEOUT_MS,
  SUPPORTED_PARENT_ORIGINS,
  VAULT_CHANNEL,
  VAULT_FRAME_URL,
  VAULT_ORIGIN,
  VAULT_QUERY_FLAG,
  VAULT_READY_TIMEOUT_MS,
  VAULT_RPC_TIMEOUT_MS,
  VAULT_PARAM_VALUE,
  VAULT_HOST,
  VAULT_PATH,
} from './constants.js';

export class VaultRpcError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'VaultRpcError';
    this.code = code;
  }
}

export function createChannelToken(cryptoImpl = globalThis.crypto) {
  const bytes = new Uint8Array(24);
  if (cryptoImpl?.getRandomValues) cryptoImpl.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
}

export function isVaultBridgeLocation(locationLike = globalThis.location) {
  try {
    if (!locationLike || locationLike.hostname !== VAULT_HOST) return false;
    if (locationLike.pathname !== VAULT_PATH) return false;
    const params = new URLSearchParams(locationLike.search || '');
    if (params.get(VAULT_QUERY_FLAG) !== VAULT_PARAM_VALUE) return false;
    return typeof locationLike.hash === 'string' && locationLike.hash.length > 1;
  } catch {
    return false;
  }
}

function isAllowedParentOrigin(origin) {
  return origin !== VAULT_ORIGIN && SUPPORTED_PARENT_ORIGINS.includes(origin);
}

/**
 * Parent-side RPC client. It mounts a hidden iframe in a closed shadow root;
 * the channel token lives in the iframe URL fragment so page scripts cannot
 * read it from the DOM or from a server request.
 */
export function createVaultFrameClient(options = {}) {
  const doc = options.doc ?? globalThis.document;
  const win = options.win ?? globalThis.window;
  const defaultTimeout = options.timeoutMs ?? VAULT_RPC_TIMEOUT_MS;
  const readyTimeoutMs = options.readyTimeoutMs ?? VAULT_READY_TIMEOUT_MS;
  const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
  const token = createChannelToken(cryptoImpl);
  const pending = new Map();
  let host = null;
  let iframe = null;
  let ready = false;
  let destroyed = false;
  let sequence = 0;
  let readyPromise = null;
  let resolveReady = null;
  let pingTimer = null;
  let readyTimer = null;

  function clearPing() {
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (readyTimer) {
      clearTimeout(readyTimer);
      readyTimer = null;
    }
  }

  function markReady() {
    if (ready) return;
    ready = true;
    clearPing();
    resolveReady?.();
  }

  function onMessage(event) {
    if (!event || event.origin !== VAULT_ORIGIN) return;
    if (!iframe || event.source !== iframe.contentWindow) return;
    const data = event.data;
    if (!data || data.channel !== VAULT_CHANNEL || data.token !== token) return;
    if (data.type === 'ready') {
      markReady();
      return;
    }
    if (data.type === 'event') {
      const waiter = pending.get(data.id);
      if (waiter && typeof waiter.onEvent === 'function') waiter.onEvent(data);
      return;
    }
    if (data.type === 'response') {
      const waiter = pending.get(data.id);
      if (!waiter) return;
      pending.delete(data.id);
      clearTimeout(waiter.timer);
      if (data.ok) waiter.resolve(data.result);
      else {
        waiter.reject(
          new VaultRpcError(
            String(data.error?.code || 'RPC_ERROR'),
            String(data.error?.message || '安全存储组件返回错误。').slice(0, 400),
          ),
        );
      }
    }
  }

  function sendPing() {
    if (ready || destroyed || !iframe?.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        { channel: VAULT_CHANNEL, token, type: 'ping' },
        VAULT_ORIGIN,
      );
    } catch {
      // The timeout handler reports an actionable error.
    }
  }

  function ensureMounted() {
    if (host) return;
    const parent = doc.documentElement || doc.body;
    if (!parent) throw new VaultRpcError('VAULT_NOT_READY', '页面尚未准备好。');
    host = doc.createElement('div');
    host.setAttribute('data-bb-vault-host', '');
    Object.assign(host.style, {
      position: 'fixed',
      left: '-9999px',
      top: '-9999px',
      width: '0',
      height: '0',
      overflow: 'hidden',
      pointerEvents: 'none',
      opacity: '0',
    });
    const shadow = host.attachShadow({ mode: 'closed' });
    iframe = doc.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('tabindex', '-1');
    iframe.title = 'Bilibili 黑名单安全存储';
    iframe.src = `${VAULT_FRAME_URL}#${token}`;
    Object.assign(iframe.style, { border: '0', width: '0', height: '0' });
    shadow.appendChild(iframe);
    parent.appendChild(host);
    win.addEventListener('message', onMessage);
  }

  function ensureReady() {
    if (destroyed) {
      return Promise.reject(new VaultRpcError('VAULT_DESTROYED', '安全存储组件已关闭。'));
    }
    if (ready) return Promise.resolve();
    ensureMounted();
    if (!readyPromise) {
      readyPromise = new Promise((resolve, reject) => {
        let settled = false;
        resolveReady = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        readyTimer = setTimeout(() => {
          if (settled) return;
          settled = true;
          reject(
            new VaultRpcError(
              'VAULT_READY_TIMEOUT',
              '安全存储组件加载超时，请刷新页面后重试（首次加载可能需要几秒钟）。',
            ),
          );
        }, readyTimeoutMs);
        pingTimer = setInterval(sendPing, 350);
        sendPing();
      });
    }
    return readyPromise;
  }

  async function request(action, payload = {}, requestOptions = {}) {
    await ensureReady();
    if (destroyed) {
      throw new VaultRpcError('VAULT_DESTROYED', '安全存储组件已关闭。');
    }
    const id = String(++sequence);
    let timeoutMs = requestOptions.timeoutMs ?? defaultTimeout;
    if (action === 'llm.analyze') timeoutMs = requestOptions.timeoutMs ?? LLM_TIMEOUT_MS + 15_000;
    if (action === 'llm.test') timeoutMs = requestOptions.timeoutMs ?? LLM_TEST_TIMEOUT_MS + 15_000;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new VaultRpcError('RPC_TIMEOUT', '安全存储组件响应超时，请稍后再试。'));
      }, timeoutMs);
      pending.set(id, {
        resolve,
        reject,
        onEvent: requestOptions.onEvent,
        timer,
      });
      try {
        iframe.contentWindow.postMessage(
          {
            channel: VAULT_CHANNEL,
            token,
            type: 'request',
            id,
            action,
            payload,
          },
          VAULT_ORIGIN,
        );
      } catch {
        clearTimeout(timer);
        pending.delete(id);
        reject(new VaultRpcError('RPC_SEND_FAILED', '无法连接安全存储组件。'));
      }
    });
  }

  function destroy() {
    destroyed = true;
    clearPing();
    win.removeEventListener('message', onMessage);
    for (const waiter of pending.values()) {
      clearTimeout(waiter.timer);
      waiter.reject(new VaultRpcError('VAULT_DESTROYED', '安全存储组件已关闭。'));
    }
    pending.clear();
    host?.remove();
    host = null;
    iframe = null;
  }

  return {
    ensureReady,
    request,
    destroy,
    get mounted() {
      return Boolean(host);
    },
    get ready() {
      return ready;
    },
  };
}

/**
 * Child-side (vault frame) message handler. handleRequest(action, payload,
 * hooks) is implemented by the trusted vault service. hooks.emit sends
 * progress events (waiting/sending) for the matching request id.
 */
export function installVaultFrameHandler(options = {}) {
  const win = options.win ?? globalThis.window;
  const doc = options.doc ?? globalThis.document;
  const locationLike = options.location ?? win.location;
  const handleRequest = options.handleRequest;
  const token = typeof locationLike.hash === 'string' ? locationLike.hash.slice(1) : '';
  if (!token || typeof handleRequest !== 'function') {
    return { installed: false, uninstall() {} };
  }

  let inferredParentOrigin = '';
  try {
    if (doc.referrer) {
      const candidate = new URL(doc.referrer).origin;
      if (isAllowedParentOrigin(candidate)) inferredParentOrigin = candidate;
    }
  } catch {
    inferredParentOrigin = '';
  }

  function postToParent(message, targetOrigin) {
    if (!targetOrigin || win.parent === win) return;
    try {
      win.parent.postMessage(message, targetOrigin);
    } catch {
      // Parent may have navigated away; nothing else to do.
    }
  }

  function sendReady() {
    if (inferredParentOrigin) {
      postToParent({ channel: VAULT_CHANNEL, token, type: 'ready' }, inferredParentOrigin);
    }
  }

  async function onMessage(event) {
    if (win.parent === win) return;
    if (!event || !isAllowedParentOrigin(event.origin)) return;
    if (event.source !== win.parent) return;
    const data = event.data;
    if (!data || data.channel !== VAULT_CHANNEL || data.token !== token) return;
    const targetOrigin = event.origin;
    if (data.type === 'ping') {
      inferredParentOrigin = targetOrigin;
      sendReady();
      return;
    }
    if (data.type !== 'request' || typeof data.id !== 'string') return;
    inferredParentOrigin = targetOrigin;
    const id = data.id;
    const emit = (eventName, eventData = {}) => {
      postToParent(
        {
          channel: VAULT_CHANNEL,
          token,
          type: 'event',
          id,
          event: eventName,
          ...(eventData && typeof eventData === 'object' ? eventData : {}),
        },
        targetOrigin,
      );
    };
    let response;
    try {
      const result = await handleRequest(
        String(data.action || ''),
        data.payload && typeof data.payload === 'object' ? data.payload : {},
        { emit },
      );
      response = {
        channel: VAULT_CHANNEL,
        token,
        type: 'response',
        id,
        ok: true,
        result: result === undefined ? null : result,
      };
    } catch (error) {
      response = {
        channel: VAULT_CHANNEL,
        token,
        type: 'response',
        id,
        ok: false,
        error: {
          code: String(error?.code || 'ERROR').slice(0, 80),
          message: String(error?.message || '操作失败。').replace(/\s+/g, ' ').slice(0, 400),
        },
      };
    }
    postToParent(response, targetOrigin);
  }

  win.addEventListener('message', onMessage);
  sendReady();

  return {
    installed: true,
    uninstall() {
      win.removeEventListener('message', onMessage);
    },
  };
}
