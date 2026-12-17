import { h, replaceChildren } from './dom.js';

function toNode(content) {
  if (content instanceof Node) return content;
  if (Array.isArray(content)) {
    const fragment = document.createDocumentFragment();
    for (const item of content) {
      if (item instanceof Node) fragment.appendChild(item);
      else if (item !== null && item !== undefined) {
        fragment.appendChild(document.createTextNode(String(item)));
      }
    }
    return fragment;
  }
  if (content === null || content === undefined) return document.createDocumentFragment();
  return document.createTextNode(String(content));
}

export function createModalController(shadowRoot, doc = document) {
  const titleId = `bb-modal-title-${Math.random().toString(36).slice(2)}`;
  const titleEl = h('h2', { class: 'bb-modal__title', id: titleId });
  const closeBtn = h('button', {
    class: 'bb-icon-btn bb-modal__close',
    type: 'button',
    'aria-label': '关闭对话框',
    title: '关闭',
  }, '×');
  const bodyEl = h('div', { class: 'bb-modal__body' });
  const footerEl = h('div', { class: 'bb-modal__footer' });
  const panelEl = h(
    'section',
    { class: 'bb-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    h('header', { class: 'bb-modal__header' }, titleEl, closeBtn),
    bodyEl,
    footerEl,
  );
  const backdropEl = h('div', { class: 'bb-modal-backdrop', 'aria-hidden': 'true' });
  const rootEl = h('div', { class: 'bb-modal-root', hidden: true }, backdropEl, panelEl);
  shadowRoot.appendChild(rootEl);

  let current = null;
  let lastFocused = null;

  function focusableElements() {
    return Array.from(
      panelEl.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => !element.hidden && element.getClientRects().length > 0);
  }

  function onKeydown(event) {
    if (!current) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (current.dismissible) current.close();
      return;
    }
    if (event.key !== 'Tab') return;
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

  doc.addEventListener('keydown', onKeydown, true);

  function open(options = {}) {
    if (current) current.close(true);
    const {
      title = '请确认',
      content = null,
      buttons = [],
      dismissible = true,
      onClose = null,
      wide = false,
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
        panelEl.classList.remove('bb-modal--wide');
        replaceChildren(bodyEl);
        replaceChildren(footerEl);
        closeBtn.onclick = null;
        if (lastFocused && lastFocused.isConnected) {
          try {
            lastFocused.focus({ preventScroll: true });
          } catch {
            // Focus restoration is best-effort.
          }
        }
        if (!silent && typeof closeInfo.onClose === 'function') closeInfo.onClose();
      },
    };

    current = controller;
    titleEl.textContent = title;
    panelEl.classList.toggle('bb-modal--wide', Boolean(wide));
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

    const preferred =
      panelEl.querySelector('[data-bb-autofocus="true"]') ||
      footerEl.querySelector('.bb-btn--ghost:not([disabled])') ||
      focusableElements()[0] ||
      closeBtn;
    setTimeout(() => {
      if (current === controller && preferred && typeof preferred.focus === 'function') {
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
    },
  };
}

