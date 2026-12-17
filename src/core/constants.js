export const APP_NAME = 'Bilibili 黑名单工具';
export const APP_VERSION = '1.3.1';
export const ANALYSIS_SPEC_VERSION = '1.0.0';

export const STORAGE_KEYS = Object.freeze({
  // Legacy v1 single-source settings/vault, kept only for one-time migration.
  SETTINGS: 'bb:v1:settings',
  VAULT: 'bb:v1:vault',
  LLM_CONFIG: 'bb:v2:llm-config',
  UI_PREFS: 'bb:v2:ui-prefs',
  REQUEST_PREFS: 'bb:v2:request-prefs',
  KEYWORDS: 'bb:v1:keywords',
  LAST_ANALYSIS: 'bb:v1:last-analysis',
  KNOWN_BLOCKED: 'bb:v1:known-blocked',
  BATCH_JOB: 'bb:v1:batch-job',
  CLEANUP_SCAN: 'bb:v1:cleanup-scan',
  CLEANUP_RUN: 'bb:v1:cleanup-run',
  BLOCK_HISTORY: 'bb:v1:block-history',
});

export const PROTOCOLS = Object.freeze([
  'openai-chat',
  'openai-responses',
  'anthropic-messages',
]);

export const PROTOCOL_META = Object.freeze({
  'openai-chat': {
    label: 'OpenAI Chat Completions 兼容',
    shortLabel: 'OpenAI Chat',
    defaultBaseUrl: 'https://api.openai.com/v1',
    endpointHint: 'Base URL 可填到 /v1；也可直接填完整 .../chat/completions 地址。',
  },
  'openai-responses': {
    label: 'OpenAI Responses',
    shortLabel: 'OpenAI Responses',
    defaultBaseUrl: 'https://api.openai.com/v1',
    endpointHint: 'Base URL 可填到 /v1；也可直接填完整 .../responses 地址。',
  },
  'anthropic-messages': {
    label: 'Anthropic Messages（Claude 兼容）',
    shortLabel: 'Claude Messages',
    defaultBaseUrl: 'https://api.anthropic.com',
    endpointHint: 'Base URL 可填 https://api.anthropic.com 或到 /v1；也可直接填完整 .../messages 地址。',
  },
});

export const EFFORT_LEVELS = Object.freeze([
  { value: 'off', label: '关闭思考' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
]);

export const EFFORT_VALUES = Object.freeze(EFFORT_LEVELS.map((item) => item.value));
export const MAX_LLM_SOURCES = 20;
export const MAX_SOURCE_NAME_LENGTH = 40;
export const LLM_TEST_TIMEOUT_MS = 60_000;

export const API_DELAY_MIN_MS = 500;
export const API_DELAY_MAX_MS = 4000;
export const API_DELAY_LIMIT_MS = 3_600_000;
export const MAX_PAGE_SAMPLES = 40;
export const MAX_MANUAL_SAMPLES = 20;
export const MAX_SAMPLE_TITLE_LENGTH = 180;
export const MAX_SAMPLE_AUTHOR_LENGTH = 60;
export const MAX_CATEGORY_DESCRIPTION_LENGTH = 600;
export const MAX_ANALYSIS_KEYWORDS = 20;
export const MAX_STORED_KEYWORDS = 200;
export const MAX_LLM_RESPONSE_CHARS = 200_000;
export const LLM_TIMEOUT_MS = 180_000;
export const BILIBILI_TIMEOUT_MS = 30_000;

export const VAULT_HOST = 'www.bilibili.com';
export const VAULT_PATH = '/';
export const VAULT_QUERY_FLAG = 'bb_vault';
export const VAULT_PARAM_VALUE = '1';
export const VAULT_ORIGIN = `https://${VAULT_HOST}`;
export const VAULT_FRAME_URL = `${VAULT_ORIGIN}/?${VAULT_QUERY_FLAG}=${VAULT_PARAM_VALUE}`;
export const VAULT_CHANNEL = 'bb-blacklist-vault-v1';
export const VAULT_RPC_TIMEOUT_MS = 45_000;
export const VAULT_READY_TIMEOUT_MS = 12_000;

export const VAULT_DB_NAME = 'bb_blacklist_vault_v1';
export const VAULT_DB_STORE = 'keys';
export const VAULT_DEVICE_KEY_ID = 'device-key-v1';

export const BILIBILI_LOCK_NAME = 'bb-blacklist-bilibili-api-v1';
export const BILIBILI_API_BASE = 'https://api.bilibili.com';

export const SUPPORTED_PARENT_ORIGINS = Object.freeze([
  'https://www.bilibili.com',
  'https://search.bilibili.com',
  'https://account.bilibili.com',
]);

export const CANCELLED_ACCOUNT_NAME = '账号已注销';
