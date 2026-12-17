import { collectPageVideos, cleanInlineText } from '../core/page-data.js';
import { debounce } from './dom.js';

const ROW_STYLE_ID = 'bb-row-block-style';
const ROW_STYLE = String.raw`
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
html[data-bb-theme="dark"] .bb-row-block {
  border-color: #75465c !important;
  background: #3a2330 !important;
  color: #ffadc5 !important;
}
html[data-bb-theme="dark"] .bb-row-block:hover {
  border-color: #b86b89 !important;
  background: #4a2a3a !important;
  color: #ffd0de !important;
}
html[data-bb-theme="dark"] .bb-row-block[data-bb-blocked="1"] {
  border-color: #4b5668 !important;
  background: #2b323f !important;
  color: #a5afbf !important;
}
html[data-bb-theme="dark"] .bb-row-block:focus-visible {
  outline-color: rgba(100, 213, 255, .72) !important;
}
`;

function injectRowStyle(doc) {
  if (doc.getElementById(ROW_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = ROW_STYLE_ID;
  style.setAttribute('data-bb-style', 'row-block');
  style.textContent = ROW_STYLE;
  (doc.head || doc.documentElement).appendChild(style);
}

export function createCardScanner(options) {
  const { doc = document, onBlock, isKnownBlocked = () => false } = options;
  let observer = null;
  let intervalId = null;
  let destroyed = false;

  injectRowStyle(doc);

  function findExistingButton(ownerAnchor) {
    const parent = ownerAnchor.parentElement;
    if (!parent) return null;
    for (const child of parent.children) {
      if (child !== ownerAnchor && child.matches?.('button[data-bb-row-btn]')) return child;
    }
    return null;
  }

  function renderButton(button, data) {
    const blocked = Boolean(isKnownBlocked(data.uid));
    button.dataset.bbUid = data.uid;
    button.dataset.bbName = data.authorName;
    button.dataset.bbTitle = data.title;
    button.dataset.bbBlocked = blocked ? '1' : '0';
    button.textContent = blocked ? '已拉黑' : '拉黑';
    button.setAttribute('aria-label', blocked
      ? `${data.authorName} 已记录为拉黑状态，点击可再次确认拉黑`
      : `拉黑 UP 主 ${data.authorName}`);
    button.title = blocked
      ? '本地记录：已拉黑。若已在 B 站解除拉黑，可再次点击确认拉黑。'
      : `拉黑 UP 主 ${data.authorName}（需确认）`;
  }

  function createRowButton(data) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'bb-row-block';
    button.dataset.bbRowBtn = '1';
    renderButton(button, data);
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      const uid = button.dataset.bbUid || '';
      const name = cleanInlineText(button.dataset.bbName || '', 60);
      if (!uid) return;
      onBlock({
        uid,
        name,
        title: cleanInlineText(button.dataset.bbTitle || '', 180),
        href: `https://space.bilibili.com/${uid}`,
        button,
      });
    });
    return button;
  }

  function scan() {
    if (destroyed || !doc.documentElement) return 0;
    injectRowStyle(doc);
    const videos = collectPageVideos(doc);
    let added = 0;
    for (const video of videos) {
      const ownerAnchor = video.ownerAnchor;
      if (!ownerAnchor?.parentElement) continue;
      let button = findExistingButton(ownerAnchor);
      if (!button) {
        button = createRowButton(video);
        ownerAnchor.insertAdjacentElement('afterend', button);
        added += 1;
      } else if (
        button.dataset.bbUid !== video.uid ||
        button.dataset.bbName !== video.authorName ||
        button.dataset.bbTitle !== video.title ||
        button.dataset.bbBlocked !== (isKnownBlocked(video.uid) ? '1' : '0')
      ) {
        // Vue may recycle the card DOM. Keep the button's data in sync.
        renderButton(button, video);
      }
    }
    return added;
  }

  const scheduledScan = debounce(scan, 120);

  function start() {
    if (destroyed) return;
    scan();
    if (doc.documentElement && typeof MutationObserver === 'function') {
      observer = new MutationObserver(scheduledScan);
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    }
    intervalId = setInterval(scan, 3000);
  }

  function markBlocked(uid) {
    const target = String(uid);
    for (const button of doc.querySelectorAll('button[data-bb-row-btn]')) {
      if (button.dataset.bbUid !== target) continue;
      button.dataset.bbBlocked = '1';
      const name = button.dataset.bbName || target;
      button.textContent = '已拉黑';
      button.setAttribute('aria-label', `${name} 已记录为拉黑状态，点击可再次确认拉黑`);
      button.title = '本地记录：已拉黑。若已在 B 站解除拉黑，可再次点击确认拉黑。';
    }
  }

  function markUnblocked(uid) {
    const target = String(uid);
    for (const button of doc.querySelectorAll('button[data-bb-row-btn]')) {
      if (button.dataset.bbUid !== target) continue;
      button.dataset.bbBlocked = '0';
      const name = button.dataset.bbName || target;
      button.textContent = '拉黑';
      button.setAttribute('aria-label', `拉黑 UP 主 ${name}`);
      button.title = `拉黑 UP 主 ${name}（需确认）`;
    }
  }

  function refreshAll() {
    for (const button of doc.querySelectorAll('button[data-bb-row-btn]')) {
      const uid = button.dataset.bbUid || '';
      const blocked = Boolean(uid && isKnownBlocked(uid));
      button.dataset.bbBlocked = blocked ? '1' : '0';
      button.textContent = blocked ? '已拉黑' : '拉黑';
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
