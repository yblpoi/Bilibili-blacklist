import {
  APP_CSS,
} from './ui/styles.js';
import {
  createGMStorage,
} from './core/storage.js';
import {
  createVault,
} from './core/vault.js';
import {
  createIdbKeyStore,
} from './core/idb-key-store.js';
import {
  createBiliExecutor,
} from './core/executor.js';
import {
  loadRequestPrefs,
} from './core/request-prefs.js';
import {
  loadUiPrefs,
} from './core/ui-prefs.js';
import {
  createGmHttpRequester,
  createLlmService,
} from './core/llm-service.js';
import {
  createVaultFrameClient,
  installVaultFrameHandler,
  isVaultBridgeLocation,
} from './core/rpc.js';
import {
  createSecureService,
  createVaultService,
} from './core/vault-service.js';
import {
  forgetBlocked,
  loadKnownBlocked,
  rememberBlocked,
} from './core/state.js';
import {
  getPageKind,
  isMainPageKind,
} from './core/routes.js';
import {
  createModalController,
} from './ui/modal.js';
import {
  createToastController,
} from './ui/toast.js';
import {
  createAppShell,
} from './ui/shell.js';
import {
  createSettingsView,
} from './ui/settings-view.js';
import {
  openSingleBlockDialog,
} from './ui/block-action.js';
import {
  createCardScanner,
} from './ui/card-buttons.js';
import {
  collectPageVideos,
} from './core/page-data.js';
import {
  createKeywordsView,
} from './ui/keywords-view.js';
import {
  createAiView,
} from './ui/ai-view.js';
import {
  createCleanupView,
} from './ui/cleanup-view.js';
import {
  createThemeController,
} from './ui/theme.js';
import {
  createFabController,
} from './ui/fab-controller.js';
import {
  ANALYSIS_PROMPT,
  ANALYSIS_SPEC_VERSION,
} from './generated/skill-assets.js';

const BOOT_FLAG = '__bbBlacklistBootedV1__';
const ROOT_ID = 'bb-blacklist-root';

function domReady() {
  if (document.readyState !== 'loading') return Promise.resolve();
  return new Promise((resolve) => {
    document.addEventListener('DOMContentLoaded', resolve, { once: true });
  });
}

function silenceVaultFrame() {
  try {
    if (!document.documentElement) return;
    const head = document.createElement('head');
    const body = document.createElement('body');
    document.documentElement.replaceChildren(head, body);
    document.documentElement.style.display = 'none';
  } catch {
    // The vault bridge does not depend on the DOM after install.
  }
}

function setupVaultFrame() {
  const storage = createGMStorage();
  const keyStore = createIdbKeyStore();
  const vault = createVault({ storage, keyStore });
  const executor = createBiliExecutor({
    getDelayRange: () => loadRequestPrefs(storage),
  });
  const llmService = createLlmService({
    storage,
    vault,
    httpRequest: createGmHttpRequester(),
    prompt: ANALYSIS_PROMPT,
    specVersion: ANALYSIS_SPEC_VERSION,
  });
  const service = createVaultService({ vault, storage, executor, llmService });

  installVaultFrameHandler({
    win: window,
    doc: document,
    location: window.location,
    handleRequest: (action, payload, hooks) => service.handle(action, payload, hooks),
  });

  try {
    window.stop();
  } catch {
    // window.stop is a best-effort optimization for the hidden vault page.
  }
  silenceVaultFrame();
  document.addEventListener('readystatechange', silenceVaultFrame, { once: false });
  setTimeout(silenceVaultFrame, 0);
}

function createRootHost() {
  const host = document.createElement('div');
  host.id = ROOT_ID;
  Object.assign(host.style, {
    all: 'initial',
  });
  document.body.appendChild(host);
  const shadowRoot = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.setAttribute('data-bb-style', 'main');
  style.textContent = APP_CSS;
  shadowRoot.appendChild(style);
  return { host, shadowRoot };
}

