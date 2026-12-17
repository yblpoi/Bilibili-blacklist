// ==UserScript==
// @name         Bilibili 黑名单工具
// @namespace    https://bb-blacklist.local/
// @version      1.0.0
// @description  首页/搜索页确认拉黑 UP 主、AI 类别分析与可复现 Skill、清理已注销黑名单账号
// @author       Bilibili Blacklist contributors
// @license      MIT
// @match        https://www.bilibili.com/*
// @match        https://search.bilibili.com/*
// @match        https://account.bilibili.com/account/blacklist*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// @connect      *
// ==/UserScript==

(() => {
  // src/ui/styles.js
  var APP_CSS = String.raw`
:host {
  color-scheme: light;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 14px;
  line-height: 1.5;
  color: #18191c;
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
button, input, select, textarea { font: inherit; }
button { -webkit-tap-highlight-color: transparent; }

.bb-fab {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 2147483000;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 16px;
  border: 1px solid rgba(251, 114, 153, .28);
  border-radius: 999px;
  background: rgba(255, 255, 255, .96);
  color: #d94875;
  box-shadow: 0 8px 24px rgba(42, 54, 74, .16), 0 1px 2px rgba(42, 54, 74, .08);
  font-weight: 650;
  font-size: 14px;
  letter-spacing: .01em;
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition: transform .15s ease, box-shadow .15s ease, background .15s ease;
}
.bb-fab:hover { transform: translateY(-1px); background: #fff; box-shadow: 0 10px 28px rgba(42, 54, 74, .2); }
.bb-fab:active { transform: translateY(0); }
.bb-fab:focus-visible, .bb-btn:focus-visible, .bb-icon-btn:focus-visible, .bb-tab:focus-visible,
.bb-input:focus-visible, .bb-textarea:focus-visible, .bb-select:focus-visible {
  outline: 3px solid rgba(0, 174, 236, .28);
  outline-offset: 2px;
}
.bb-fab__dot { width: 8px; height: 8px; border-radius: 999px; background: #fb7299; box-shadow: 0 0 0 4px rgba(251, 114, 153, .16); }

.bb-panel {
  position: fixed;
  right: 24px;
  bottom: 78px;
  z-index: 2147483001;
  display: flex;
  flex-direction: column;
  width: 468px;
  max-width: calc(100vw - 24px);
  max-height: min(82vh, 760px);
  overflow: hidden;
  border: 1px solid rgba(226, 230, 237, .95);
  border-radius: 18px;
  background: #fff;
  color: #18191c;
  box-shadow: 0 24px 64px rgba(24, 34, 52, .2), 0 4px 16px rgba(24, 34, 52, .08);
}
.bb-panel__header {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  padding: 16px 16px 10px 20px;
}
.bb-panel__heading { min-width: 0; flex: 1; }
.bb-panel__title { margin: 0; font-size: 17px; line-height: 1.3; font-weight: 700; letter-spacing: -.01em; }
.bb-panel__subtitle { display: flex; align-items: center; gap: 6px; margin-top: 4px; color: #7b8494; font-size: 12px; }
.bb-panel__subtitle::before { content: ""; width: 6px; height: 6px; border-radius: 99px; background: #19a974; }

.bb-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #6b7280;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}
.bb-icon-btn:hover { background: #f3f5f8; color: #18191c; }

.bb-tabs {
  display: flex;
  gap: 2px;
  flex: 0 0 auto;
  padding: 0 14px;
  border-bottom: 1px solid #edf0f4;
  overflow-x: auto;
  scrollbar-width: none;
}
.bb-tabs::-webkit-scrollbar { display: none; }
.bb-tab {
  position: relative;
  flex: 0 0 auto;
  padding: 10px 11px 11px;
  border: 0;
  background: transparent;
  color: #6b7280;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.bb-tab:hover { color: #18191c; }
.bb-tab[aria-selected="true"] { color: #d94875; }
.bb-tab[aria-selected="true"]::after {
  content: "";
  position: absolute;
  left: 11px;
  right: 11px;
  bottom: -1px;
  height: 2px;
  border-radius: 2px;
  background: #fb7299;
}
.bb-tabpane { padding: 16px 18px 20px; }
.bb-panel__body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.bb-panel__body::-webkit-scrollbar { width: 8px; }
.bb-panel__body::-webkit-scrollbar-thumb { background: #dfe5ee; border-radius: 8px; }

.bb-section-title { margin: 0 0 6px; font-size: 14px; font-weight: 700; color: #1f2937; }
.bb-muted { color: #7b8494; font-size: 12px; }
.bb-hint { margin: 6px 0 0; color: #7b8494; font-size: 12px; line-height: 1.55; }
.bb-error-text { margin: 8px 0 0; color: #c62f4b; font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.bb-success-text { margin: 8px 0 0; color: #14815f; font-size: 12px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.bb-code-line { margin-top: 6px; padding: 7px 9px; border-radius: 8px; background: #f6f8fb; color: #4b5563; font: 12px/1.5 ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; overflow-wrap: anywhere; }

.bb-field { display: block; margin: 0 0 13px; }
.bb-label { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 5px; color: #374151; font-size: 12px; font-weight: 650; }
.bb-input, .bb-textarea, .bb-select {
  display: block;
  width: 100%;
  border: 1px solid #d9e0e9;
  border-radius: 9px;
  background: #fff;
  color: #18191c;
  font-size: 13px;
  transition: border-color .15s ease, box-shadow .15s ease;
}
.bb-input, .bb-select { height: 36px; padding: 0 10px; }
.bb-select { padding-right: 26px; }
.bb-textarea { min-height: 76px; padding: 9px 10px; line-height: 1.55; resize: vertical; }
.bb-input::placeholder, .bb-textarea::placeholder { color: #a0a8b5; }
.bb-input:hover, .bb-textarea:hover, .bb-select:hover { border-color: #bcc7d6; }
.bb-input:focus, .bb-textarea:focus, .bb-select:focus { outline: none; border-color: #00aeec; box-shadow: 0 0 0 3px rgba(0, 174, 236, .14); }

.bb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 9px;
  font-size: 13px;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;
  transition: background .15s ease, border-color .15s ease, opacity .15s ease, transform .1s ease;
}
.bb-btn:active:not(:disabled) { transform: translateY(1px); }
.bb-btn:disabled { opacity: .48; cursor: not-allowed; }
.bb-btn--primary { background: #fb7299; border-color: #fb7299; color: #fff; }
.bb-btn--primary:hover:not(:disabled) { background: #f25d89; border-color: #f25d89; }
.bb-btn--danger { background: #d93f5f; border-color: #d93f5f; color: #fff; }
.bb-btn--danger:hover:not(:disabled) { background: #c53554; border-color: #c53554; }
.bb-btn--ghost { background: #fff; border-color: #d9e0e9; color: #4b5563; }
.bb-btn--ghost:hover:not(:disabled) { background: #f6f8fb; color: #18191c; }
.bb-btn--soft { background: #fff2f6; border-color: #ffd4e1; color: #c63d68; }
.bb-btn--soft:hover:not(:disabled) { background: #ffe6ee; }
.bb-btn--small { min-height: 28px; padding: 0 9px; font-size: 12px; border-radius: 7px; }
.bb-btn--block { width: 100%; }

.bb-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.bb-toolbar--end { justify-content: flex-end; }
.bb-row { display: flex; align-items: center; gap: 8px; }
.bb-row--between { justify-content: space-between; }
.bb-grow { min-width: 0; flex: 1; }
.bb-stack { display: flex; flex-direction: column; gap: 8px; }

.bb-card { margin: 10px 0; padding: 12px; border: 1px solid #e8edf4; border-radius: 12px; background: #fff; }
.bb-card--soft { background: #f8fafc; }
.bb-banner { margin: 0 0 12px; padding: 10px 12px; border: 1px solid #dbeafe; border-radius: 10px; background: #f4f9ff; color: #334155; font-size: 12px; line-height: 1.6; }
.bb-banner--warn { border-color: #fde4b6; background: #fff9ed; color: #7a4a08; }
.bb-banner--error { border-color: #f7c8d2; background: #fff4f6; color: #9c243d; }

.bb-scroll-list {
  max-height: 190px;
  margin: 8px 0 0;
  border: 1px solid #e6ebf2;
  border-radius: 10px;
  overflow-y: auto;
  background: #fff;
}
.bb-scroll-list::-webkit-scrollbar { width: 7px; }
.bb-scroll-list::-webkit-scrollbar-thumb { background: #dfe5ee; border-radius: 8px; }
.bb-list-row { display: flex; align-items: flex-start; gap: 8px; padding: 8px 10px; border-bottom: 1px solid #f0f3f7; font-size: 12px; line-height: 1.5; }
.bb-list-row:last-child { border-bottom: 0; }
.bb-list-row input[type="checkbox"] { flex: 0 0 auto; width: 15px; height: 15px; margin: 2px 0 0; accent-color: #fb7299; }
.bb-list-row__main { min-width: 0; flex: 1; }
.bb-list-row__title { color: #1f2937; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bb-list-row__meta { margin-top: 1px; color: #8b93a1; font-size: 11px; overflow-wrap: anywhere; }
.bb-empty { padding: 14px; color: #8b93a1; text-align: center; font-size: 12px; }

.bb-chip { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 999px; background: #f2f5f9; color: #475569; font-size: 12px; line-height: 1.4; }
.bb-chip--pink { background: #fff0f5; color: #c63d68; }
.bb-chip--blue { background: #eef8ff; color: #126a93; }
.bb-chip--green { background: #edf9f4; color: #11765b; }
.bb-badge { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 5px; background: #eef2f7; color: #5b6676; font-size: 11px; line-height: 1.55; font-weight: 600; }
.bb-badge--ai { background: #fff0f5; color: #c63d68; }
.bb-badge--keyword { background: #eef8ff; color: #126a93; }
.bb-badge--danger { background: #fff1f2; color: #be3349; }

.bb-checkline { display: flex; align-items: center; gap: 7px; font-size: 12px; color: #4b5563; cursor: pointer; }
.bb-checkline input[type="radio"], .bb-checkline input[type="checkbox"] { accent-color: #fb7299; width: 15px; height: 15px; margin: 0; }
.bb-radio-group { display: flex; flex-direction: column; gap: 7px; margin: 8px 0; }
.bb-selected-count { color: #c63d68; font-weight: 650; }
.bb-progress { margin-top: 10px; padding: 9px 10px; border-radius: 9px; background: #f4f8fc; color: #40536a; font-size: 12px; line-height: 1.55; }
.bb-progress--error { background: #fff4f6; color: #9c243d; }
.bb-progress--success { background: #effaf5; color: #11765b; }
.bb-sep { height: 1px; margin: 14px 0; border: 0; background: #edf0f4; }
.bb-note { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #f8fafc; color: #6b7280; font-size: 12px; line-height: 1.6; }
.bb-kv { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 10px; font-size: 12px; }
.bb-kv dt { color: #8b93a1; }
.bb-kv dd { margin: 0; color: #374151; overflow-wrap: anywhere; }
.bb-link { color: #0b82b5; text-decoration: none; }
.bb-link:hover { text-decoration: underline; }

.bb-modal-root { position: fixed; inset: 0; z-index: 2147483640; display: flex; align-items: center; justify-content: center; padding: 18px; }
.bb-modal-backdrop { position: absolute; inset: 0; background: rgba(15, 23, 42, .5); backdrop-filter: blur(2px); }
.bb-modal {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(500px, calc(100vw - 28px));
  max-height: min(84vh, 760px);
  border: 1px solid rgba(255, 255, 255, .7);
  border-radius: 16px;
  background: #fff;
  color: #18191c;
  box-shadow: 0 28px 90px rgba(15, 23, 42, .32), 0 6px 22px rgba(15, 23, 42, .14);
  overflow: hidden;
}
.bb-modal--wide { width: min(640px, calc(100vw - 28px)); }
.bb-modal__header { display: flex; flex: 0 0 auto; align-items: flex-start; gap: 12px; padding: 18px 18px 8px 20px; }
.bb-modal__title { flex: 1; margin: 0; font-size: 16px; line-height: 1.45; font-weight: 700; }
.bb-modal__close { margin: -4px -4px 0 0; }
.bb-modal__body { flex: 1 1 auto; min-height: 0; padding: 6px 20px 16px; overflow-y: auto; font-size: 13px; line-height: 1.65; }
.bb-modal__body p { margin: 0 0 8px; }
.bb-modal__body ul { margin: 6px 0 8px; padding-left: 20px; }
.bb-modal__body li { margin: 3px 0; overflow-wrap: anywhere; }
.bb-modal__footer { display: flex; flex: 0 0 auto; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 12px 20px 16px; border-top: 1px solid #edf0f4; background: #fcfdfe; }

.bb-toasts { position: fixed; left: 50%; bottom: 26px; z-index: 2147483646; display: flex; flex-direction: column; align-items: center; gap: 8px; width: min(440px, calc(100vw - 32px)); transform: translateX(-50%); pointer-events: none; }
.bb-toast { max-width: 100%; padding: 10px 14px; border-radius: 10px; background: #1f2937; color: #fff; box-shadow: 0 10px 28px rgba(15, 23, 42, .22); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; pointer-events: auto; cursor: pointer; animation: bb-toast-in .18s ease-out; transition: opacity .18s ease, transform .18s ease; }
.bb-toast--success { background: #0f765d; }
.bb-toast--error { background: #b52d47; }
.bb-toast--warning { background: #8a5a0a; }
.bb-toast.is-leaving { opacity: 0; transform: translateY(5px); }
@keyframes bb-toast-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }

.bb-actions-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
@media (max-width: 560px) {
  .bb-fab { right: 12px; bottom: 14px; height: 40px; padding: 0 13px; }
  .bb-panel { left: 12px; right: 12px; bottom: 66px; width: auto; max-height: calc(100vh - 86px); }
  .bb-tabpane { padding: 14px; }
  .bb-actions-grid { grid-template-columns: 1fr; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .001ms !important; transition-duration: .001ms !important; }
}
`;

  // src/core/storage.js
  function createGMStorage() {
    return {
      get(key, fallback) {
        try {
          if (typeof GM_getValue === "function") {
            const value = GM_getValue(key, fallback);
            return value === void 0 ? fallback : value;
          }
          if (globalThis.GM && typeof globalThis.GM.getValue === "function") {
            return fallback;
          }
        } catch (error) {
          console.warn("[Bilibili 黑名单] 读取本地存储失败：", error?.name || "Error");
        }
        return fallback;
      },
      set(key, value) {
        try {
          if (typeof GM_setValue === "function") {
            GM_setValue(key, value);
            return true;
          }
          if (globalThis.GM && typeof globalThis.GM.setValue === "function") {
            void globalThis.GM.setValue(key, value);
            return true;
          }
        } catch (error) {
          console.warn("[Bilibili 黑名单] 写入本地存储失败：", error?.name || "Error");
        }
        return false;
      },
      remove(key) {
        try {
          if (typeof GM_deleteValue === "function") {
            GM_deleteValue(key);
            return true;
          }
          if (globalThis.GM && typeof globalThis.GM.deleteValue === "function") {
            void globalThis.GM.deleteValue(key);
            return true;
          }
        } catch (error) {
          console.warn("[Bilibili 黑名单] 删除本地存储失败：", error?.name || "Error");
        }
        return false;
      }
    };
  }

  // src/core/constants.js
  var STORAGE_KEYS = Object.freeze({
    SETTINGS: "bb:v1:settings",
    VAULT: "bb:v1:vault",
    KEYWORDS: "bb:v1:keywords",
    LAST_ANALYSIS: "bb:v1:last-analysis",
    KNOWN_BLOCKED: "bb:v1:known-blocked",
    BATCH_JOB: "bb:v1:batch-job",
    CLEANUP_SCAN: "bb:v1:cleanup-scan",
    CLEANUP_RUN: "bb:v1:cleanup-run",
    BLOCK_HISTORY: "bb:v1:block-history"
  });
  var PROTOCOLS = Object.freeze([
    "openai-chat",
    "openai-responses",
    "anthropic-messages"
  ]);
  var PROTOCOL_META = Object.freeze({
    "openai-chat": {
      label: "OpenAI Chat Completions 兼容",
      shortLabel: "OpenAI Chat",
      defaultBaseUrl: "https://api.openai.com/v1",
      endpointHint: "Base URL 可填到 /v1；也可直接填完整 .../chat/completions 地址。"
    },
    "openai-responses": {
      label: "OpenAI Responses",
      shortLabel: "OpenAI Responses",
      defaultBaseUrl: "https://api.openai.com/v1",
      endpointHint: "Base URL 可填到 /v1；也可直接填完整 .../responses 地址。"
    },
    "anthropic-messages": {
      label: "Anthropic Messages（Claude 兼容）",
      shortLabel: "Claude Messages",
      defaultBaseUrl: "https://api.anthropic.com",
      endpointHint: "Base URL 可填 https://api.anthropic.com 或到 /v1；也可直接填完整 .../messages 地址。"
    }
  });
  var EFFORT_LEVELS = Object.freeze([
    { value: "off", label: "不指定" },
    { value: "low", label: "低" },
    { value: "medium", label: "中" },
    { value: "high", label: "高" }
  ]);
  var EFFORT_VALUES = Object.freeze(EFFORT_LEVELS.map((item) => item.value));
  var API_DELAY_MIN_MS = 500;
  var API_DELAY_MAX_MS = 4e3;
  var MAX_SAMPLE_TITLE_LENGTH = 180;
  var MAX_SAMPLE_AUTHOR_LENGTH = 60;
  var LLM_TIMEOUT_MS = 18e4;
  var BILIBILI_TIMEOUT_MS = 3e4;
  var VAULT_HOST = "www.bilibili.com";
  var VAULT_PATH = "/";
  var VAULT_QUERY_FLAG = "bb_vault";
  var VAULT_PARAM_VALUE = "1";
  var VAULT_ORIGIN = `https://${VAULT_HOST}`;
  var VAULT_FRAME_URL = `${VAULT_ORIGIN}/?${VAULT_QUERY_FLAG}=${VAULT_PARAM_VALUE}`;
  var VAULT_CHANNEL = "bb-blacklist-vault-v1";
  var VAULT_RPC_TIMEOUT_MS = 45e3;
  var VAULT_READY_TIMEOUT_MS = 12e3;
  var VAULT_DB_NAME = "bb_blacklist_vault_v1";
  var VAULT_DB_STORE = "keys";
  var VAULT_DEVICE_KEY_ID = "device-key-v1";
  var BILIBILI_LOCK_NAME = "bb-blacklist-bilibili-api-v1";
  var BILIBILI_API_BASE = "https://api.bilibili.com";
  var SUPPORTED_PARENT_ORIGINS = Object.freeze([
    "https://www.bilibili.com",
    "https://search.bilibili.com",
    "https://account.bilibili.com"
  ]);
  function defaultSettings() {
    return {
      version: 1,
      protocol: "openai-chat",
      baseUrl: PROTOCOL_META["openai-chat"].defaultBaseUrl,
      model: "",
      effort: "off"
    };
  }

  // src/core/crypto.js
  var VAULT_AAD = new TextEncoder().encode("bb-blacklist:vault:v1");
  function requireSubtle(cryptoImpl) {
    const subtle = cryptoImpl?.subtle;
    if (!subtle) {
      throw new Error("当前页面不支持 WebCrypto，无法加密保存 API Key。");
    }
    return subtle;
  }
  function bytesToBase64(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (typeof globalThis.Buffer !== "undefined") {
      return globalThis.Buffer.from(bytes).toString("base64");
    }
    let binary = "";
    const chunkSize = 32768;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    }
    return btoa(binary);
  }
  function base64ToBytes(value) {
    if (typeof value !== "string" || value.length === 0) {
      throw new Error("无效的 Base64 数据。");
    }
    if (typeof globalThis.Buffer !== "undefined") {
      return new Uint8Array(globalThis.Buffer.from(value, "base64"));
    }
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  async function generateDeviceKey(cryptoImpl = globalThis.crypto) {
    const subtle = requireSubtle(cryptoImpl);
    return subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }
  async function encryptSecret(secret, key, options = {}) {
    const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
    const subtle = requireSubtle(cryptoImpl);
    if (typeof secret !== "string" || secret.length === 0) {
      throw new Error("待加密内容为空。");
    }
    const iv = cryptoImpl.getRandomValues(new Uint8Array(12));
    const ciphertext = await subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: VAULT_AAD, tagLength: 128 },
      key,
      new TextEncoder().encode(secret)
    );
    return {
      version: 1,
      alg: "AES-GCM",
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(ciphertext)
    };
  }
  async function decryptSecret(record, key, options = {}) {
    const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
    const subtle = requireSubtle(cryptoImpl);
    if (!record || record.version !== 1 || record.alg !== "AES-GCM" || typeof record.iv !== "string" || typeof record.ciphertext !== "string") {
      throw new Error("密钥记录的格式无效。");
    }
    const iv = base64ToBytes(record.iv);
    const ciphertext = base64ToBytes(record.ciphertext);
    if (iv.length !== 12 || ciphertext.length === 0) {
      throw new Error("密钥记录的长度无效。");
    }
    const plaintext = await subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: VAULT_AAD, tagLength: 128 },
      key,
      ciphertext
    );
    return new TextDecoder().decode(plaintext);
  }

  // src/core/vault.js
  var VaultError = class extends Error {
    constructor(code, message) {
      super(message);
      this.name = "VaultError";
      this.code = code;
    }
  };
  var MAX_API_KEY_LENGTH = 8192;
  function createVault(options = {}) {
    const storage = options.storage;
    const keyStore = options.keyStore;
    const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
    const storageKey = options.storageKey ?? STORAGE_KEYS.VAULT;
    const now = options.now ?? (() => (/* @__PURE__ */ new Date()).toISOString());
    if (!storage || !keyStore) {
      throw new Error("createVault 需要 storage 与 keyStore。");
    }
    function isVaultRecord(record) {
      return Boolean(
        record && typeof record === "object" && record.version === 1 && record.alg === "AES-GCM" && typeof record.iv === "string" && typeof record.ciphertext === "string"
      );
    }
    async function getStatus() {
      const record = storage.get(storageKey, null);
      if (!record) return { status: "empty", hasKey: false };
      if (!isVaultRecord(record)) return { status: "corrupt", hasKey: false };
      try {
        const key = await keyStore.getKey();
        if (!key) return { status: "missing-device-key", hasKey: false };
        return { status: "ready", hasKey: true };
      } catch (error) {
        if (error instanceof VaultError) throw error;
        return { status: "missing-device-key", hasKey: false };
      }
    }
    async function saveApiKey(apiKey) {
      if (typeof apiKey !== "string") {
        throw new VaultError("INVALID_API_KEY", "API Key 必须是文本。");
      }
      const normalized = apiKey.trim();
      if (normalized.length === 0) {
        throw new VaultError("INVALID_API_KEY", "请输入 API Key。");
      }
      if (normalized.length > MAX_API_KEY_LENGTH) {
        throw new VaultError("INVALID_API_KEY", "API Key 过长。");
      }
      if (/[\r\n\u0000]/.test(normalized)) {
        throw new VaultError("INVALID_API_KEY", "API Key 不能包含换行或控制字符。");
      }
      let deviceKey;
      try {
        deviceKey = await keyStore.getKey();
      } catch {
        deviceKey = null;
      }
      if (!deviceKey) {
        deviceKey = await generateDeviceKey(cryptoImpl);
        await keyStore.setKey(deviceKey);
      }
      let record;
      try {
        record = await encryptSecret(normalized, deviceKey, { cryptoImpl });
      } catch {
        throw new VaultError("ENCRYPT_FAILED", "API Key 加密失败，未保存。");
      }
      record.updatedAt = now();
      const stored = storage.set(storageKey, record);
      if (stored === false) {
        throw new VaultError("STORAGE_FAILED", "API Key 密文写入本地存储失败。");
      }
      return { hasKey: true };
    }
    async function readApiKey() {
      const record = storage.get(storageKey, null);
      if (!record) {
        throw new VaultError("NO_API_KEY", "尚未保存 API Key，请先在“模型设置”中配置。");
      }
      if (!isVaultRecord(record)) {
        throw new VaultError("CORRUPT_VAULT", "已保存的 API Key 记录格式无效，请重新保存。");
      }
      let deviceKey;
      try {
        deviceKey = await keyStore.getKey();
      } catch {
        deviceKey = null;
      }
      if (!deviceKey) {
        throw new VaultError(
          "DEVICE_KEY_MISSING",
          "本机设备密钥不存在或已失效（可能清除了站点数据），请重新保存 API Key。"
        );
      }
      let plaintext;
      try {
        plaintext = await decryptSecret(record, deviceKey, { cryptoImpl });
      } catch {
        throw new VaultError(
          "DECRYPT_FAILED",
          "无法解密已保存的 API Key（密文损坏或设备密钥不匹配），请重新保存。"
        );
      }
      return plaintext;
    }
    async function deleteApiKey() {
      storage.remove(storageKey);
      try {
        await keyStore.deleteKey();
      } catch {
      }
      return { hasKey: false };
    }
    async function withApiKey(callback) {
      if (typeof callback !== "function") {
        throw new TypeError("withApiKey 需要回调函数。");
      }
      let apiKey = await readApiKey();
      try {
        return await callback(apiKey);
      } finally {
        apiKey = null;
      }
    }
    const hasKey = async () => (await getStatus()).hasKey;
    return {
      getStatus,
      hasKey,
      saveApiKey,
      readApiKey,
      deleteApiKey,
      withApiKey
    };
  }

  // src/core/idb-key-store.js
  function createIdbKeyStore(options = {}) {
    const dbName = options.dbName ?? VAULT_DB_NAME;
    const storeName = options.storeName ?? VAULT_DB_STORE;
    const keyId = options.keyId ?? VAULT_DEVICE_KEY_ID;
    const idb = options.indexedDBImpl ?? globalThis.indexedDB;
    if (!idb) {
      return {
        available: false,
        async getKey() {
          throw new Error("当前浏览器不支持 IndexedDB。");
        },
        async setKey() {
          throw new Error("当前浏览器不支持 IndexedDB。");
        },
        async deleteKey() {
        }
      };
    }
    let dbPromise = null;
    function openDb() {
      if (!dbPromise) {
        dbPromise = new Promise((resolve, reject) => {
          const request = idb.open(dbName, 1);
          request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(storeName)) {
              db.createObjectStore(storeName);
            }
          };
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error || new Error("打开本地密钥库失败。"));
          request.onblocked = () => reject(new Error("本地密钥库被其他页面占用。"));
        }).catch((error) => {
          dbPromise = null;
          throw error;
        });
      }
      return dbPromise;
    }
    async function run(mode, operation) {
      const db = await openDb();
      return new Promise((resolve, reject) => {
        let request;
        let tx;
        try {
          tx = db.transaction(storeName, mode);
          request = operation(tx.objectStore(storeName));
          tx.oncomplete = () => resolve(request?.result);
          tx.onerror = () => reject(tx.error || new Error("访问本地密钥库失败。"));
          tx.onabort = () => reject(tx.error || new Error("访问本地密钥库被中止。"));
        } catch (error) {
          reject(error);
        }
      });
    }
    return {
      available: true,
      async getKey() {
        const value = await run("readonly", (store) => store.get(keyId));
        if (!value) return null;
        if (value.type !== "secret" || value.extractable !== false) {
          throw new Error("本地设备密钥状态异常，请清除密钥后重新保存。");
        }
        return value;
      },
      async setKey(key) {
        if (!key || key.type !== "secret" || key.extractable !== false) {
          throw new Error("只能保存不可导出的 AES-GCM 设备密钥。");
        }
        await run("readwrite", (store) => store.put(key, keyId));
      },
      async deleteKey() {
        await run("readwrite", (store) => store.delete(keyId));
      }
    };
  }

  // src/core/bilibili.js
  var BiliApiError = class extends Error {
    constructor(code, message, options = {}) {
      super(message);
      this.name = "BiliApiError";
      this.code = code;
      this.httpStatus = options.httpStatus ?? null;
      this.kind = options.kind ?? "";
    }
  };
  var ERROR_HINTS = /* @__PURE__ */ new Map([
    [-101, "B 站账号未登录"],
    [-111, "CSRF 校验失败，请刷新页面或重新登录"],
    [-352, "请求被 B 站风控校验拦截"],
    [-400, "B 站拒绝了请求参数"],
    [-404, "目标不存在或已不可用"],
    [-412, "请求被 B 站风控拦截"],
    [-509, "请求过于频繁"],
    [-799, "请求过于频繁"],
    [22003, "用户位于黑名单中"],
    [22015, "B 站账号异常或操作过快"]
  ]);
  function describeBiliError(code, message) {
    const numeric = Number(code);
    const hint = ERROR_HINTS.get(numeric) || "B 站接口返回错误";
    const raw = String(message ?? "").trim();
    const detail = raw && raw !== "0" ? `；服务端信息：${raw.slice(0, 120)}` : "";
    return `${hint}（code ${Number.isFinite(numeric) ? numeric : String(code)}${detail}）`;
  }
  function parseCookieValue(cookieString, name) {
    if (typeof cookieString !== "string" || !name) return "";
    for (const part of cookieString.split(";")) {
      const trimmed = part.trim();
      const index = trimmed.indexOf("=");
      if (index <= 0) continue;
      if (trimmed.slice(0, index) !== name) continue;
      const raw = trimmed.slice(index + 1);
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
    return "";
  }
  function parseUidFromHref(href) {
    if (typeof href !== "string" || !href.trim()) return "";
    try {
      const url = new URL(href.trim(), "https://www.bilibili.com");
      if (url.hostname !== "space.bilibili.com") return "";
      const match = url.pathname.match(/^\/(\d{1,20})(?:\/|$)/);
      if (!match || /^0+$/.test(match[1])) return "";
      return match[1];
    } catch {
      return "";
    }
  }
  function normalizeUid(uid) {
    const value = typeof uid === "number" ? String(uid) : String(uid ?? "").trim();
    if (!/^\d{1,20}$/.test(value) || /^0+$/.test(value)) {
      throw new BiliApiError(-400, "UID 格式无效。");
    }
    return value;
  }
  function buildBiliRequest(kind, params = {}, csrf = "") {
    if (kind === "relation.get") {
      const uid = normalizeUid(params.uid);
      return {
        url: `${BILIBILI_API_BASE}/x/relation?fid=${encodeURIComponent(uid)}`,
        method: "GET",
        headers: { Accept: "application/json, text/plain, */*" }
      };
    }
    if (kind === "blacklist.list") {
      const page = Number(params.page);
      const pageSize = 20;
      if (!Number.isInteger(page) || page < 1 || page > 1e5) {
        throw new BiliApiError(-400, "黑名单页码无效。");
      }
      return {
        url: `${BILIBILI_API_BASE}/x/relation/blacks?re_version=0&ps=${pageSize}&pn=${page}`,
        method: "GET",
        headers: { Accept: "application/json, text/plain, */*" }
      };
    }
    if (kind === "user.card") {
      const uid = normalizeUid(params.uid);
      return {
        url: `${BILIBILI_API_BASE}/x/web-interface/card?mid=${encodeURIComponent(uid)}&photo=false`,
        method: "GET",
        headers: { Accept: "application/json, text/plain, */*" }
      };
    }
    if (kind === "relation.modify") {
      const uid = normalizeUid(params.uid);
      const act = Number(params.act);
      if (act !== 5 && act !== 6) {
        throw new BiliApiError(-400, "仅支持拉黑（act=5）与取消拉黑（act=6）。");
      }
      if (typeof csrf !== "string" || csrf.length < 4 || /[&\s]/.test(csrf)) {
        throw new BiliApiError(-111, "未登录或无法读取 CSRF 校验信息，请刷新页面后重试。");
      }
      const body = new URLSearchParams({
        fid: uid,
        act: String(act),
        re_src: "11",
        csrf
      }).toString();
      return {
        url: `${BILIBILI_API_BASE}/x/relation/modify`,
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json, text/plain, */*"
        },
        body
      };
    }
    throw new BiliApiError(-400, "不支持的 B 站请求类型。");
  }

  // src/core/executor.js
  var BiliRequestError = class extends Error {
    constructor(message, options = {}) {
      super(message);
      this.name = "BiliRequestError";
      this.kind = options.kind ?? "";
      this.code = options.code ?? "BILI_REQUEST_FAILED";
      this.httpStatus = options.httpStatus ?? null;
    }
  };
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  function secureRandomUnit(cryptoImpl = globalThis.crypto) {
    if (!cryptoImpl?.getRandomValues) return Math.random();
    const value = new Uint32Array(1);
    cryptoImpl.getRandomValues(value);
    return value[0] / 4294967296;
  }
  function randomApiDelayMs(random = secureRandomUnit) {
    const raw = Number(random());
    const unit = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 1 - Number.EPSILON) : 0;
    return API_DELAY_MIN_MS + Math.floor(unit * (API_DELAY_MAX_MS - API_DELAY_MIN_MS + 1));
  }
  function createExclusiveRunner(options = {}) {
    const locks = options.locks ?? globalThis.navigator?.locks;
    const lockName = options.lockName ?? BILIBILI_LOCK_NAME;
    if (locks && typeof locks.request === "function") {
      return (task) => locks.request(lockName, { mode: "exclusive" }, () => task());
    }
    let tail = Promise.resolve();
    return (task) => {
      const run = tail.then(task, task);
      tail = run.then(
        () => void 0,
        () => void 0
      );
      return run;
    };
  }
  function createBiliExecutor(options = {}) {
    const fetchImpl = options.fetchImpl ?? ((url, init) => {
      if (typeof fetch !== "function") throw new Error("fetch unavailable");
      return fetch(url, init);
    });
    const getCookie = options.getCookie ?? (() => typeof document !== "undefined" ? document.cookie : "");
    const runExclusive = options.runExclusive ?? createExclusiveRunner();
    const sleepFn = options.sleep ?? sleep;
    const random = options.random ?? secureRandomUnit;
    const timeoutMs = options.timeoutMs ?? BILIBILI_TIMEOUT_MS;
    const onWaitHook = options.onWait ?? null;
    async function request(kind, params = {}, hooks = {}) {
      return runExclusive(async () => {
        if (kind === "relation.modify") {
          const csrfBeforeWait = parseCookieValue(getCookie(), "bili_jct");
          if (!csrfBeforeWait) {
            throw new BiliRequestError(
              "未登录或无法读取 CSRF 校验信息，请先登录 B 站并刷新页面。",
              { kind, code: "NO_CSRF" }
            );
          }
        }
        const waitMs = randomApiDelayMs(random);
        (hooks.onWait ?? onWaitHook)?.(waitMs);
        await sleepFn(waitMs);
        let built;
        try {
          const csrf = parseCookieValue(getCookie(), "bili_jct");
          built = buildBiliRequest(kind, params, csrf);
        } catch (error) {
          if (error instanceof BiliApiError) {
            throw new BiliRequestError(describeBiliError(error.code, error.message), {
              kind,
              code: error.code
            });
          }
          throw new BiliRequestError("无法构造 B 站请求。", { kind, code: "BAD_REQUEST" });
        }
        hooks.onSend?.(built.url);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        let response;
        try {
          response = await fetchImpl(built.url, {
            method: built.method,
            credentials: "include",
            cache: "no-store",
            headers: built.headers,
            body: built.body,
            signal: controller.signal,
            referrerPolicy: "strict-origin-when-cross-origin"
          });
        } catch (error) {
          if (error?.name === "AbortError") {
            throw new BiliRequestError("B 站请求超时。操作结果可能未知，请先刷新确认。", {
              kind,
              code: "TIMEOUT"
            });
          }
          throw new BiliRequestError("无法连接 B 站接口，请检查网络。操作结果可能未知。", {
            kind,
            code: "NETWORK"
          });
        } finally {
          clearTimeout(timer);
        }
        const status = response.status;
        if (status === 412 || status === 429) {
          throw new BiliRequestError(
            `B 站触发风控或限流（HTTP ${status}）。当前任务已停止，请稍后再试。`,
            { kind, code: "HTTP_RISK", httpStatus: status }
          );
        }
        if (status < 200 || status >= 300) {
          throw new BiliRequestError(`B 站接口返回 HTTP ${status}。`, {
            kind,
            code: "HTTP_ERROR",
            httpStatus: status
          });
        }
        let text;
        try {
          text = await response.text();
        } catch {
          throw new BiliRequestError("读取 B 站响应失败。", { kind, code: "READ_FAILED" });
        }
        let json;
        try {
          json = JSON.parse(text);
        } catch {
          throw new BiliRequestError("B 站接口返回了无法解析的数据。", {
            kind,
            code: "BAD_JSON"
          });
        }
        if (!json || typeof json !== "object" || typeof json.code !== "number") {
          throw new BiliRequestError("B 站接口返回格式异常。", {
            kind,
            code: "BAD_SHAPE"
          });
        }
        return json;
      });
    }
    return { request };
  }

  // src/core/rpc.js
  var VaultRpcError = class extends Error {
    constructor(code, message) {
      super(message);
      this.name = "VaultRpcError";
      this.code = code;
    }
  };
  function createChannelToken(cryptoImpl = globalThis.crypto) {
    const bytes = new Uint8Array(24);
    if (cryptoImpl?.getRandomValues) cryptoImpl.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  }
  function isVaultBridgeLocation(locationLike = globalThis.location) {
    try {
      if (!locationLike || locationLike.hostname !== VAULT_HOST) return false;
      if (locationLike.pathname !== VAULT_PATH) return false;
      const params = new URLSearchParams(locationLike.search || "");
      if (params.get(VAULT_QUERY_FLAG) !== VAULT_PARAM_VALUE) return false;
      return typeof locationLike.hash === "string" && locationLike.hash.length > 1;
    } catch {
      return false;
    }
  }
  function isAllowedParentOrigin(origin) {
    return origin !== VAULT_ORIGIN && SUPPORTED_PARENT_ORIGINS.includes(origin);
  }
  function createVaultFrameClient(options = {}) {
    const doc = options.doc ?? globalThis.document;
    const win = options.win ?? globalThis.window;
    const defaultTimeout = options.timeoutMs ?? VAULT_RPC_TIMEOUT_MS;
    const readyTimeoutMs = options.readyTimeoutMs ?? VAULT_READY_TIMEOUT_MS;
    const cryptoImpl = options.cryptoImpl ?? globalThis.crypto;
    const token = createChannelToken(cryptoImpl);
    const pending = /* @__PURE__ */ new Map();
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
      if (data.type === "ready") {
        markReady();
        return;
      }
      if (data.type === "event") {
        const waiter = pending.get(data.id);
        if (waiter && typeof waiter.onEvent === "function") waiter.onEvent(data);
        return;
      }
      if (data.type === "response") {
        const waiter = pending.get(data.id);
        if (!waiter) return;
        pending.delete(data.id);
        clearTimeout(waiter.timer);
        if (data.ok) waiter.resolve(data.result);
        else {
          waiter.reject(
            new VaultRpcError(
              String(data.error?.code || "RPC_ERROR"),
              String(data.error?.message || "安全存储组件返回错误。").slice(0, 400)
            )
          );
        }
      }
    }
    function sendPing() {
      if (ready || destroyed || !iframe?.contentWindow) return;
      try {
        iframe.contentWindow.postMessage(
          { channel: VAULT_CHANNEL, token, type: "ping" },
          VAULT_ORIGIN
        );
      } catch {
      }
    }
    function ensureMounted() {
      if (host) return;
      const parent = doc.documentElement || doc.body;
      if (!parent) throw new VaultRpcError("VAULT_NOT_READY", "页面尚未准备好。");
      host = doc.createElement("div");
      host.setAttribute("data-bb-vault-host", "");
      Object.assign(host.style, {
        position: "fixed",
        left: "-9999px",
        top: "-9999px",
        width: "0",
        height: "0",
        overflow: "hidden",
        pointerEvents: "none",
        opacity: "0"
      });
      const shadow = host.attachShadow({ mode: "closed" });
      iframe = doc.createElement("iframe");
      iframe.setAttribute("aria-hidden", "true");
      iframe.setAttribute("tabindex", "-1");
      iframe.title = "Bilibili 黑名单安全存储";
      iframe.src = `${VAULT_FRAME_URL}#${token}`;
      Object.assign(iframe.style, { border: "0", width: "0", height: "0" });
      shadow.appendChild(iframe);
      parent.appendChild(host);
      win.addEventListener("message", onMessage);
    }
    function ensureReady() {
      if (destroyed) {
        return Promise.reject(new VaultRpcError("VAULT_DESTROYED", "安全存储组件已关闭。"));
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
                "VAULT_READY_TIMEOUT",
                "安全存储组件加载超时，请刷新页面后重试（首次加载可能需要几秒钟）。"
              )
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
        throw new VaultRpcError("VAULT_DESTROYED", "安全存储组件已关闭。");
      }
      const id = String(++sequence);
      let timeoutMs = requestOptions.timeoutMs ?? defaultTimeout;
      if (action === "llm.analyze") timeoutMs = requestOptions.timeoutMs ?? LLM_TIMEOUT_MS + 15e3;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new VaultRpcError("RPC_TIMEOUT", "安全存储组件响应超时，请稍后再试。"));
        }, timeoutMs);
        pending.set(id, {
          resolve,
          reject,
          onEvent: requestOptions.onEvent,
          timer
        });
        try {
          iframe.contentWindow.postMessage(
            {
              channel: VAULT_CHANNEL,
              token,
              type: "request",
              id,
              action,
              payload
            },
            VAULT_ORIGIN
          );
        } catch {
          clearTimeout(timer);
          pending.delete(id);
          reject(new VaultRpcError("RPC_SEND_FAILED", "无法连接安全存储组件。"));
        }
      });
    }
    function destroy() {
      destroyed = true;
      clearPing();
      win.removeEventListener("message", onMessage);
      for (const waiter of pending.values()) {
        clearTimeout(waiter.timer);
        waiter.reject(new VaultRpcError("VAULT_DESTROYED", "安全存储组件已关闭。"));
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
      }
    };
  }
  function installVaultFrameHandler(options = {}) {
    const win = options.win ?? globalThis.window;
    const doc = options.doc ?? globalThis.document;
    const locationLike = options.location ?? win.location;
    const handleRequest = options.handleRequest;
    const token = typeof locationLike.hash === "string" ? locationLike.hash.slice(1) : "";
    if (!token || typeof handleRequest !== "function") {
      return { installed: false, uninstall() {
      } };
    }
    let inferredParentOrigin = "";
    try {
      if (doc.referrer) {
        const candidate = new URL(doc.referrer).origin;
        if (isAllowedParentOrigin(candidate)) inferredParentOrigin = candidate;
      }
    } catch {
      inferredParentOrigin = "";
    }
    function postToParent(message, targetOrigin) {
      if (!targetOrigin || win.parent === win) return;
      try {
        win.parent.postMessage(message, targetOrigin);
      } catch {
      }
    }
    function sendReady() {
      if (inferredParentOrigin) {
        postToParent({ channel: VAULT_CHANNEL, token, type: "ready" }, inferredParentOrigin);
      }
    }
    async function onMessage(event) {
      if (win.parent === win) return;
      if (!event || !isAllowedParentOrigin(event.origin)) return;
      if (event.source !== win.parent) return;
      const data = event.data;
      if (!data || data.channel !== VAULT_CHANNEL || data.token !== token) return;
      const targetOrigin = event.origin;
      if (data.type === "ping") {
        inferredParentOrigin = targetOrigin;
        sendReady();
        return;
      }
      if (data.type !== "request" || typeof data.id !== "string") return;
      inferredParentOrigin = targetOrigin;
      const id = data.id;
      const emit = (eventName, eventData = {}) => {
        postToParent(
          {
            channel: VAULT_CHANNEL,
            token,
            type: "event",
            id,
            event: eventName,
            ...eventData && typeof eventData === "object" ? eventData : {}
          },
          targetOrigin
        );
      };
      let response;
      try {
        const result = await handleRequest(
          String(data.action || ""),
          data.payload && typeof data.payload === "object" ? data.payload : {},
          { emit }
        );
        response = {
          channel: VAULT_CHANNEL,
          token,
          type: "response",
          id,
          ok: true,
          result: result === void 0 ? null : result
        };
      } catch (error) {
        response = {
          channel: VAULT_CHANNEL,
          token,
          type: "response",
          id,
          ok: false,
          error: {
            code: String(error?.code || "ERROR").slice(0, 80),
            message: String(error?.message || "操作失败。").replace(/\s+/g, " ").slice(0, 400)
          }
        };
      }
      postToParent(response, targetOrigin);
    }
    win.addEventListener("message", onMessage);
    sendReady();
    return {
      installed: true,
      uninstall() {
        win.removeEventListener("message", onMessage);
      }
    };
  }

  // src/core/vault-service.js
  function createVaultService(deps = {}) {
    const vault = deps.vault;
    const storage = deps.storage;
    const executor = deps.executor;
    const llmService = deps.llmService ?? null;
    if (!vault || !storage || !executor) {
      throw new Error("createVaultService 缺少必要依赖。");
    }
    async function handle(action, payload = {}, hooks = {}) {
      if (action === "vault.status") {
        return vault.getStatus();
      }
      if (action === "vault.saveKey") {
        if (!payload || typeof payload.apiKey !== "string") {
          throw new VaultError("INVALID_API_KEY", "请输入 API Key。");
        }
        return vault.saveApiKey(payload.apiKey);
      }
      if (action === "vault.deleteKey") {
        return vault.deleteApiKey();
      }
      if (action === "bili.request") {
        const kind = typeof payload.kind === "string" ? payload.kind : "";
        const params = payload.params && typeof payload.params === "object" ? payload.params : {};
        return executor.request(kind, params, {
          onWait(waitMs) {
            hooks.emit?.("waiting", { waitMs });
          },
          onSend() {
            hooks.emit?.("sending");
          }
        });
      }
      if (action === "llm.analyze") {
        if (!llmService) {
          throw new VaultError("LLM_UNAVAILABLE", "LLM 服务尚未配置。");
        }
        return llmService.analyze(payload, hooks);
      }
      throw new VaultError("UNKNOWN_ACTION", "不支持的操作。");
    }
    return { handle };
  }
  function createSecureService(options = {}) {
    const localHandler = options.localHandler ?? null;
    const rpcClient = options.rpcClient ?? null;
    if (!localHandler && !rpcClient) throw new Error("需要 localHandler 或 rpcClient。");
    async function call(action, payload = {}, callOptions = {}) {
      if (localHandler) {
        return localHandler.handle(action, payload, {
          emit(eventName, data = {}) {
            if (eventName === "waiting") callOptions.onWait?.(data.waitMs);
            else if (eventName === "sending") callOptions.onSend?.();
          }
        });
      }
      return rpcClient.request(action, payload, {
        timeoutMs: callOptions.timeoutMs,
        onEvent(event) {
          if (event.event === "waiting") callOptions.onWait?.(event.waitMs);
          else if (event.event === "sending") callOptions.onSend?.();
        }
      });
    }
    return { call };
  }

  // src/core/state.js
  var MAX_KNOWN_BLOCKED = 5e3;
  function loadKnownBlocked(storage) {
    const raw = storage.get(STORAGE_KEYS.KNOWN_BLOCKED, null);
    const uids = Array.isArray(raw?.uids) ? raw.uids.filter((uid) => /^\d{1,20}$/.test(String(uid))) : [];
    return new Set(uids.map(String));
  }
  function persistKnownBlocked(storage, set) {
    const uids = Array.from(set).slice(-MAX_KNOWN_BLOCKED);
    storage.set(STORAGE_KEYS.KNOWN_BLOCKED, { version: 1, uids, updatedAt: (/* @__PURE__ */ new Date()).toISOString() });
  }
  function rememberBlocked(storage, uid) {
    const set = loadKnownBlocked(storage);
    set.add(String(uid));
    persistKnownBlocked(storage, set);
    return set;
  }

  // src/core/routes.js
  function getPageKind(locationLike = globalThis.location) {
    try {
      const host = locationLike.hostname;
      const path = locationLike.pathname || "/";
      if (host === "www.bilibili.com" && (path === "/" || path === "/index.html")) {
        return "home";
      }
      if (host === "search.bilibili.com") return "search";
      if (host === "account.bilibili.com" && path.startsWith("/account/blacklist")) {
        return "account";
      }
    } catch {
      return "";
    }
    return "";
  }
  function isMainPageKind(kind) {
    return kind === "home" || kind === "search" || kind === "account";
  }

  // src/ui/dom.js
  var BOOLEAN_PROPS = /* @__PURE__ */ new Set([
    "disabled",
    "checked",
    "selected",
    "hidden",
    "autofocus",
    "readOnly",
    "required",
    "multiple"
  ]);
  function appendChild(parent, child) {
    if (child === null || child === void 0 || child === false) return;
    if (Array.isArray(child)) {
      for (const item of child) appendChild(parent, item);
      return;
    }
    if (child instanceof Node) {
      parent.appendChild(child);
      return;
    }
    parent.appendChild(document.createTextNode(String(child)));
  }
  function h(tag, props = null, ...children) {
    const element = document.createElement(tag);
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        if (value === void 0 || value === null || value === false) continue;
        if (key === "class") {
          element.className = value;
        } else if (key === "text") {
          element.textContent = String(value);
        } else if (key === "dataset") {
          for (const [dataKey, dataValue] of Object.entries(value)) {
            if (dataValue !== void 0 && dataValue !== null) {
              element.dataset[dataKey] = String(dataValue);
            }
          }
        } else if (key === "style" && typeof value === "object") {
          Object.assign(element.style, value);
        } else if (key === "on") {
          for (const [eventName, listener] of Object.entries(value)) {
            if (typeof listener === "function") element.addEventListener(eventName, listener);
          }
        } else if (key === "ref" && typeof value === "function") {
          value(element);
        } else if (key === "value") {
          element.value = String(value);
        } else if (BOOLEAN_PROPS.has(key)) {
          if (value === true) {
            element[key] = true;
            if (key === "autofocus" || key === "readOnly" || key === "required" || key === "multiple") {
              element.setAttribute(key.toLowerCase(), "");
            }
          }
        } else if (key in element && typeof value !== "string") {
          try {
            element[key] = value;
          } catch {
            element.setAttribute(key, String(value));
          }
        } else if (value === true) {
          element.setAttribute(key, "");
        } else {
          element.setAttribute(key, String(value));
        }
      }
    }
    appendChild(element, children);
    return element;
  }
  function append(parent, ...children) {
    for (const child of children) appendChild(parent, child);
    return parent;
  }
  function replaceChildren(parent, ...children) {
    parent.replaceChildren();
    append(parent, ...children);
    return parent;
  }
  function button(label, options = {}) {
    const {
      kind = "ghost",
      type = "button",
      onClick,
      disabled = false,
      autofocus = false,
      className = "",
      title = "",
      ...rest
    } = options;
    const attrs = {
      type,
      class: `bb-btn bb-btn--${kind}${className ? ` ${className}` : ""}`,
      disabled,
      autofocus: autofocus || void 0,
      title: title || void 0,
      ...rest
    };
    if (onClick) attrs.on = { click: onClick };
    return h("button", attrs, label);
  }
  function errorText(error, fallback = "操作失败，请稍后再试。") {
    const message = String(error?.message || error || "").trim();
    return message ? message.slice(0, 500) : fallback;
  }
  function debounce(fn, delayMs) {
    let timer = null;
    return (...args) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        fn(...args);
      }, delayMs);
    };
  }

  // src/ui/modal.js
  function toNode(content) {
    if (content instanceof Node) return content;
    if (Array.isArray(content)) {
      const fragment = document.createDocumentFragment();
      for (const item of content) {
        if (item instanceof Node) fragment.appendChild(item);
        else if (item !== null && item !== void 0) {
          fragment.appendChild(document.createTextNode(String(item)));
        }
      }
      return fragment;
    }
    if (content === null || content === void 0) return document.createDocumentFragment();
    return document.createTextNode(String(content));
  }
  function createModalController(shadowRoot, doc = document) {
    const titleId = `bb-modal-title-${Math.random().toString(36).slice(2)}`;
    const titleEl = h("h2", { class: "bb-modal__title", id: titleId });
    const closeBtn = h("button", {
      class: "bb-icon-btn bb-modal__close",
      type: "button",
      "aria-label": "关闭对话框",
      title: "关闭"
    }, "×");
    const bodyEl = h("div", { class: "bb-modal__body" });
    const footerEl = h("div", { class: "bb-modal__footer" });
    const panelEl = h(
      "section",
      { class: "bb-modal", role: "dialog", "aria-modal": "true", "aria-labelledby": titleId },
      h("header", { class: "bb-modal__header" }, titleEl, closeBtn),
      bodyEl,
      footerEl
    );
    const backdropEl = h("div", { class: "bb-modal-backdrop", "aria-hidden": "true" });
    const rootEl = h("div", { class: "bb-modal-root", hidden: true }, backdropEl, panelEl);
    shadowRoot.appendChild(rootEl);
    let current = null;
    let lastFocused = null;
    function focusableElements() {
      return Array.from(
        panelEl.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => !element.hidden && element.getClientRects().length > 0);
    }
    function onKeydown(event) {
      if (!current) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (current.dismissible) current.close();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = focusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!panelEl.contains(doc.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && doc.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    doc.addEventListener("keydown", onKeydown, true);
    function open(options = {}) {
      if (current) current.close(true);
      const {
        title = "请确认",
        content = null,
        buttons = [],
        dismissible = true,
        onClose = null,
        wide = false
      } = options;
      lastFocused = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
      const controller = {
        dismissible,
        onClose,
        rootEl,
        panelEl,
        bodyEl,
        footerEl,
        setTitle(nextTitle) {
          titleEl.textContent = String(nextTitle);
        },
        setContent(nextContent) {
          replaceChildren(bodyEl, toNode(nextContent));
        },
        setButtons(nextButtons) {
          replaceChildren(footerEl, ...nextButtons);
        },
        setDismissible(nextDismissible) {
          controller.dismissible = Boolean(nextDismissible);
          closeBtn.hidden = !controller.dismissible;
        },
        close(silent = false) {
          if (current !== controller) return;
          const closeInfo = controller;
          current = null;
          rootEl.hidden = true;
          panelEl.classList.remove("bb-modal--wide");
          replaceChildren(bodyEl);
          replaceChildren(footerEl);
          closeBtn.onclick = null;
          if (lastFocused && lastFocused.isConnected) {
            try {
              lastFocused.focus({ preventScroll: true });
            } catch {
            }
          }
          if (!silent && typeof closeInfo.onClose === "function") closeInfo.onClose();
        }
      };
      current = controller;
      titleEl.textContent = title;
      panelEl.classList.toggle("bb-modal--wide", Boolean(wide));
      closeBtn.hidden = !dismissible;
      controller.setContent(content);
      controller.setButtons(buttons);
      rootEl.hidden = false;
      closeBtn.onclick = () => {
        if (current === controller && controller.dismissible) controller.close();
      };
      backdropEl.onclick = () => {
        if (current === controller && controller.dismissible) controller.close();
      };
      const preferred = panelEl.querySelector('[data-bb-autofocus="true"]') || footerEl.querySelector(".bb-btn--ghost:not([disabled])") || focusableElements()[0] || closeBtn;
      setTimeout(() => {
        if (current === controller && preferred && typeof preferred.focus === "function") {
          try {
            preferred.focus({ preventScroll: true });
          } catch {
            preferred.focus();
          }
        }
      }, 0);
      return controller;
    }
    return {
      open,
      close() {
        if (current) current.close();
      },
      get isOpen() {
        return Boolean(current);
      }
    };
  }

  // src/ui/toast.js
  function createToastController(shadowRoot) {
    const layer = h("div", {
      class: "bb-toasts",
      role: "status",
      "aria-live": "polite",
      "aria-atomic": "false"
    });
    shadowRoot.appendChild(layer);
    function show(message, options = {}) {
      const type = options.type || "info";
      const duration = Math.max(1500, Number(options.duration) || 3800);
      const item = h("div", { class: `bb-toast bb-toast--${type}` }, String(message));
      layer.appendChild(item);
      while (layer.childElementCount > 4) layer.firstElementChild?.remove();
      const timer = setTimeout(() => {
        item.classList.add("is-leaving");
        setTimeout(() => item.remove(), 180);
      }, duration);
      item.addEventListener("click", () => {
        clearTimeout(timer);
        item.remove();
      });
      return {
        close() {
          clearTimeout(timer);
          item.remove();
        },
        element: item
      };
    }
    return { show, layer };
  }

  // src/ui/shell.js
  var PANEL_TABS = Object.freeze([
    { id: "ai", label: "AI 分析" },
    { id: "keywords", label: "关键词" },
    { id: "cleanup", label: "整理黑名单" },
    { id: "settings", label: "模型设置" }
  ]);
  function createAppShell(shadowRoot, options = {}) {
    const doc = options.doc ?? shadowRoot.ownerDocument ?? document;
    const listeners = [];
    let activeTab = "ai";
    const titleId = "bb-panel-title";
    const panel = h("section", {
      class: "bb-panel",
      role: "dialog",
      "aria-modal": "false",
      "aria-labelledby": titleId,
      hidden: true
    });
    const closeBtn = h("button", {
      class: "bb-icon-btn",
      type: "button",
      "aria-label": "关闭黑名单工具面板",
      title: "关闭",
      on: { click: () => close() }
    }, "×");
    const header = h(
      "header",
      { class: "bb-panel__header" },
      h(
        "div",
        { class: "bb-panel__heading" },
        h("h2", { class: "bb-panel__title", id: titleId }, "Bilibili 黑名单工具"),
        h("div", { class: "bb-panel__subtitle" }, "本地加密 · 所有拉黑与清理都会先确认")
      ),
      closeBtn
    );
    const tablist = h("div", {
      class: "bb-tabs",
      role: "tablist",
      "aria-label": "黑名单工具页签"
    });
    const body = h("div", { class: "bb-panel__body" });
    const panes = {};
    const tabButtons = /* @__PURE__ */ new Map();
    for (const tab of PANEL_TABS) {
      const tabButton = h("button", {
        class: "bb-tab",
        type: "button",
        role: "tab",
        id: `bb-tab-${tab.id}`,
        "aria-controls": `bb-pane-${tab.id}`,
        "aria-selected": tab.id === activeTab ? "true" : "false",
        tabindex: tab.id === activeTab ? "0" : "-1",
        text: tab.label
      });
      tabButton.addEventListener("click", () => select(tab.id));
      tabButton.addEventListener("keydown", (event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const index = PANEL_TABS.findIndex((item) => item.id === tab.id);
        const delta = event.key === "ArrowRight" ? 1 : -1;
        const next = PANEL_TABS[(index + delta + PANEL_TABS.length) % PANEL_TABS.length];
        select(next.id);
        tabButtons.get(next.id)?.focus();
      });
      tabButtons.set(tab.id, tabButton);
      tablist.appendChild(tabButton);
      const pane = h("section", {
        class: "bb-tabpane",
        role: "tabpanel",
        id: `bb-pane-${tab.id}`,
        "aria-labelledby": `bb-tab-${tab.id}`,
        hidden: tab.id !== activeTab
      });
      panes[tab.id] = pane;
      body.appendChild(pane);
    }
    panel.append(header, tablist, body);
    const fab = h("button", {
      class: "bb-fab",
      type: "button",
      "aria-label": "打开 Bilibili 黑名单工具",
      "aria-controls": "bb-blacklist-panel",
      "aria-expanded": "false"
    }, h("span", { class: "bb-fab__dot", "aria-hidden": "true" }), "黑名单工具");
    panel.id = "bb-blacklist-panel";
    function emitTabChange() {
      for (const listener of listeners) {
        try {
          listener(activeTab);
        } catch (error) {
          console.warn("[Bilibili 黑名单] 页签切换回调失败：", error?.name || "Error");
        }
      }
    }
    function select(tabId) {
      if (!panes[tabId]) return;
      activeTab = tabId;
      for (const [id, button2] of tabButtons) {
        const selected = id === tabId;
        button2.setAttribute("aria-selected", selected ? "true" : "false");
        button2.tabIndex = selected ? 0 : -1;
        panes[id].hidden = !selected;
      }
      emitTabChange();
    }
    function open(tabId) {
      panel.hidden = false;
      fab.setAttribute("aria-expanded", "true");
      if (tabId) select(tabId);
      else emitTabChange();
    }
    function close() {
      panel.hidden = true;
      fab.setAttribute("aria-expanded", "false");
    }
    function toggle() {
      if (panel.hidden) open();
      else close();
    }
    fab.addEventListener("click", toggle);
    doc.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden && !event.defaultPrevented) close();
    });
    shadowRoot.append(fab, panel);
    return {
      fab,
      panel,
      body,
      panes,
      tabButtons,
      select,
      open,
      close,
      toggle,
      onTabChange(listener) {
        if (typeof listener === "function") listeners.push(listener);
      },
      get activeTab() {
        return activeTab;
      },
      get isOpen() {
        return !panel.hidden;
      }
    };
  }

  // src/core/llm-protocols.js
  var LLMProtocolError = class extends Error {
    constructor(code, message) {
      super(message);
      this.name = "LLMProtocolError";
      this.code = code;
    }
  };
  function trimTrailingSlashes(pathname) {
    if (!pathname || pathname === "/") return "";
    return pathname.replace(/\/+$/, "");
  }
  function buildEndpoint(protocol, baseUrl) {
    if (!PROTOCOLS.includes(protocol)) {
      throw new LLMProtocolError("INVALID_PROTOCOL", "不支持的 LLM 协议。");
    }
    let url;
    try {
      url = new URL(String(baseUrl).trim());
    } catch {
      throw new LLMProtocolError("INVALID_URL", "Base URL 不是有效的网址。");
    }
    const path = trimTrailingSlashes(url.pathname);
    let nextPath = path;
    if (protocol === "openai-chat" || protocol === "openai-responses") {
      const suffix = protocol === "openai-chat" ? "/chat/completions" : "/responses";
      if (!path) nextPath = `/v1${suffix}`;
      else if (path.endsWith(suffix)) nextPath = path;
      else if (path.endsWith("/v1")) nextPath = `${path}${suffix}`;
      else nextPath = `${path}${suffix}`;
    } else {
      if (!path) nextPath = "/v1/messages";
      else if (path.endsWith("/messages")) nextPath = path;
      else if (path.endsWith("/v1")) nextPath = `${path}/messages`;
      else nextPath = `${path}/messages`;
    }
    url.pathname = nextPath;
    url.hash = "";
    return url.toString();
  }

  // src/core/settings.js
  var LOOPBACK_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
  var MAX_URL_LENGTH = 2048;
  var MAX_MODEL_LENGTH = 200;
  function validateBaseUrl(rawUrl) {
    if (typeof rawUrl !== "string") return { ok: false, error: "Base URL 必须是文本。" };
    const value = rawUrl.trim();
    if (!value) return { ok: false, error: "请填写 Base URL。" };
    if (value.length > MAX_URL_LENGTH) return { ok: false, error: "Base URL 过长。" };
    let url;
    try {
      url = new URL(value);
    } catch {
      return { ok: false, error: "Base URL 不是有效的网址。" };
    }
    if (url.username || url.password) {
      return { ok: false, error: "Base URL 中不能包含用户名或密码。" };
    }
    if (url.hash) {
      return { ok: false, error: "Base URL 不能包含 # 片段。" };
    }
    if (url.protocol === "http:") {
      if (!LOOPBACK_HOSTS.has(url.hostname)) {
        return { ok: false, error: "仅允许 HTTPS 地址；本机 localhost / 127.0.0.1 可使用 HTTP。" };
      }
    } else if (url.protocol !== "https:") {
      return { ok: false, error: "仅支持 HTTPS 或本机 HTTP 地址。" };
    }
    return { ok: true, value };
  }
  function validateSettings(input) {
    const errors = [];
    const source = input && typeof input === "object" ? input : {};
    const protocol = PROTOCOLS.includes(source.protocol) ? source.protocol : "";
    if (!protocol) errors.push("请选择支持的 LLM 协议。");
    const baseCheck = validateBaseUrl(source.baseUrl);
    if (!baseCheck.ok) errors.push(baseCheck.error);
    const model = typeof source.model === "string" ? source.model.trim() : "";
    if (!model) errors.push("请填写模型 ID。");
    else if (model.length > MAX_MODEL_LENGTH) errors.push("模型 ID 过长。");
    else if (/[\u0000-\u001f\u007f]/.test(model)) errors.push("模型 ID 包含非法控制字符。");
    const effort = EFFORT_VALUES.includes(source.effort) ? source.effort : "";
    if (!effort) errors.push("请选择有效的思考强度。");
    if (errors.length) return { ok: false, errors, value: null };
    let endpoint = "";
    try {
      endpoint = buildEndpoint(protocol, baseCheck.value);
    } catch (error) {
      if (error instanceof LLMProtocolError) errors.push(error.message);
      else errors.push("无法生成请求地址。");
    }
    if (errors.length) return { ok: false, errors, value: null };
    return {
      ok: true,
      errors: [],
      value: {
        version: 1,
        protocol,
        baseUrl: baseCheck.value,
        model,
        effort,
        endpoint
      }
    };
  }
  function endpointPreview(protocol, baseUrl) {
    try {
      return buildEndpoint(protocol, baseUrl);
    } catch {
      return "";
    }
  }
  function loadSettings(storage) {
    const saved = storage.get(STORAGE_KEYS.SETTINGS, null);
    if (!saved) {
      const settings2 = defaultSettings();
      return { settings: settings2, valid: false, errors: [] };
    }
    const checked = validateSettings(saved);
    if (!checked.ok) {
      return {
        settings: { ...defaultSettings(), ...saved },
        valid: false,
        errors: checked.errors
      };
    }
    const { endpoint: _endpoint, ...settings } = checked.value;
    return { settings, valid: true, errors: [] };
  }
  function saveSettings(storage, input) {
    const checked = validateSettings(input);
    if (!checked.ok) return checked;
    const { endpoint: _endpoint, ...settings } = checked.value;
    const stored = storage.set(STORAGE_KEYS.SETTINGS, settings);
    if (stored === false) {
      return { ok: false, errors: ["写入本地设置失败。"], value: null };
    }
    return { ok: true, errors: [], value: checked.value };
  }

  // src/ui/settings-view.js
  function createField(id, labelText, control, hintText) {
    return h(
      "div",
      { class: "bb-field" },
      h("label", { class: "bb-label", for: id }, labelText),
      control,
      hintText ? h("p", { class: "bb-hint", text: hintText }) : null
    );
  }
  function createSettingsView(options) {
    const { storage, service, modals, toast, onChanged } = options;
    let loadedProtocol = "openai-chat";
    let vaultStatus = "unknown";
    let savingKey = false;
    const protocolSelect = h("select", {
      class: "bb-select",
      id: "bb-setting-protocol",
      "aria-label": "LLM 协议"
    });
    for (const protocol of PROTOCOLS) {
      protocolSelect.appendChild(
        h("option", { value: protocol, text: PROTOCOL_META[protocol].label })
      );
    }
    const baseUrlInput = h("input", {
      class: "bb-input",
      id: "bb-setting-base-url",
      type: "url",
      inputmode: "url",
      autocomplete: "off",
      spellcheck: "false",
      placeholder: "https://api.openai.com/v1"
    });
    const endpointEl = h("div", { class: "bb-code-line", id: "bb-setting-endpoint" });
    const endpointWrap = h(
      "div",
      { class: "bb-field" },
      h("span", { class: "bb-label" }, "最终请求地址预览"),
      endpointEl
    );
    const protocolHint = h("p", {
      class: "bb-hint",
      text: PROTOCOL_META["openai-chat"].endpointHint
    });
    const protocolField = createField(
      "bb-setting-protocol",
      "协议",
      protocolSelect,
      null
    );
    protocolField.appendChild(protocolHint);
    const modelInput = h("input", {
      class: "bb-input",
      id: "bb-setting-model",
      type: "text",
      autocomplete: "off",
      spellcheck: "false",
      placeholder: "由你的服务商提供，例如 gpt-5.2"
    });
    const effortSelect = h("select", {
      class: "bb-select",
      id: "bb-setting-effort",
      "aria-label": "思考强度"
    });
    for (const item of EFFORT_LEVELS) {
      effortSelect.appendChild(h("option", { value: item.value, text: item.label }));
    }
    const settingsMessage = h("p", { class: "bb-hint", role: "status" });
    const saveSettingsBtn = button("保存模型设置", { kind: "primary" });
    const vaultStatusEl = h("p", { class: "bb-hint", role: "status" });
    const keyInput = h("input", {
      class: "bb-input",
      id: "bb-setting-api-key",
      type: "password",
      autocomplete: "new-password",
      autocapitalize: "off",
      spellcheck: "false",
      placeholder: "输入新的 API Key 以加密保存或替换"
    });
    const saveKeyBtn = button("加密保存 Key", { kind: "primary" });
    const deleteKeyBtn = button("清除已保存的 Key", { kind: "ghost" });
    const keyMessage = h("p", { class: "bb-hint", role: "status" });
    const root = h(
      "div",
      { class: "bb-settings" },
      h(
        "div",
        { class: "bb-card" },
        h("h3", { class: "bb-section-title" }, "模型与请求地址"),
        protocolField,
        createField("bb-setting-base-url", "Base URL / 自定义 host", baseUrlInput, null),
        endpointWrap,
        createField("bb-setting-model", "模型 ID", modelInput, "使用服务商提供的准确模型 ID；文本原样发送。"),
        createField("bb-setting-effort", "思考强度", effortSelect, "“不指定”不会发送思考参数；低 / 中 / 高按协议映射到 reasoning_effort、reasoning.effort 或 output_config.effort。"),
        h("div", { class: "bb-row bb-row--between" }, saveSettingsBtn, settingsMessage)
      ),
      h(
        "div",
        { class: "bb-card" },
        h("h3", { class: "bb-section-title" }, "API Key（加密保存，自动解锁）"),
        vaultStatusEl,
        createField(
          "bb-setting-api-key",
          "API Key",
          keyInput,
          "留空表示保持现有 Key 不变。保存后输入框会立即清空，Key 不会写入日志或出现在错误信息中。"
        ),
        h("div", { class: "bb-toolbar" }, saveKeyBtn, deleteKeyBtn),
        keyMessage
      ),
      h(
        "div",
        { class: "bb-note" },
        "安全说明：API Key 使用 AES-256-GCM 加密后保存在 ScriptCat 存储；设备密钥是保存在本机 www.bilibili.com IndexedDB 中、不可导出的 WebCrypto 密钥。自动解锁可避免每次输入主密码，但不能防御已控制浏览器、扩展或 B 站同源脚本执行环境的攻击者。"
      )
    );
    function updateProtocolHint() {
      const meta = PROTOCOL_META[protocolSelect.value] || PROTOCOL_META["openai-chat"];
      protocolHint.textContent = meta.endpointHint;
    }
    function updateEndpointPreview() {
      const baseUrl = baseUrlInput.value.trim();
      const baseCheck = validateBaseUrl(baseUrl);
      if (!baseCheck.ok) {
        endpointEl.textContent = baseCheck.error;
        return;
      }
      const endpoint = endpointPreview(protocolSelect.value, baseUrl);
      endpointEl.textContent = endpoint ? `最终请求地址：${endpoint}` : "当前协议与 Base URL 无法组成有效地址。";
    }
    function setSettingsMessage(message, kind = "hint") {
      settingsMessage.textContent = message || "";
      settingsMessage.className = kind === "error" ? "bb-error-text" : kind === "success" ? "bb-success-text" : "bb-hint";
    }
    function setKeyMessage(message, kind = "hint") {
      keyMessage.textContent = message || "";
      keyMessage.className = kind === "error" ? "bb-error-text" : kind === "success" ? "bb-success-text" : "bb-hint";
    }
    function showVaultStatus(status) {
      vaultStatus = status;
      if (status === "ready") {
        vaultStatusEl.textContent = "状态：已加密保存 API Key，可自动解锁。";
        vaultStatusEl.className = "bb-success-text";
        deleteKeyBtn.disabled = false;
      } else if (status === "empty") {
        vaultStatusEl.textContent = "状态：尚未保存 API Key。";
        vaultStatusEl.className = "bb-hint";
        deleteKeyBtn.disabled = true;
      } else if (status === "missing-device-key") {
        vaultStatusEl.textContent = "状态：密文存在，但本机设备密钥已失效，请重新保存 API Key。";
        vaultStatusEl.className = "bb-error-text";
        deleteKeyBtn.disabled = false;
      } else if (status === "corrupt") {
        vaultStatusEl.textContent = "状态：已保存的密文格式异常，请清除后重新保存 API Key。";
        vaultStatusEl.className = "bb-error-text";
        deleteKeyBtn.disabled = false;
      } else {
        vaultStatusEl.textContent = "状态：正在检查安全存储…";
        vaultStatusEl.className = "bb-hint";
        deleteKeyBtn.disabled = true;
      }
    }
    function refreshFromStorage() {
      const loaded = loadSettings(storage);
      const settings = loaded.settings;
      protocolSelect.value = PROTOCOLS.includes(settings.protocol) ? settings.protocol : "openai-chat";
      baseUrlInput.value = settings.baseUrl || PROTOCOL_META[protocolSelect.value].defaultBaseUrl;
      modelInput.value = settings.model || "";
      effortSelect.value = EFFORT_LEVELS.some((item) => item.value === settings.effort) ? settings.effort : "off";
      loadedProtocol = protocolSelect.value;
      updateProtocolHint();
      updateEndpointPreview();
      if (loaded.errors?.length && loaded.errors.length > 0) {
        setSettingsMessage(`已保存的配置需要修正：${loaded.errors.join("；")}`, "error");
      }
    }
    async function refreshVaultStatus() {
      showVaultStatus("unknown");
      try {
        const status = await service.call("vault.status");
        showVaultStatus(status?.status || "corrupt");
      } catch (error) {
        vaultStatus = "error";
        vaultStatusEl.textContent = `无法访问安全存储：${errorText(error)}`;
        vaultStatusEl.className = "bb-error-text";
        deleteKeyBtn.disabled = true;
      }
    }
    protocolSelect.addEventListener("change", () => {
      const oldDefault = PROTOCOL_META[loadedProtocol]?.defaultBaseUrl?.replace(/\/+$/, "") || "";
      const current = baseUrlInput.value.trim().replace(/\/+$/, "");
      const nextProtocol = protocolSelect.value;
      if (!current || current === oldDefault) {
        baseUrlInput.value = PROTOCOL_META[nextProtocol]?.defaultBaseUrl || "";
      }
      loadedProtocol = nextProtocol;
      updateProtocolHint();
      updateEndpointPreview();
      setSettingsMessage("");
    });
    baseUrlInput.addEventListener("input", () => {
      updateEndpointPreview();
      setSettingsMessage("");
    });
    saveSettingsBtn.addEventListener("click", () => {
      const result = saveSettings(storage, {
        version: 1,
        protocol: protocolSelect.value,
        baseUrl: baseUrlInput.value,
        model: modelInput.value,
        effort: effortSelect.value
      });
      if (!result.ok) {
        setSettingsMessage(result.errors.join("；"), "error");
        return;
      }
      updateEndpointPreview();
      setSettingsMessage("模型设置已保存。", "success");
      toast.show("模型设置已保存", { type: "success" });
      onChanged?.();
    });
    keyInput.addEventListener("input", () => setKeyMessage(""));
    saveKeyBtn.addEventListener("click", async () => {
      if (savingKey) return;
      const candidate = keyInput.value.trim();
      if (!candidate) {
        setKeyMessage("请输入要保存的 API Key。", "error");
        keyInput.focus();
        return;
      }
      savingKey = true;
      saveKeyBtn.disabled = true;
      saveKeyBtn.textContent = "正在加密保存…";
      setKeyMessage("正在交给安全存储组件加密…");
      try {
        await service.call("vault.saveKey", { apiKey: candidate });
        keyInput.value = "";
        await refreshVaultStatus();
        setKeyMessage("API Key 已加密保存，并会自动解锁使用。", "success");
        toast.show("API Key 已加密保存", { type: "success" });
        onChanged?.();
      } catch (error) {
        setKeyMessage(`保存失败：${errorText(error)}`, "error");
      } finally {
        savingKey = false;
        saveKeyBtn.disabled = false;
        saveKeyBtn.textContent = "加密保存 Key";
      }
    });
    deleteKeyBtn.addEventListener("click", () => {
      const cancelBtn = button("取消", { kind: "ghost", autofocus: true });
      const confirmBtn = button("清除密钥", { kind: "danger" });
      const modal = modals.open({
        title: "清除已保存的 API Key？",
        content: [
          h("p", { text: "这会删除加密保存的 API Key 与本机设备密钥。清除后需要重新输入 API Key 才能使用 AI 分析。" }),
          h("p", { class: "bb-hint", text: "该操作只影响本脚本的本地配置，不会改动 B 站账号或黑名单。" })
        ],
        buttons: [cancelBtn, confirmBtn]
      });
      cancelBtn.addEventListener("click", () => modal.close());
      confirmBtn.addEventListener("click", async () => {
        confirmBtn.disabled = true;
        cancelBtn.disabled = true;
        confirmBtn.textContent = "正在清除…";
        try {
          await service.call("vault.deleteKey");
          modal.close();
          keyInput.value = "";
          setKeyMessage("已清除保存的 API Key。", "success");
          toast.show("已清除 API Key", { type: "info" });
          await refreshVaultStatus();
          onChanged?.();
        } catch (error) {
          confirmBtn.disabled = false;
          cancelBtn.disabled = false;
          confirmBtn.textContent = "重试清除";
          setKeyMessage(`清除失败：${errorText(error)}`, "error");
          modal.close();
        }
      });
    });
    refreshFromStorage();
    showVaultStatus("unknown");
    return {
      element: root,
      refreshFromStorage,
      refreshVaultStatus,
      get vaultStatus() {
        return vaultStatus;
      }
    };
  }

  // src/core/page-data.js
  function cleanInlineText(value, maxLength = 500) {
    return String(value ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
  }
  function getCardOwnerAnchor(card) {
    if (!card || typeof card.querySelector !== "function") return null;
    return card.querySelector('a.bili-video-card__info--owner[href*="space.bilibili.com/"]') || null;
  }
  function getCardAuthorName(card) {
    if (!card || typeof card.querySelector !== "function") return "";
    const authorEl = card.querySelector(".bili-video-card__info--author");
    return cleanInlineText(
      authorEl?.getAttribute("title") || authorEl?.textContent || "",
      MAX_SAMPLE_AUTHOR_LENGTH
    );
  }
  function getCardTitle(card) {
    if (!card || typeof card.querySelector !== "function") return "";
    const titleEl = card.querySelector(".bili-video-card__info--tit");
    return cleanInlineText(
      titleEl?.getAttribute("title") || titleEl?.textContent || "",
      MAX_SAMPLE_TITLE_LENGTH
    );
  }
  function extractCardData(card) {
    if (!card || typeof card.querySelector !== "function") return null;
    const ownerAnchor = getCardOwnerAnchor(card);
    if (!ownerAnchor) return null;
    const uid = parseUidFromHref(ownerAnchor.getAttribute("href") || ownerAnchor.href || "");
    if (!uid) return null;
    const authorName = getCardAuthorName(card);
    const title = getCardTitle(card);
    if (!authorName || !title) return null;
    return {
      uid,
      authorName,
      title,
      ownerHref: `https://space.bilibili.com/${uid}`,
      ownerAnchor
    };
  }
  function collectPageVideos(doc = globalThis.document, limit = Infinity) {
    if (!doc || typeof doc.querySelectorAll !== "function") return [];
    const result = [];
    const seenKeys = /* @__PURE__ */ new Set();
    const cards = doc.querySelectorAll(".bili-video-card");
    for (const card of cards) {
      const data = extractCardData(card);
      if (!data) continue;
      const key = `${data.uid}\0${data.title}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      result.push(data);
      if (result.length >= limit) break;
    }
    return result;
  }

  // src/ui/block-action.js
  function openSingleBlockDialog(options) {
    const {
      uid,
      name,
      href,
      isKnownBlocked = false,
      service,
      modals,
      toast,
      onBlocked
    } = options;
    const safeUid = String(uid).replace(/\D/g, "");
    const safeName = cleanInlineText(name, 60) || `UID ${safeUid}`;
    const safeHref = href || `https://space.bilibili.com/${safeUid}`;
    let submitting = false;
    const progressEl = h("div", {
      class: "bb-progress",
      role: "status",
      "aria-live": "polite",
      hidden: true
    });
    const errorEl = h("p", { class: "bb-error-text", role: "alert", hidden: true });
    const content = h(
      "div",
      { class: "bb-confirm-content" },
      h("p", null, "将拉黑 UP 主 ", h("strong", { text: `「${safeName}」` }), "。"),
      h(
        "dl",
        { class: "bb-kv" },
        h("dt", null, "UID"),
        h("dd", null, safeUid),
        h("dt", null, "主页"),
        h(
          "dd",
          null,
          h("a", {
            class: "bb-link",
            href: safeHref,
            target: "_blank",
            rel: "noopener noreferrer"
          }, safeHref)
        )
      ),
      isKnownBlocked ? h("div", { class: "bb-banner bb-banner--warn" }, "本地记录显示你之前已拉黑该 UP 主；如果已在 B 站解除拉黑，可以再次拉黑。") : null,
      h(
        "p",
        { class: "bb-hint" },
        "确认后，脚本会先随机等待 0.5–4 秒，再串行发送拉黑请求；期间不能关闭此对话框。拉黑后的内容展示与互动限制遵循 B 站黑名单规则，可在 B 站手动解除。"
      ),
      progressEl,
      errorEl
    );
    const cancelBtn = button("取消", { kind: "ghost", autofocus: true });
    const confirmBtn = button("确认拉黑", { kind: "danger" });
    const modal = modals.open({
      title: "确认拉黑 UP 主",
      content,
      buttons: [cancelBtn, confirmBtn]
    });
    cancelBtn.addEventListener("click", () => {
      if (!submitting) modal.close();
    });
    confirmBtn.addEventListener("click", async () => {
      if (submitting) return;
      submitting = true;
      modal.setDismissible(false);
      cancelBtn.disabled = true;
      confirmBtn.disabled = true;
      confirmBtn.textContent = "正在准备请求…";
      errorEl.hidden = true;
      progressEl.hidden = false;
      progressEl.className = "bb-progress";
      progressEl.textContent = "正在进入全局限速队列…";
      try {
        const result = await service.call(
          "bili.request",
          { kind: "relation.modify", params: { uid: safeUid, act: 5 } },
          {
            onWait(waitMs) {
              progressEl.textContent = `已取得发送许可，将在约 ${(waitMs / 1e3).toFixed(1)} 秒后发送拉黑请求…`;
            },
            onSend() {
              progressEl.textContent = "正在发送拉黑请求…";
            }
          }
        );
        if (!result || result.code !== 0) {
          const message = result ? describeBiliError(result.code, result.message) : "B 站没有返回有效结果。";
          throw new Error(message);
        }
        modal.close();
        toast.show(`已拉黑「${safeName}」`, { type: "success" });
        onBlocked?.({ uid: safeUid, name: safeName, href: safeHref });
      } catch (error) {
        progressEl.hidden = true;
        errorEl.textContent = `拉黑未完成：${errorText(error)}`;
        errorEl.hidden = false;
        modal.setDismissible(true);
        cancelBtn.disabled = false;
        confirmBtn.disabled = false;
        confirmBtn.textContent = "重试拉黑";
        submitting = false;
      }
    });
    return modal;
  }

  // src/ui/card-buttons.js
  var ROW_STYLE_ID = "bb-row-block-style";
  var ROW_STYLE = String.raw`
.bb-row-block {
  all: unset;
  box-sizing: border-box !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  flex: 0 0 auto !important;
  height: 22px !important;
  margin: 0 4px 0 6px !important;
  padding: 0 8px !important;
  border: 1px solid #f3a3bd !important;
  border-radius: 6px !important;
  background: #fff3f7 !important;
  color: #c63764 !important;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  line-height: 20px !important;
  letter-spacing: 0 !important;
  white-space: nowrap !important;
  vertical-align: middle !important;
  text-decoration: none !important;
  cursor: pointer !important;
  user-select: none !important;
  transition: background .15s ease, border-color .15s ease, color .15s ease !important;
}
.bb-row-block:hover {
  background: #ffe4ee !important;
  border-color: #e87ba0 !important;
  color: #ad234d !important;
}
.bb-row-block:active { transform: translateY(1px); }
.bb-row-block:focus-visible {
  outline: 2px solid rgba(0, 174, 236, .55) !important;
  outline-offset: 2px !important;
}
.bb-row-block[data-bb-blocked="1"] {
  border-color: #c6ced9 !important;
  background: #f3f5f8 !important;
  color: #667085 !important;
}
`;
  function injectRowStyle(doc) {
    if (doc.getElementById(ROW_STYLE_ID)) return;
    const style = doc.createElement("style");
    style.id = ROW_STYLE_ID;
    style.setAttribute("data-bb-style", "row-block");
    style.textContent = ROW_STYLE;
    (doc.head || doc.documentElement).appendChild(style);
  }
  function createCardScanner(options) {
    const { doc = document, onBlock, isKnownBlocked = () => false } = options;
    let observer = null;
    let intervalId = null;
    let destroyed = false;
    injectRowStyle(doc);
    function findExistingButton(ownerAnchor) {
      const parent = ownerAnchor.parentElement;
      if (!parent) return null;
      for (const child of parent.children) {
        if (child !== ownerAnchor && child.matches?.("button[data-bb-row-btn]")) return child;
      }
      return null;
    }
    function renderButton(button2, data) {
      const blocked = Boolean(isKnownBlocked(data.uid));
      button2.dataset.bbUid = data.uid;
      button2.dataset.bbName = data.authorName;
      button2.dataset.bbTitle = data.title;
      button2.dataset.bbBlocked = blocked ? "1" : "0";
      button2.textContent = blocked ? "已拉黑" : "拉黑";
      button2.setAttribute("aria-label", blocked ? `${data.authorName} 已记录为拉黑状态，点击可再次确认拉黑` : `拉黑 UP 主 ${data.authorName}`);
      button2.title = blocked ? "本地记录：已拉黑。若已在 B 站解除拉黑，可再次点击确认拉黑。" : `拉黑 UP 主 ${data.authorName}（需确认）`;
    }
    function createRowButton(data) {
      const button2 = doc.createElement("button");
      button2.type = "button";
      button2.className = "bb-row-block";
      button2.dataset.bbRowBtn = "1";
      renderButton(button2, data);
      button2.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        const uid = button2.dataset.bbUid || "";
        const name = cleanInlineText(button2.dataset.bbName || "", 60);
        if (!uid) return;
        onBlock({
          uid,
          name,
          title: cleanInlineText(button2.dataset.bbTitle || "", 180),
          href: `https://space.bilibili.com/${uid}`,
          button: button2
        });
      });
      return button2;
    }
    function scan() {
      if (destroyed || !doc.documentElement) return 0;
      injectRowStyle(doc);
      const videos = collectPageVideos(doc);
      let added = 0;
      for (const video of videos) {
        const ownerAnchor = video.ownerAnchor;
        if (!ownerAnchor?.parentElement) continue;
        let button2 = findExistingButton(ownerAnchor);
        if (!button2) {
          button2 = createRowButton(video);
          ownerAnchor.insertAdjacentElement("afterend", button2);
          added += 1;
        } else if (button2.dataset.bbUid !== video.uid || button2.dataset.bbName !== video.authorName || button2.dataset.bbTitle !== video.title || button2.dataset.bbBlocked !== (isKnownBlocked(video.uid) ? "1" : "0")) {
          renderButton(button2, video);
        }
      }
      return added;
    }
    const scheduledScan = debounce(scan, 120);
    function start() {
      if (destroyed) return;
      scan();
      if (doc.documentElement && typeof MutationObserver === "function") {
        observer = new MutationObserver(scheduledScan);
        observer.observe(doc.documentElement, { childList: true, subtree: true });
      }
      intervalId = setInterval(scan, 3e3);
    }
    function markBlocked(uid) {
      const target = String(uid);
      for (const button2 of doc.querySelectorAll("button[data-bb-row-btn]")) {
        if (button2.dataset.bbUid !== target) continue;
        button2.dataset.bbBlocked = "1";
        const name = button2.dataset.bbName || target;
        button2.textContent = "已拉黑";
        button2.setAttribute("aria-label", `${name} 已记录为拉黑状态，点击可再次确认拉黑`);
        button2.title = "本地记录：已拉黑。若已在 B 站解除拉黑，可再次点击确认拉黑。";
      }
    }
    function markUnblocked(uid) {
      const target = String(uid);
      for (const button2 of doc.querySelectorAll("button[data-bb-row-btn]")) {
        if (button2.dataset.bbUid !== target) continue;
        button2.dataset.bbBlocked = "0";
        const name = button2.dataset.bbName || target;
        button2.textContent = "拉黑";
        button2.setAttribute("aria-label", `拉黑 UP 主 ${name}`);
        button2.title = `拉黑 UP 主 ${name}（需确认）`;
      }
    }
    function refreshAll() {
      for (const button2 of doc.querySelectorAll("button[data-bb-row-btn]")) {
        const uid = button2.dataset.bbUid || "";
        const blocked = Boolean(uid && isKnownBlocked(uid));
        button2.dataset.bbBlocked = blocked ? "1" : "0";
        button2.textContent = blocked ? "已拉黑" : "拉黑";
      }
    }
    function destroy() {
      destroyed = true;
      observer?.disconnect();
      observer = null;
      if (intervalId) clearInterval(intervalId);
      intervalId = null;
    }
    return { start, scan, markBlocked, markUnblocked, refreshAll, destroy };
  }

  // src/main.js
  var BOOT_FLAG = "__bbBlacklistBootedV1__";
  var ROOT_ID = "bb-blacklist-root";
  function domReady() {
    if (document.readyState !== "loading") return Promise.resolve();
    return new Promise((resolve) => {
      document.addEventListener("DOMContentLoaded", resolve, { once: true });
    });
  }
  function silenceVaultFrame() {
    try {
      if (!document.documentElement) return;
      const head = document.createElement("head");
      const body = document.createElement("body");
      document.documentElement.replaceChildren(head, body);
      document.documentElement.style.display = "none";
    } catch {
    }
  }
  function setupVaultFrame() {
    const storage = createGMStorage();
    const keyStore = createIdbKeyStore();
    const vault = createVault({ storage, keyStore });
    const executor = createBiliExecutor();
    const service = createVaultService({ vault, storage, executor });
    installVaultFrameHandler({
      win: window,
      doc: document,
      location: window.location,
      handleRequest: (action, payload, hooks) => service.handle(action, payload, hooks)
    });
    try {
      window.stop();
    } catch {
    }
    silenceVaultFrame();
    document.addEventListener("readystatechange", silenceVaultFrame, { once: false });
    setTimeout(silenceVaultFrame, 0);
  }
  function createRootHost() {
    const host = document.createElement("div");
    host.id = ROOT_ID;
    Object.assign(host.style, {
      all: "initial"
    });
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.setAttribute("data-bb-style", "main");
    style.textContent = APP_CSS;
    shadowRoot.appendChild(style);
    return { host, shadowRoot };
  }
  function createPlaceholder(title, description) {
    return h(
      "div",
      { class: "bb-stack" },
      h("h3", { class: "bb-section-title" }, title),
      h("div", { class: "bb-banner" }, description)
    );
  }
  function mountMainPage(kind) {
    if (document.getElementById(ROOT_ID)) return;
    const { shadowRoot } = createRootHost();
    const storage = createGMStorage();
    const knownBlocked = loadKnownBlocked(storage);
    let rpcClient = null;
    let secureService;
    if (kind === "home") {
      const keyStore = createIdbKeyStore();
      const vault = createVault({ storage, keyStore });
      const executor = createBiliExecutor();
      const localHandler = createVaultService({ vault, storage, executor });
      secureService = createSecureService({ localHandler });
    } else {
      rpcClient = createVaultFrameClient({ doc: document, win: window });
      secureService = createSecureService({ rpcClient });
    }
    const modals = createModalController(shadowRoot, document);
    const toast = createToastController(shadowRoot);
    const shell = createAppShell(shadowRoot, { doc: document });
    const settingsView = createSettingsView({
      storage,
      service: secureService,
      modals,
      toast
    });
    shell.panes.settings.appendChild(settingsView.element);
    shell.panes.ai.appendChild(
      createPlaceholder(
        "AI 分析",
        "AI 分析模块将在下一个功能迭代启用；当前版本已支持单 UP 主确认拉黑与模型设置。"
      )
    );
    shell.panes.keywords.appendChild(
      createPlaceholder(
        "关键词",
        "关键词列表将在 AI 分析模块接入后启用。"
      )
    );
    shell.panes.cleanup.appendChild(
      createPlaceholder(
        "整理黑名单",
        "已注销账号扫描与清理模块将在后续功能迭代启用。"
      )
    );
    let scanner = null;
    if (kind === "home" || kind === "search") {
      scanner = createCardScanner({
        doc: document,
        isKnownBlocked: (uid) => knownBlocked.has(String(uid)),
        onBlock(info) {
          openSingleBlockDialog({
            uid: info.uid,
            name: info.name,
            href: info.href,
            isKnownBlocked: knownBlocked.has(String(info.uid)),
            service: secureService,
            modals,
            toast,
            onBlocked(blocked) {
              rememberBlocked(storage, blocked.uid);
              knownBlocked.add(String(blocked.uid));
              scanner?.markBlocked(blocked.uid);
            }
          });
        }
      });
      scanner.start();
    }
    shell.onTabChange((tabId) => {
      if (tabId === "settings") void settingsView.refreshVaultStatus();
    });
    window.addEventListener("pagehide", () => {
      scanner?.destroy();
      rpcClient?.destroy();
    }, { once: true });
  }
  async function boot() {
    if (globalThis[BOOT_FLAG]) return;
    globalThis[BOOT_FLAG] = true;
    if (isVaultBridgeLocation(window.location)) {
      setupVaultFrame();
      return;
    }
    if (window.top !== window.self) return;
    const kind = getPageKind(window.location);
    if (!isMainPageKind(kind)) return;
    await domReady();
    mountMainPage(kind);
  }
  void boot().catch((error) => {
    console.warn("[Bilibili 黑名单] 初始化失败：", error?.name || "Error");
  });
})();
