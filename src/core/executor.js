import {
  BILIBILI_LOCK_NAME,
  BILIBILI_TIMEOUT_MS,
} from './constants.js';
import { normalizeRequestDelay } from './request-prefs.js';
import {
  BiliApiError,
  buildBiliRequest,
  describeBiliError,
  parseCookieValue,
} from './bilibili.js';

export class BiliRequestError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'BiliRequestError';
    this.kind = options.kind ?? '';
    this.code = options.code ?? 'BILI_REQUEST_FAILED';
    this.httpStatus = options.httpStatus ?? null;
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function secureRandomUnit(cryptoImpl = globalThis.crypto) {
  if (!cryptoImpl?.getRandomValues) return Math.random();
  const value = new Uint32Array(1);
  cryptoImpl.getRandomValues(value);
  return value[0] / 0x1_0000_0000;
}

/**
 * Uniform integer delay in the configured [minMs, maxMs] range. The default is
 * 500–4000ms; the minimum is always floored at 500ms. Tests inject a
 * deterministic random function returning values in [0, 1).
 */
export function randomApiDelayMs(random = secureRandomUnit, range = null) {
  const { minMs, maxMs } = normalizeRequestDelay(range);
  const raw = Number(random());
  const unit = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 1 - Number.EPSILON) : 0;
  return minMs + Math.floor(unit * (maxMs - minMs + 1));
}

/**
 * Returns an exclusive async runner. With navigator.locks available, the lock
 * is shared by all same-origin tabs and iframes; otherwise it serializes
 * within the current JS realm.
 */
export function createExclusiveRunner(options = {}) {
  const locks = options.locks ?? globalThis.navigator?.locks;
  const lockName = options.lockName ?? BILIBILI_LOCK_NAME;
  if (locks && typeof locks.request === 'function') {
    return (task) => locks.request(lockName, { mode: 'exclusive' }, () => task());
  }
  let tail = Promise.resolve();
  return (task) => {
    const run = tail.then(task, task);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

/**
 * Create the trusted Bilibili request executor. This object must only be
 * instantiated in the canonical www.bilibili.com origin (page or vault frame).
 */
export function createBiliExecutor(options = {}) {
  const fetchImpl =
    options.fetchImpl ??
    ((url, init) => {
      if (typeof fetch !== 'function') throw new Error('fetch unavailable');
      return fetch(url, init);
    });
  const getCookie =
    options.getCookie ??
    (() => (typeof document !== 'undefined' ? document.cookie : ''));
  const runExclusive = options.runExclusive ?? createExclusiveRunner();
  const sleepFn = options.sleep ?? sleep;
  const random = options.random ?? secureRandomUnit;
  const timeoutMs = options.timeoutMs ?? BILIBILI_TIMEOUT_MS;
  const onWaitHook = options.onWait ?? null;
  const getDelayRange = options.getDelayRange ?? (() => null);

  async function request(kind, params = {}, hooks = {}) {
    return runExclusive(async () => {
      if (kind === 'relation.modify') {
        const csrfBeforeWait = parseCookieValue(getCookie(), 'bili_jct');
        if (!csrfBeforeWait) {
          throw new BiliRequestError(
            '未登录或无法读取 CSRF 校验信息，请先登录 B 站并刷新页面。',
            { kind, code: 'NO_CSRF' },
          );
        }
      }

      // Single-UP blocking opts out of the random delay and is sent as soon as
      // the serial lock is available. Batch operations keep the delay.
      if (hooks.skipDelay !== true) {
        let waitMs;
        try {
          waitMs = randomApiDelayMs(random, getDelayRange());
        } catch {
          // A broken preference reader must never remove the mandatory floor.
          waitMs = randomApiDelayMs(random);
        }
        (hooks.onWait ?? onWaitHook)?.(waitMs);
        await sleepFn(waitMs);
      }

      let built;
      try {
        const csrf = parseCookieValue(getCookie(), 'bili_jct');
        built = buildBiliRequest(kind, params, csrf);
      } catch (error) {
        if (error instanceof BiliApiError) {
          throw new BiliRequestError(describeBiliError(error.code, error.message), {
            kind,
            code: error.code,
          });
        }
        throw new BiliRequestError('无法构造 B 站请求。', { kind, code: 'BAD_REQUEST' });
      }

      hooks.onSend?.(built.url);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response;
      try {
        response = await fetchImpl(built.url, {
          method: built.method,
          credentials: 'include',
          cache: 'no-store',
          headers: built.headers,
          body: built.body,
          signal: controller.signal,
          referrerPolicy: 'strict-origin-when-cross-origin',
        });
      } catch (error) {
        if (error?.name === 'AbortError') {
          throw new BiliRequestError('B 站请求超时。操作结果可能未知，请先刷新确认。', {
            kind,
            code: 'TIMEOUT',
          });
        }
        throw new BiliRequestError('无法连接 B 站接口，请检查网络。操作结果可能未知。', {
          kind,
          code: 'NETWORK',
        });
      } finally {
        clearTimeout(timer);
      }

      const status = response.status;
      if (status === 412 || status === 429) {
        throw new BiliRequestError(
          `B 站触发风控或限流（HTTP ${status}）。当前任务已停止，请稍后再试。`,
          { kind, code: 'HTTP_RISK', httpStatus: status },
        );
      }
      if (status < 200 || status >= 300) {
        throw new BiliRequestError(`B 站接口返回 HTTP ${status}。`, {
          kind,
          code: 'HTTP_ERROR',
          httpStatus: status,
        });
      }

      let text;
      try {
        text = await response.text();
      } catch {
        throw new BiliRequestError('读取 B 站响应失败。', { kind, code: 'READ_FAILED' });
      }
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new BiliRequestError('B 站接口返回了无法解析的数据。', {
          kind,
          code: 'BAD_JSON',
        });
      }
      if (!json || typeof json !== 'object' || typeof json.code !== 'number') {
        throw new BiliRequestError('B 站接口返回格式异常。', {
          kind,
          code: 'BAD_SHAPE',
        });
      }
      return json;
    });
  }

  return { request };
}
