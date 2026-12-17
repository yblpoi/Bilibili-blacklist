import { h } from './dom.js';

export function createToastController(shadowRoot) {
  const layer = h('div', {
    class: 'bb-toasts',
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'false',
  });
  shadowRoot.appendChild(layer);

  function show(message, options = {}) {
    const type = options.type || 'info';
    const duration = Math.max(1500, Number(options.duration) || 3800);
    const item = h('div', { class: `bb-toast bb-toast--${type}` }, String(message));
    layer.appendChild(item);
    while (layer.childElementCount > 4) layer.firstElementChild?.remove();
    const timer = setTimeout(() => {
      item.classList.add('is-leaving');
      setTimeout(() => item.remove(), 180);
    }, duration);
    item.addEventListener('click', () => {
      clearTimeout(timer);
      item.remove();
    });
    return {
      close() {
        clearTimeout(timer);
        item.remove();
      },
      element: item,
    };
  }

  return { show, layer };
}

