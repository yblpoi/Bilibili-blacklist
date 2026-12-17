import {
  pendingBatchItems,
  runBatchJob,
  summarizeBatchJob,
} from '../core/batch-job.js';
import { button, errorText, h, replaceChildren } from './dom.js';

function createSummaryLine(job, stageText) {
  const summary = summarizeBatchJob(job);
  const runningItem = job.items.find((item) => item.status === 'running');
  let detail = stageText;
  if (!detail) {
    if (runningItem) detail = `正在处理「${runningItem.name}」（UID ${runningItem.uid}）…`;
    else if (summary.pending > 0) detail = `还有 ${summary.pending} 位等待处理；每个请求前会按设置的等待时间等待。`;
    else detail = '正在整理结果…';
  }
  return {
    summary,
    counts: `共 ${summary.total} 位：成功 ${summary.success}，失败 ${summary.failed}，剩余 ${summary.pending + summary.running}`,
    detail,
  };
}

/**
 * One confirmation for an entire batch; the same modal then shows live
 * progress and a stop button. No per-UP dialogs are opened.
 */
export function openBatchBlockDialog(options) {
  const {
    job,
    storage,
    service,
    modals,
    toast,
    onJobUpdate = () => {},
    onClosed = () => {},
    resume = false,
  } = options;
  const pending = pendingBatchItems(job);
  if (pending.length === 0) {
    toast.show('没有待处理的候选 UP 主。', { type: 'info' });
    onClosed(job);
    return null;
  }

  let stageText = '';
  let stopRequested = false;
  let running = false;
  let finished = false;

  const confirmList = h('div', { class: 'bb-scroll-list' });
  for (const item of pending) {
    confirmList.appendChild(
      h(
        'div',
        { class: 'bb-list-row' },
        h(
          'div',
          { class: 'bb-list-row__main' },
          h('div', { class: 'bb-list-row__title', text: item.name }),
          h('div', { class: 'bb-list-row__meta', text: `UID ${item.uid}` }),
        ),
      ),
    );
  }

  const progressBox = h('div', { class: 'bb-batch-progress' });
  const content = h(
    'div',
    null,
    h('p', null, resume
      ? `将继续处理上次未完成批次中的 ${pending.length} 位 UP 主：`
      : `将拉黑以下 ${pending.length} 位 UP 主：`),
    confirmList,
    h('div', { class: 'bb-banner bb-banner--warn', style: { marginTop: '10px' } },
      '只需现在确认一次；之后不会为每个人再弹窗。每个请求前会按“设置 → 等待时间”中配置的区间随机等待（最低 0.5 秒），任意时刻最多 1 个请求。执行中可停止，停止会在当前请求完成后生效。',
    ),
    progressBox,
  );

  const cancelBtn = button('取消', { kind: 'ghost', autofocus: true });
  const confirmBtn = button(
    resume ? `继续拉黑剩余 ${pending.length} 位` : `确认拉黑 ${pending.length} 位`,
    { kind: 'danger' },
  );

  let modal = null;

  function renderProgress() {
    if (!modal) return;
    const { summary, counts, detail } = createSummaryLine(job, stageText);
    const total = Math.max(1, summary.total);
    const finishedCount = summary.success + summary.failed;
    const percent = Math.min(100, Math.round((finishedCount / total) * 100));
    replaceChildren(
      progressBox,
      h('div', { class: 'bb-meter', 'aria-hidden': 'true' },
        h('div', { class: 'bb-meter__fill', style: { width: `${percent}%` } }),
      ),
      h('div', { class: 'bb-progress', role: 'status', 'aria-live': 'polite' }, counts),
      h('p', { class: 'bb-hint', text: detail }),
    );
  }

  function finish(result) {
    finished = true;
    const summary = summarizeBatchJob(result);
    const done = result.status === 'done';
    modal.setDismissible(true);
    modal.setTitle(done ? '批量拉黑完成' : '批量拉黑已停止');
    const lines = [];
    lines.push(
      h('p', null, `共 ${summary.total} 位：成功 ${summary.success} 位，失败 ${summary.failed} 位，未处理 ${summary.pending} 位。`),
    );
    if (result.stopReason) {
      lines.push(h('div', { class: 'bb-banner bb-banner--warn' }, `停止原因：${result.stopReason}`));
    }
    const failed = result.items.filter((item) => item.status === 'failed');
    if (failed.length > 0) {
      const failedList = h('div', { class: 'bb-scroll-list' });
      for (const item of failed.slice(0, 30)) {
        failedList.appendChild(
          h(
            'div',
            { class: 'bb-list-row' },
            h(
              'div',
              { class: 'bb-list-row__main' },
              h('div', { class: 'bb-list-row__title', text: `${item.name}（UID ${item.uid}）` }),
              h('div', { class: 'bb-list-row__meta', text: item.errorMessage || '请求失败' }),
            ),
          ),
        );
      }
      lines.push(h('p', { class: 'bb-hint', text: '以下项目未成功（失败项不会自动重试）：' }), failedList);
    }
    replaceChildren(progressBox, ...lines);
    const closeBtn = button('关闭', { kind: 'primary' });
    closeBtn.addEventListener('click', () => modal.close());
    modal.setContent(progressBox);
    modal.setButtons([closeBtn]);
    if (done) {
      toast.show(
        summary.failed > 0
          ? `批量拉黑完成：成功 ${summary.success}，失败 ${summary.failed}`
          : `已拉黑 ${summary.success} 位 UP 主`,
        { type: summary.failed > 0 ? 'warning' : 'success' },
      );
    } else {
      toast.show('批量任务已停止，剩余项目已保存', { type: 'warning' });
    }
  }

  function finishWithError(error) {
    finished = true;
    modal.setDismissible(true);
    modal.setTitle('批量任务异常');
    replaceChildren(
      progressBox,
      h('div', { class: 'bb-banner bb-banner--error' }, `批量任务异常终止：${errorText(error)}`),
    );
    modal.setContent(progressBox);
    const closeBtn = button('关闭', { kind: 'primary' });
    closeBtn.addEventListener('click', () => modal.close());
    modal.setButtons([closeBtn]);
  }

  modal = modals.open({
    title: resume ? '继续批量拉黑' : '确认批量拉黑',
    content,
    buttons: [cancelBtn, confirmBtn],
    onClose: () => {
      onClosed(job);
    },
  });

  cancelBtn.addEventListener('click', () => {
    if (!running) modal.close();
  });

  confirmBtn.addEventListener('click', () => {
    if (running) return;
    running = true;
    modal.setDismissible(false);
    modal.setTitle('批量拉黑进行中');
    const stopBtn = button('停止', { kind: 'ghost' });
    stopBtn.addEventListener('click', () => {
      stopRequested = true;
      stopBtn.disabled = true;
      stopBtn.textContent = '将在当前请求完成后停止…';
      stageText = '已请求停止，等待当前请求完成…';
      renderProgress();
    });
    renderProgress();
    modal.setContent(progressBox);
    modal.setButtons([stopBtn]);

    const biliRequest = (kind, params) =>
      service.call(
        'bili.request',
        { kind, params },
        {
          onWait(waitMs) {
            const current = job.items.find((item) => item.status === 'running');
            stageText = `已取得发送许可，将在约 ${(waitMs / 1000).toFixed(1)} 秒后发送${current ? `「${current.name}」的` : ''}拉黑请求…`;
            renderProgress();
          },
          onSend() {
            const current = job.items.find((item) => item.status === 'running');
            stageText = `正在发送${current ? `「${current.name}」的` : ''}拉黑请求…`;
            renderProgress();
          },
        },
      );

    Promise.resolve()
      .then(() =>
        runBatchJob({
          job,
          storage,
          biliRequest,
          isStopRequested: () => stopRequested,
          onUpdate(value) {
            onJobUpdate(value);
            if (!value.items.some((item) => item.status === 'running')) stageText = '';
            renderProgress();
          },
        }),
      )
      .then((result) => {
        if (!finished) finish(result);
      })
      .catch((error) => {
        if (!finished) finishWithError(error);
      });
  });

  return modal;
}
