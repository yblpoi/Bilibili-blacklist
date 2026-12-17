import {
  clearCleanupRun,
  clearCleanupScan,
  confirmedCleanupCandidates,
  createCleanupRun,
  createCleanupScanState,
  loadCleanupRun,
  loadCleanupScan,
  pendingCleanupRunItems,
  recoverInterruptedCleanupRun,
  recoverInterruptedCleanupScan,
  runCleanupScan,
  saveCleanupRun,
  saveCleanupScan,
  summarizeCleanupRun,
  summarizeCleanupScan,
} from '../core/cleanup.js';
import {
  button,
  errorText,
  h,
  replaceChildren,
} from './dom.js';
import {
  openCleanupRemovalDialog,
} from './cleanup-removal-dialog.js';

function describeScanState(state, running, stageText) {
  if (!state) return '尚未扫描。';
  const summary = summarizeCleanupScan(state);
  let status = '';
  if (summary.status === 'scanning' || (running && summary.pagesFetched === 0)) {
    const current = summary.pagesFetched === 0 ? 1 : Math.min(summary.pagesFetched + 1, Math.max(1, summary.pageCount));
    if (summary.total > 0) {
      status = `正在读取黑名单：第 ${current} / ${summary.pageCount} 页，已读取 ${summary.seen} / ${summary.total} 人，发现 ${summary.listCandidates} 个名称匹配候选…`;
    } else {
      status = '正在读取黑名单第 1 页…';
    }
  } else if (summary.status === 'verifying' || running) {
    status = `正在复核资料卡：${summary.verifyIndex} / ${summary.listCandidates}，已确认 ${summary.confirmed} 个，待复核 ${summary.uncertain} 个…`;
  } else if (summary.status === 'ready') {
    status = `扫描完成：读取 ${summary.total} 人（${summary.pagesFetched} 页），确认已注销 ${summary.confirmed} 个，待复核 ${summary.uncertain} 个。`;
  } else if (summary.status === 'paused') {
    if (state.lastError) {
      status = `扫描已暂停：${state.lastError}`;
    } else {
      status = `扫描已暂停：已读取 ${summary.seen} / ${summary.total} 人，已复核 ${summary.verifyIndex} / ${summary.listCandidates} 个候选。点击“继续扫描”可接着进行。`;
    }
  } else if (summary.status === 'error') {
    status = state.lastError || '扫描失败。';
  } else {
    status = '尚未扫描。';
  }
  if (running && stageText) status += ` ${stageText}`;
  return status;
}

