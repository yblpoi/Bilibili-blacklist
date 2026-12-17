import { h } from './dom.js';

export const PANEL_TABS = Object.freeze([
  { id: 'ai', label: 'AI 分析' },
  { id: 'keywords', label: '关键词' },
  { id: 'cleanup', label: '整理黑名单' },
  { id: 'settings', label: '设置' },
]);

export function createAppShell(shadowRoot, options = {}) {
  const doc = options.doc ?? shadowRoot.ownerDocument ?? document;
  const listeners = [];
  let activeTab = 'ai';

  const titleId = 'bb-panel-title';
  const panel = h('section', {
    class: 'bb-panel',
    role: 'dialog',
    'aria-modal': 'false',
    'aria-labelledby': titleId,
    hidden: true,
  });

  const closeBtn = h('button', {
    class: 'bb-icon-btn',
    type: 'button',
    'aria-label': '关闭黑名单工具面板',
    title: '关闭',
    on: { click: () => close() },
  }, '×');

  const header = h(
    'header',
    { class: 'bb-panel__header' },
    h(
      'div',
      { class: 'bb-panel__heading' },
      h('h2', { class: 'bb-panel__title', id: titleId }, 'Bilibili 黑名单工具'),
      h('div', { class: 'bb-panel__subtitle' }, '本地加密 · 所有拉黑与清理都会先确认'),
    ),
    closeBtn,
  );

  const tablist = h('div', {
    class: 'bb-tabs',
    role: 'tablist',
    'aria-label': '黑名单工具页签',
  });
  const body = h('div', { class: 'bb-panel__body' });
  const panes = {};
  const tabButtons = new Map();

  for (const tab of PANEL_TABS) {
    const tabButton = h('button', {
      class: 'bb-tab',
      type: 'button',
      role: 'tab',
      id: `bb-tab-${tab.id}`,
      'aria-controls': `bb-pane-${tab.id}`,
      'aria-selected': tab.id === activeTab ? 'true' : 'false',
      tabindex: tab.id === activeTab ? '0' : '-1',
      text: tab.label,
    });
    tabButton.addEventListener('click', () => select(tab.id));
    tabButton.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const index = PANEL_TABS.findIndex((item) => item.id === tab.id);
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const next = PANEL_TABS[(index + delta + PANEL_TABS.length) % PANEL_TABS.length];
      select(next.id);
      tabButtons.get(next.id)?.focus();
    });
    tabButtons.set(tab.id, tabButton);
    tablist.appendChild(tabButton);

    const pane = h('section', {
      class: 'bb-tabpane',
      role: 'tabpanel',
      id: `bb-pane-${tab.id}`,
      'aria-labelledby': `bb-tab-${tab.id}`,
      hidden: tab.id !== activeTab,
    });
    panes[tab.id] = pane;
    body.appendChild(pane);
  }
  panel.append(header, tablist, body);

  const fab = h('button', {
    class: 'bb-fab',
    type: 'button',
    'aria-label': '打开 Bilibili 黑名单工具',
    'aria-controls': 'bb-blacklist-panel',
    'aria-expanded': 'false',
  },
  h('span', { class: 'bb-fab__dot', 'aria-hidden': 'true' }),
  h('span', { class: 'bb-fab__label' }, '黑名单工具'),
  h('span', { class: 'bb-fab__glyph', 'aria-hidden': 'true' }, '黑'));
  panel.id = 'bb-blacklist-panel';

  function emitTabChange() {
    for (const listener of listeners) {
      try {
        listener(activeTab);
      } catch (error) {
        console.warn('[Bilibili 黑名单] 页签切换回调失败：', error?.name || 'Error');
      }
    }
  }

  function select(tabId) {
    if (!panes[tabId]) return;
    activeTab = tabId;
    for (const [id, button] of tabButtons) {
      const selected = id === tabId;
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
      button.tabIndex = selected ? 0 : -1;
      panes[id].hidden = !selected;
    }
    emitTabChange();
  }

  function open(tabId) {
    panel.hidden = false;
    fab.setAttribute('aria-expanded', 'true');
    if (tabId) select(tabId);
    else emitTabChange();
    // Move focus into the panel so the floating button loses focus and can
    // fade/dock while the panel is in use. Deferred so layout is ready.
    setTimeout(() => {
      if (panel.hidden) return;
      tabButtons.get(activeTab)?.focus({ preventScroll: true });
    }, 0);
  }

  function close() {
    panel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
  }

  function toggle() {
    if (panel.hidden) open();
    else close();
  }

  doc.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden && !event.defaultPrevented) close();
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
      if (typeof listener === 'function') listeners.push(listener);
    },
    get activeTab() {
      return activeTab;
    },
    get isOpen() {
      return !panel.hidden;
    },
  };
}
