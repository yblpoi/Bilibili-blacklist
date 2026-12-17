const BOOLEAN_PROPS = new Set([
  'disabled',
  'checked',
  'selected',
  'hidden',
  'autofocus',
  'readOnly',
  'required',
  'multiple',
]);

function appendChild(parent, child) {
  if (child === null || child === undefined || child === false) return;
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

/**
 * Tiny hyperscript helper that only creates DOM nodes/text nodes. Untrusted
 * page text is always passed as textContent or as a text-node child.
 */
export function h(tag, props = null, ...children) {
  const element = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'class') {
        element.className = value;
      } else if (key === 'text') {
        element.textContent = String(value);
      } else if (key === 'dataset') {
        for (const [dataKey, dataValue] of Object.entries(value)) {
          if (dataValue !== undefined && dataValue !== null) {
            element.dataset[dataKey] = String(dataValue);
          }
        }
      } else if (key === 'style' && typeof value === 'object') {
        Object.assign(element.style, value);
      } else if (key === 'on') {
        for (const [eventName, listener] of Object.entries(value)) {
          if (typeof listener === 'function') element.addEventListener(eventName, listener);
        }
      } else if (key === 'ref' && typeof value === 'function') {
        value(element);
      } else if (key === 'value') {
        element.value = String(value);
      } else if (BOOLEAN_PROPS.has(key)) {
        if (value === true) {
          element[key] = true;
          if (key === 'autofocus' || key === 'readOnly' || key === 'required' || key === 'multiple') {
            element.setAttribute(key.toLowerCase(), '');
          }
        }
      } else if (key in element && typeof value !== 'string') {
        try {
          element[key] = value;
        } catch {
          element.setAttribute(key, String(value));
        }
      } else if (value === true) {
        element.setAttribute(key, '');
      } else {
        element.setAttribute(key, String(value));
      }
    }
  }
  appendChild(element, children);
  return element;
}

export function append(parent, ...children) {
  for (const child of children) appendChild(parent, child);
  return parent;
}

export function replaceChildren(parent, ...children) {
  parent.replaceChildren();
  append(parent, ...children);
  return parent;
}

export function button(label, options = {}) {
  const {
    kind = 'ghost',
    type = 'button',
    onClick,
    disabled = false,
    autofocus = false,
    className = '',
    title = '',
    ...rest
  } = options;
  const attrs = {
    type,
    class: `bb-btn bb-btn--${kind}${className ? ` ${className}` : ''}`,
    disabled,
    autofocus: autofocus || undefined,
    title: title || undefined,
    ...rest,
  };
  if (onClick) attrs.on = { click: onClick };
  return h('button', attrs, label);
}

export function errorText(error, fallback = '操作失败，请稍后再试。') {
  const message = String(error?.message || error || '').trim();
  return message ? message.slice(0, 500) : fallback;
}

export function debounce(fn, delayMs) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, delayMs);
  };
}

export function sleepUi(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

