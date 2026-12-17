import { describeBiliError } from '../core/bilibili.js';
import { cleanInlineText } from '../core/page-data.js';
import { button, errorText, h } from './dom.js';

/**
 * Single-UP confirmation flow. All blocking actions initiated from a card
 * button go through this explicit dialog; the request itself is executed by
 * the trusted, globally rate-limited Bilibili executor.
 */
export function openSingleBlockDialog(options) {
  const {
    uid,
    name,
    href,
    isKnownBlocked = false,
    service,
    modals,
    toast,
    onBlocked,
  } = options;
  const safeUid = String(uid).replace(/\D/g, '');
  const safeName = cleanInlineText(name, 60) || `UID ${safeUid}`;
  const safeHref = href || `https://space.bilibili.com/${safeUid}`;
  let submitting = false;

  const progressEl = h('div', {
    class: 'bb-progress',
    role: 'status',
    'aria-live': 'polite',
    hidden: true,
  });
  const errorEl = h('p', { class: 'bb-error-text', role: 'alert', hidden: true });

  const content = h(
    'div',
    { class: 'bb-confirm-content' },
    h('p', null, '将拉黑 UP 主 ', h('strong', { text: `「${safeName}」` }), '。'),
    h(
      'dl',
      { class: 'bb-kv' },
      h('dt', null, 'UID'),
      h('dd', null, safeUid),
      h('dt', null, '主页'),
      h(
        'dd',
        null,
        h('a', {
          class: 'bb-link',
          href: safeHref,
          target: '_blank',
          rel: 'noopener noreferrer',
        }, safeHref),
      ),
    ),
    isKnownBlocked
      ? h('div', { class: 'bb-banner bb-banner--warn' }, '本地记录显示你之前已拉黑该 UP 主；如果已在 B 站解除拉黑，可以再次拉黑。')
      : null,
    h('p', { class: 'bb-hint' },
      '确认后，脚本会在 B 站请求前按“设置 → 等待时间”里配置的区间串行等待（最短不低于 0.5 秒），再发送拉黑请求；期间不能关闭此对话框。拉黑后的内容展示与互动限制遵循 B 站黑名单规则，可在 B 站手动解除。',
    ),
    progressEl,
    errorEl,
  );

  const cancelBtn = button('取消', { kind: 'ghost', autofocus: true });
  const confirmBtn = button('确认拉黑', { kind: 'danger' });
  const modal = modals.open({
    title: '确认拉黑 UP 主',
    content,
    buttons: [cancelBtn, confirmBtn],
  });

  cancelBtn.addEventListener('click', () => {
    if (!submitting) modal.close();
  });

  confirmBtn.addEventListener('click', async () => {
    if (submitting) return;
    submitting = true;
    modal.setDismissible(false);
    cancelBtn.disabled = true;
    confirmBtn.disabled = true;
    confirmBtn.textContent = '正在准备请求…';
    errorEl.hidden = true;
    progressEl.hidden = false;
    progressEl.className = 'bb-progress';
    progressEl.textContent = '正在进入全局限速队列…';

    try {
      const result = await service.call(
        'bili.request',
        { kind: 'relation.modify', params: { uid: safeUid, act: 5 } },
        {
          onWait(waitMs) {
            progressEl.textContent = `已取得发送许可，将在约 ${(waitMs / 1000).toFixed(1)} 秒后发送拉黑请求…`;
          },
          onSend() {
            progressEl.textContent = '正在发送拉黑请求…';
          },
        },
      );
      if (!result || result.code !== 0) {
        const message = result
          ? describeBiliError(result.code, result.message)
          : 'B 站没有返回有效结果。';
        throw new Error(message);
      }
      modal.close();
      toast.show(`已拉黑「${safeName}」`, { type: 'success' });
      onBlocked?.({ uid: safeUid, name: safeName, href: safeHref });
    } catch (error) {
      progressEl.hidden = true;
      errorEl.textContent = `拉黑未完成：${errorText(error)}`;
      errorEl.hidden = false;
      modal.setDismissible(true);
      cancelBtn.disabled = false;
      confirmBtn.disabled = false;
      confirmBtn.textContent = '重试拉黑';
      submitting = false;
    }
  });

  return modal;
}
