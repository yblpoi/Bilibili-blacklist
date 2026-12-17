import { loadUiPrefs, updateUiPrefs } from '../core/ui-prefs.js';

const EDGE_MARGIN = 8;
const DRAG_THRESHOLD = 5;
const DEFAULT_BOTTOM_OFFSET = 118;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Drag + edge-dock behavior for the floating "黑名单工具" button.
 *
 * - Drag with mouse/pen/touch; movement beyond a small threshold suppresses
 *   the click so releasing a drag never opens the panel accidentally.
 * - On release the button docks to the nearest left/right screen edge and
 *   remembers its side and vertical offset.
 * - When it loses mouse hover / keyboard focus (or the window loses focus) it
 *   becomes translucent and remains docked. Hovering or tabbing back in fades
 *   it in again.
 */
export function createFabController(options = {}) {
  const fab = options.fab;
  const storage = options.storage;
  const doc = options.doc ?? document;
  const win = options.win ?? window;
  const onActivate = options.onActivate;
  const initial = loadUiPrefs(storage).fab;
  let side = initial.side === 'left' ? 'left' : 'right';
  let top = Number.isFinite(initial.top) ? initial.top : null;
  let idle = true;
  let dragging = false;
  let moved = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let startLeft = 0;
  let startTop = 0;
  let suppressClick = false;
  let resizeTimer = null;

  function viewportBounds() {
    const rect = fab.getBoundingClientRect();
    const width = rect.width || 132;
    const height = rect.height || 42;
    return {
      width,
      height,
      maxLeft: Math.max(EDGE_MARGIN, win.innerWidth - width - EDGE_MARGIN),
      maxTop: Math.max(EDGE_MARGIN, win.innerHeight - height - EDGE_MARGIN),
    };
  }

  function applyDockedPosition(persist = false) {
    if (dragging) return;
    const bounds = viewportBounds();
    const fallbackTop = Math.max(EDGE_MARGIN, win.innerHeight - DEFAULT_BOTTOM_OFFSET);
    top = clamp(top ?? fallbackTop, EDGE_MARGIN, bounds.maxTop);
    fab.style.top = `${Math.round(top)}px`;
    fab.style.bottom = 'auto';
    if (side === 'left') {
      fab.style.left = '0px';
      fab.style.right = 'auto';
    } else {
      fab.style.right = '0px';
      fab.style.left = 'auto';
    }
    fab.classList.toggle('bb-fab--docked-left', side === 'left');
    fab.classList.toggle('bb-fab--docked-right', side === 'right');
    if (persist) {
      updateUiPrefs(storage, { fab: { side, top: Math.round(top) } });
    }
  }

  function setIdle(nextIdle) {
    idle = Boolean(nextIdle);
    fab.classList.toggle('bb-fab--idle', idle);
    if (idle && !dragging) applyDockedPosition(false);
  }

  function snapAfterDrag() {
    const rect = fab.getBoundingClientRect();
    const bounds = viewportBounds();
    const center = rect.left + rect.width / 2;
    side = center < win.innerWidth / 2 ? 'left' : 'right';
    top = clamp(rect.top, EDGE_MARGIN, bounds.maxTop);
    fab.classList.remove('bb-fab--docked-left', 'bb-fab--docked-right');
    applyDockedPosition(true);
  }

  function onPointerDown(event) {
    if (dragging) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.isPrimary === false) return;
    const rect = fab.getBoundingClientRect();
    dragging = true;
    moved = false;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    startLeft = rect.left;
    startTop = rect.top;
    // Capture so fast pointer movement outside the button keeps dragging.
    try {
      fab.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional (older browsers / non-pointer environments).
    }
    setIdle(false);
  }

  function onPointerMove(event) {
    if (!dragging || event.pointerId !== pointerId) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!moved) {
      moved = true;
      fab.classList.add('bb-fab--dragging');
      fab.classList.remove('bb-fab--docked-left', 'bb-fab--docked-right', 'bb-fab--idle');
    }
    event.preventDefault();
    const bounds = viewportBounds();
    const nextLeft = clamp(startLeft + dx, EDGE_MARGIN, bounds.maxLeft);
    const nextTop = clamp(startTop + dy, EDGE_MARGIN, bounds.maxTop);
    fab.style.left = `${Math.round(nextLeft)}px`;
    fab.style.top = `${Math.round(nextTop)}px`;
    fab.style.right = 'auto';
    fab.style.bottom = 'auto';
  }

  function finishPointer(event, cancelled = false) {
    if (!dragging || event.pointerId !== pointerId) return;
    const didMove = moved;
    dragging = false;
    moved = false;
    try {
      fab.releasePointerCapture(pointerId);
    } catch {
      // Already released / never captured.
    }
    pointerId = null;
    fab.classList.remove('bb-fab--dragging');
    if (didMove) {
      suppressClick = true;
      setTimeout(() => {
        suppressClick = false;
      }, 0);
      snapAfterDrag();
      try {
        fab.blur();
      } catch {
        // best-effort
      }
      if (cancelled) {
        setIdle(true);
      } else if (typeof fab.matches === 'function' && fab.matches(':hover')) {
        // Keep it visible while the pointer is still over the button; it will
        // turn translucent and stay docked on pointerleave.
        setIdle(false);
      } else {
        setIdle(true);
      }
    } else if (cancelled) {
      setIdle(true);
    }
  }

  function onPointerUp(event) {
    finishPointer(event, false);
  }

  function onPointerCancel(event) {
    finishPointer(event, true);
  }

  function onPointerEnter() {
    if (!dragging) setIdle(false);
  }

  function onPointerLeave() {
    if (dragging) return;
    let keyboardFocused = false;
    try {
      keyboardFocused = Boolean(fab.matches(':focus-visible'));
    } catch {
      keyboardFocused = false;
    }
    if (!keyboardFocused) setIdle(true);
  }

  function onFocusIn() {
    let keyboardFocused = false;
    try {
      keyboardFocused = Boolean(fab.matches(':focus-visible'));
    } catch {
      keyboardFocused = false;
    }
    if (keyboardFocused) setIdle(false);
  }

  function onFocusOut() {
    if (dragging) return;
    if (typeof fab.matches === 'function' && fab.matches(':hover')) return;
    setIdle(true);
  }

  function onClick(event) {
    if (suppressClick) {
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    onActivate?.();
  }

  function onWindowBlur() {
    if (!dragging) setIdle(true);
  }

  function onResize() {
    if (dragging) return;
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      applyDockedPosition(false);
    }, 100);
  }

  fab.addEventListener('pointerdown', onPointerDown);
  fab.addEventListener('pointermove', onPointerMove);
  fab.addEventListener('pointerup', onPointerUp);
  fab.addEventListener('pointercancel', onPointerCancel);
  fab.addEventListener('pointerenter', onPointerEnter);
  fab.addEventListener('pointerleave', onPointerLeave);
  fab.addEventListener('focusin', onFocusIn);
  fab.addEventListener('focusout', onFocusOut);
  fab.addEventListener('click', onClick);
  win.addEventListener('blur', onWindowBlur);
  win.addEventListener('resize', onResize);

  applyDockedPosition(false);
  setIdle(true);

  return {
    getIdle: () => idle,
    getSide: () => side,
    destroy() {
      fab.removeEventListener('pointerdown', onPointerDown);
      fab.removeEventListener('pointermove', onPointerMove);
      fab.removeEventListener('pointerup', onPointerUp);
      fab.removeEventListener('pointercancel', onPointerCancel);
      fab.removeEventListener('pointerenter', onPointerEnter);
      fab.removeEventListener('pointerleave', onPointerLeave);
      fab.removeEventListener('focusin', onFocusIn);
      fab.removeEventListener('focusout', onFocusOut);
      fab.removeEventListener('click', onClick);
      win.removeEventListener('blur', onWindowBlur);
      win.removeEventListener('resize', onResize);
      if (resizeTimer) clearTimeout(resizeTimer);
    },
  };
}