export function createCleanupView(options = {}) {
  const {
    storage,
    service,
    modals,
    toast,
    onUnblocked,
  } = options;

  let scanState = null;
  let cleanupRun = null;
  let scanRunning = false;
  let stopRequested = false;
  let stopping = false;
  let stageText = '';
  let removalDialogOpen = false;
  let selectedCleanupUids = new Set();

  const runSlot = h('div', { class: 'bb-cleanup-run-slot' });
  const resultsSlot = h('div', { class: 'bb-cleanup-results-slot' });
  const scanStatusEl = h('div', {
    class: 'bb-progress',
    role: 'status',
    'aria-live': 'polite',
    hidden: true,
  });
  const scanErrorEl = h('p', { class: 'bb-error-text', role: 'alert', hidden: true });
  const scanBtn = button('扫描已注销账号', { kind: 'primary' });
  const stopScanBtn = button('停止扫描', { kind: 'ghost', hidden: true });
  const resetScanBtn = button('重置扫描进度', { kind: 'ghost', className: 'bb-btn--small', hidden: true });

  const root = h(
    'div',
    { class: 'bb-cleanup' },
    h(
      'div',
      { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, '清理已注销的黑名单账号'),
      h('p', { class: 'bb-hint' },
        '先只读扫描黑名单与候选资料卡，再把确认已注销的账号给你审核。判定很保守：只有黑名单昵称和资料卡都明确为“账号已注销”（或资料接口明确返回账号不存在）的账号才会进入可清理列表；网络异常、限流或名称不一致都只记为待复核，不会清理。',
      ),
      h('div', { class: 'bb-banner', style: { marginTop: '10px' } },
        '扫描和清理都会进入同一个全局限速队列：每次 B 站请求前按“设置 → 等待时间”中配置的区间随机等待（最短不低于 500ms），任意时刻最多 1 个请求。扫描可随时停止并续跑。',
      ),
      h('div', { class: 'bb-toolbar', style: { marginTop: '10px' } }, scanBtn, stopScanBtn, resetScanBtn),
      scanStatusEl,
      scanErrorEl,
    ),
    runSlot,
    resultsSlot,
    h('div', { class: 'bb-note' },
      '清理是一个不可在 B 站侧恢复的操作。扫描完成后不会自动清理；你需要勾选或全选已确认注销的账号，点击“清理所选”并在弹窗中确认一次。取消、停止或关闭弹窗都不会发送清理请求；停止只在当前请求完成后生效。',
    ),
  );

  function recoverStoredState() {
    scanState = loadCleanupScan(storage);
    if (scanState) {
      const recovered = recoverInterruptedCleanupScan(scanState);
      if (recovered.changed) {
        scanState = recovered.state;
        saveCleanupScan(storage, scanState);
      }
    }
    cleanupRun = loadCleanupRun(storage);
    if (cleanupRun) {
      const recovered = recoverInterruptedCleanupRun(cleanupRun);
      if (recovered.changed) {
        cleanupRun = recovered.run;
        saveCleanupRun(storage, cleanupRun);
      }
      if (cleanupRun.status === 'done' || pendingCleanupRunItems(cleanupRun).length === 0) {
        clearCleanupRun(storage);
        cleanupRun = null;
      }
    }
    pruneSelection();
  }

  function pruneSelection() {
    if (!scanState || scanState.status !== 'ready') {
      selectedCleanupUids.clear();
      return;
    }
    const confirmed = new Set(confirmedCleanupCandidates(scanState).map((item) => String(item.uid)));
    for (const uid of Array.from(selectedCleanupUids)) {
      if (!confirmed.has(uid)) selectedCleanupUids.delete(uid);
    }
  }

  function hasPendingRun() {
    return Boolean(cleanupRun && pendingCleanupRunItems(cleanupRun).length > 0);
  }

  function renderRunBanner() {
    if (!removalDialogOpen) {
      cleanupRun = loadCleanupRun(storage);
      if (cleanupRun) {
        const recovered = recoverInterruptedCleanupRun(cleanupRun);
        if (recovered.changed) {
          cleanupRun = recovered.run;
          saveCleanupRun(storage, cleanupRun);
        }
      }
    }
    replaceChildren(runSlot);
    if (!cleanupRun) return;
    const pending = pendingCleanupRunItems(cleanupRun);
    if (pending.length === 0) return;
    const summary = summarizeCleanupRun(cleanupRun);
    const continueBtn = button('继续清理剩余', { kind: 'primary', className: 'bb-btn--small' });
    const dropBtn = button('放弃队列', { kind: 'ghost', className: 'bb-btn--small' });
    continueBtn.addEventListener('click', () => {
      if (removalDialogOpen || !cleanupRun) return;
      openRemovalForRun(cleanupRun, { resume: true });
    });
    dropBtn.addEventListener('click', () => {
      if (removalDialogOpen) return;
      clearCleanupRun(storage);
      cleanupRun = null;
      renderRunBanner();
      renderScanControls();
      renderResults();
      toast.show('已放弃未完成的清理队列；已成功清理的账号不会恢复。', { type: 'info' });
    });
    runSlot.appendChild(
      h(
        'div',
        { class: 'bb-banner bb-banner--warn' },
        h('div', null,
          `上次清理未完成：成功 ${summary.success}，失败 ${summary.failed}，剩余 ${summary.pending + summary.running}。`,
        ),
        cleanupRun.stopReason ? h('div', { class: 'bb-hint', text: cleanupRun.stopReason }) : null,
        h('div', { class: 'bb-toolbar', style: { marginTop: '7px' } }, continueBtn, dropBtn),
      ),
    );
  }

  function renderScanControls() {
    const pendingRun = hasPendingRun();
    const state = scanState;
    scanBtn.disabled = scanRunning || pendingRun;
    scanBtn.textContent = scanRunning
      ? '扫描中…'
      : !state
        ? '扫描已注销账号'
        : state.status === 'ready'
          ? '重新扫描'
          : '继续扫描';
    stopScanBtn.hidden = !scanRunning;
    stopScanBtn.disabled = stopping;
    stopScanBtn.textContent = stopping ? '等待当前请求完成…' : '停止扫描';
    resetScanBtn.hidden = scanRunning || !scanState;
    resetScanBtn.disabled = scanRunning || pendingRun;
    scanStatusEl.hidden = !scanState && !scanRunning;
    if (!scanStatusEl.hidden) {
      scanStatusEl.textContent = describeScanState(scanState, scanRunning, stageText);
      scanStatusEl.className =
        scanState?.status === 'paused' && scanState?.lastError
          ? 'bb-progress bb-progress--error'
          : scanState?.status === 'ready' && !scanRunning
            ? 'bb-progress bb-progress--success'
            : 'bb-progress';
    }
  }

  function updateCleanupSelectionUi(controls) {
    const confirmed = scanState ? confirmedCleanupCandidates(scanState) : [];
    const selected = confirmed.filter((item) => selectedCleanupUids.has(String(item.uid)));
    for (const [uid, checkbox] of controls.checkboxes) {
      checkbox.checked = selectedCleanupUids.has(uid);
    }
    controls.selectAll.checked = confirmed.length > 0 && selected.length === confirmed.length;
    controls.selectAll.indeterminate = selected.length > 0 && selected.length < confirmed.length;
    controls.countEl.textContent = `已选 ${selected.length} / ${confirmed.length} 个已确认注销账号`;
    controls.cleanBtn.textContent = `清理所选（${selected.length}）`;
    controls.cleanBtn.disabled =
      selected.length === 0 || removalDialogOpen || hasPendingRun();
  }

  function renderResults() {
    replaceChildren(resultsSlot);
    if (!scanState || scanState.status !== 'ready') return;
    const confirmed = confirmedCleanupCandidates(scanState);
    const uncertain = (scanState.verified || []).filter((item) => item.status === 'uncertain');

    if (confirmed.length === 0) {
      resultsSlot.appendChild(
        h(
          'div',
          { class: 'bb-card bb-card--soft' },
          h('h3', { class: 'bb-section-title' }, '已确认注销（0）'),
          h('div', { class: 'bb-empty' }, '没有发现同时通过黑名单昵称与资料卡确认的已注销账号。待复核账号不会被清理。'),
        ),
      );
    } else {
      const checkboxes = new Map();
      const selectAll = h('input', { type: 'checkbox', 'aria-label': '全选已确认注销账号' });
      const countEl = h('span', { class: 'bb-selected-count' });
      const cleanBtn = button('清理所选（0）', { kind: 'danger' });
      const controls = { checkboxes, selectAll, countEl, cleanBtn };
      selectAll.addEventListener('change', () => {
        if (selectAll.checked) {
          for (const item of confirmed) selectedCleanupUids.add(String(item.uid));
        } else {
          selectedCleanupUids.clear();
        }
        updateCleanupSelectionUi(controls);
      });
      cleanBtn.addEventListener('click', startCleanupSelected);
      const list = h('div', { class: 'bb-scroll-list', style: { maxHeight: '250px' } });
      for (const item of confirmed) {
        const uid = String(item.uid);
        const checkbox = h('input', {
          type: 'checkbox',
          checked: selectedCleanupUids.has(uid),
          'aria-label': `选择清理 UID ${uid}`,
        });
        checkboxes.set(uid, checkbox);
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) selectedCleanupUids.add(uid);
          else selectedCleanupUids.delete(uid);
          updateCleanupSelectionUi(controls);
        });
        list.appendChild(
          h(
            'label',
            { class: 'bb-list-row' },
            checkbox,
            h(
              'div',
              { class: 'bb-list-row__main' },
              h(
                'div',
                { class: 'bb-candidate-head' },
                h('strong', { text: '账号已注销' }),
                h('span', { class: 'bb-muted', text: `UID ${uid}` }),
                h('span', { class: 'bb-badge bb-badge--danger', text: '已确认注销' }),
              ),
              h('div', { class: 'bb-list-row__meta', text: item.reason || '黑名单与资料卡均确认已注销' }),
            ),
          ),
        );
      }
      resultsSlot.appendChild(
        h(
          'div',
          { class: 'bb-card' },
          h('h3', { class: 'bb-section-title' }, `已确认注销（${confirmed.length}）`),
          h('p', { class: 'bb-hint' },
            '默认不预选。勾选或全选后点击“清理所选”，将弹出一次确认窗；确认后逐个取消拉黑。',
          ),
          h('div', { class: 'bb-toolbar', style: { marginTop: '9px' } },
            h('label', { class: 'bb-checkline' }, selectAll, '全选已确认注销账号'),
            countEl,
          ),
          list,
          h('div', { class: 'bb-toolbar', style: { marginTop: '10px', justifyContent: 'flex-end' } }, cleanBtn),
        ),
      );
      updateCleanupSelectionUi(controls);
    }

    if (uncertain.length > 0) {
      const details = h(
        'details',
        { class: 'bb-card bb-card--soft' },
        h('summary', { class: 'bb-label', style: { cursor: 'pointer', marginBottom: '0' } },
          `待复核（${uncertain.length} 个，不参与清理）`,
        ),
      );
      const uncertainList = h('div', { class: 'bb-scroll-list', style: { maxHeight: '180px', marginTop: '8px' } });
      for (const item of uncertain) {
        uncertainList.appendChild(
          h(
            'div',
            { class: 'bb-list-row' },
            h(
              'div',
              { class: 'bb-list-row__main' },
              h('div', { class: 'bb-list-row__title', text: `UID ${item.uid} · ${item.name || '未知名称'}` }),
              h('div', { class: 'bb-list-row__meta', text: item.reason || '未确认注销' }),
            ),
          ),
        );
      }
      details.appendChild(uncertainList);
      resultsSlot.appendChild(details);
    }
  }

  function openRemovalForRun(run, { resume }) {
    if (removalDialogOpen) return;
    removalDialogOpen = true;
    openCleanupRemovalDialog({
      run,
      storage,
      service,
      modals,
      toast,
      resume,
      onRunUpdate(updated) {
        for (const item of updated.items) {
          if (item.status !== 'success') continue;
          const uid = String(item.uid);
          selectedCleanupUids.delete(uid);
          if (scanState) {
            const before = scanState.verified.length;
            scanState.verified = scanState.verified.filter((entry) => String(entry.uid) !== uid);
            scanState.listCandidates = scanState.listCandidates.filter((entry) => String(entry.uid) !== uid);
            if (scanState.verified.length !== before) saveCleanupScan(storage, scanState);
          }
          onUnblocked?.(uid);
        }
        cleanupRun = updated;
      },
      onClosed() {
        removalDialogOpen = false;
        const stored = loadCleanupRun(storage);
        if (stored && stored.status === 'done') {
          clearCleanupRun(storage);
          cleanupRun = null;
        } else {
          cleanupRun = stored;
        }
        renderRunBanner();
        renderScanControls();
        renderResults();
      },
    });
  }

  function startCleanupSelected() {
    if (removalDialogOpen) return;
    if (hasPendingRun()) {
      toast.show('请先处理上方未完成的清理队列。', { type: 'warning' });
      return;
    }
    if (!scanState || scanState.status !== 'ready') return;
    const selected = confirmedCleanupCandidates(scanState).filter((item) =>
      selectedCleanupUids.has(String(item.uid)),
    );
    if (selected.length === 0) return;
    let run;
    try {
      run = createCleanupRun({
        items: selected.map((item) => ({ uid: item.uid, name: item.name || '账号已注销' })),
      });
    } catch (error) {
      toast.show(errorText(error), { type: 'error' });
      return;
    }
    openRemovalForRun(run, { resume: false });
  }

  async function handleScanClick() {
    if (scanRunning) return;
    if (hasPendingRun()) {
      toast.show('请先继续或放弃上方未完成的清理队列，再开始扫描。', { type: 'warning' });
      return;
    }
    scanErrorEl.hidden = true;
    scanErrorEl.textContent = '';
    if (!scanState) {
      scanState = loadCleanupScan(storage);
      if (scanState) {
        const recovered = recoverInterruptedCleanupScan(scanState);
        if (recovered.changed) {
          scanState = recovered.state;
          saveCleanupScan(storage, scanState);
        }
      }
    }
    if (!scanState || scanState.status === 'ready') {
      scanState = createCleanupScanState();
      saveCleanupScan(storage, scanState);
      selectedCleanupUids.clear();
    }
    scanRunning = true;
    stopping = false;
    stopRequested = false;
    stageText = '';
    renderAll();

    const biliRequest = (kind, params) =>
      service.call(
        'bili.request',
        { kind, params },
        {
          onWait(waitMs) {
            if (stopping) return;
            stageText = `全局限速队列：将在约 ${(waitMs / 1000).toFixed(1)} 秒后发送下一次 B 站请求…`;
            renderScanControls();
          },
          onSend() {
            if (stopping) return;
            stageText = '正在请求 B 站接口…';
            renderScanControls();
          },
        },
      );

    try {
      const result = await runCleanupScan({
        state: scanState,
        storage,
        biliRequest,
        isStopRequested: () => stopRequested,
        onUpdate(updated) {
          scanState = updated;
          stageText = '';
          renderAll();
        },
      });
      scanState = result;
      stageText = '';
      scanRunning = false;
      stopping = false;
      stopRequested = false;
      renderAll();
      const summary = summarizeCleanupScan(scanState);
      if (summary.status === 'ready') {
        toast.show(
          summary.confirmed > 0
            ? `扫描完成：确认 ${summary.confirmed} 个已注销账号`
            : '扫描完成：没有发现已确认注销的账号',
          { type: summary.confirmed > 0 ? 'success' : 'info' },
        );
      } else if (scanState.lastError) {
        toast.show('扫描已暂停，请查看状态说明后继续', { type: 'warning' });
      } else if (summary.status === 'paused') {
        toast.show('扫描已暂停，可点击“继续扫描”接着进行', { type: 'info' });
      }
    } catch (error) {
      scanRunning = false;
      stopping = false;
      stopRequested = false;
      stageText = '';
      scanErrorEl.textContent = `扫描异常：${errorText(error)}`;
      scanErrorEl.hidden = false;
      renderAll();
    }
  }

  scanBtn.addEventListener('click', () => {
    void handleScanClick();
  });
  stopScanBtn.addEventListener('click', () => {
    if (!scanRunning) return;
    stopRequested = true;
    stopping = true;
    stageText = '已请求停止，等待当前请求完成后暂停…';
    renderScanControls();
  });
  resetScanBtn.addEventListener('click', () => {
    if (scanRunning || hasPendingRun()) return;
    clearCleanupScan(storage);
    scanState = null;
    selectedCleanupUids.clear();
    scanErrorEl.hidden = true;
    stageText = '';
    renderAll();
    toast.show('已重置扫描进度', { type: 'info' });
  });

  function renderAll() {
    renderRunBanner();
    renderScanControls();
    renderResults();
  }

  function refresh() {
    if (!scanRunning && !removalDialogOpen) recoverStoredState();
    else pruneSelection();
    renderAll();
  }

  refresh();

  return { element: root, refresh };
}