function mountMainPage(kind) {
  if (document.getElementById(ROOT_ID)) return;
  const { host, shadowRoot } = createRootHost();
  const storage = createGMStorage();
  const knownBlocked = loadKnownBlocked(storage);
  const applyFabIdleOpacity = (percent = loadUiPrefs(storage).fab.idleOpacityPercent) => {
    const numeric = Number(percent);
    const clamped = Number.isFinite(numeric) ? Math.min(100, Math.max(0, numeric)) : 22;
    host.style.setProperty('--fab-idle-opacity', String(clamped / 100));
  };
  applyFabIdleOpacity();
  const themeController = createThemeController({
    storage,
    host,
    doc: document,
    win: window,
  });

  let rpcClient = null;
  let secureService;
  if (kind === 'home') {
    const keyStore = createIdbKeyStore();
    const vault = createVault({ storage, keyStore });
    const executor = createBiliExecutor({
      getDelayRange: () => loadRequestPrefs(storage),
    });
    const llmService = createLlmService({
      storage,
      vault,
      httpRequest: createGmHttpRequester(),
      prompt: ANALYSIS_PROMPT,
      specVersion: ANALYSIS_SPEC_VERSION,
    });
    const localHandler = createVaultService({ vault, storage, executor, llmService });
    secureService = createSecureService({ localHandler });
  } else {
    rpcClient = createVaultFrameClient({ doc: document, win: window });
    secureService = createSecureService({ rpcClient });
  }

  const modals = createModalController(shadowRoot, document);
  const toast = createToastController(shadowRoot);
  const shell = createAppShell(shadowRoot, { doc: document });
  createFabController({
    fab: shell.fab,
    storage,
    doc: document,
    win: window,
    onActivate: () => shell.toggle(),
  });
  const settingsView = createSettingsView({
    storage,
    service: secureService,
    modals,
    toast,
    themeController,
    applyFabIdleOpacity,
  });
  shell.panes.settings.appendChild(settingsView.element);

  let scanner = null;
  const getPageSamples = () => collectPageVideos(document);
  let aiView = null;
  const keywordsView = createKeywordsView({
    storage,
    toast,
    getSamples: getPageSamples,
    isSamplePage: () => kind === 'home' || kind === 'search',
    onAnalysisChanged: () => aiView?.refresh(),
  });
  aiView = createAiView({
    storage,
    service: secureService,
    modals,
    toast,
    knownBlocked,
    pageKind: kind,
    getSamples: getPageSamples,
    onOpenSettings: () => shell.select('settings'),
    onBlocked(uid) {
      rememberBlocked(storage, uid);
      knownBlocked.add(String(uid));
      scanner?.markBlocked(uid);
    },
    onAnalysisUpdated() {
      keywordsView.refresh();
    },
  });
  shell.panes.ai.appendChild(aiView.element);
  shell.panes.keywords.appendChild(keywordsView.element);
  const cleanupView = createCleanupView({
    storage,
    service: secureService,
    modals,
    toast,
    onUnblocked(uid) {
      forgetBlocked(storage, uid);
      knownBlocked.delete(String(uid));
      scanner?.markUnblocked(uid);
      aiView?.refreshResults();
    },
  });
  shell.panes.cleanup.appendChild(cleanupView.element);

  if (kind === 'home' || kind === 'search') {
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
          },
        });
      },
    });
    scanner.start();
  }

  shell.onTabChange((tabId) => {
    if (tabId === 'settings') {
      themeController.refresh();
      void settingsView.refresh();
    }
    else if (tabId === 'ai') aiView.refresh();
    else if (tabId === 'keywords') keywordsView.refresh();
    else if (tabId === 'cleanup') cleanupView.refresh();
  });

}

async function boot() {
  if (globalThis[BOOT_FLAG]) return;
  globalThis[BOOT_FLAG] = true;

  // The hidden iframe lives at www.bilibili.com and hosts the encrypted vault,
  // LLM requests and the Bilibili rate-limit lock for other subdomains.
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
  console.warn('[Bilibili 黑名单] 初始化失败：', error?.name || 'Error');
});
