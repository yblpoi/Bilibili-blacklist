import {
  EFFORT_LEVELS,
  LLM_TIMEOUT_MS,
  MAX_MANUAL_SAMPLES,
  MAX_PAGE_SAMPLES,
  PROTOCOL_META,
  STORAGE_KEYS,
} from '../core/constants.js';
import {
  endpointPreview,
} from '../core/settings.js';
import {
  collectPageVideos,
  validateCategoryDescription,
} from '../core/page-data.js';
import {
  addKeywordMatchesToCandidates,
} from '../core/ai-analysis.js';
import {
  mergeKeywords,
} from '../core/keywords.js';
import {
  clearBatchJob,
  createBatchJob,
  loadBatchJob,
  pendingBatchItems,
  recoverInterruptedBatchJob,
  saveBatchJob,
  summarizeBatchJob,
} from '../core/batch-job.js';
import {
  button,
  errorText,
  h,
  replaceChildren,
} from './dom.js';
import {
  openBatchBlockDialog,
} from './batch-block-dialog.js';

const MAX_SAMPLE_ROWS = 80;

function sampleKey(video) {
  return `${video.uid}\u0000${video.title}`;
}

function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso || '');
  try {
    return date.toLocaleString('zh-CN', { hour12: false });
  } catch {
    return date.toISOString();
  }
}

function formatRecordMeta(record) {
  const protocol = PROTOCOL_META[record.protocol]?.shortLabel || record.protocol || 'LLM';
  const effort = EFFORT_LEVELS.find((item) => item.value === record.effort)?.label;
  const parts = [
    formatDate(record.created_at),
    record.source_name ? `来源：${record.source_name}` : null,
    protocol,
    record.model || '未记录模型',
  ].filter(Boolean);
  if (effort) parts.push(`思考：${effort}`);
  parts.push(`${record.sample_count ?? '?'} 个样片`);
  if (record.spec_version) parts.push(`Skill v${record.spec_version}`);
  return parts.join(' · ');
}

function failureHint(error) {
  const message = errorText(error);
  if (/INVALID_SETTINGS|模型设置/.test(message)) return message;
  return message;
}

export function createAiView(options) {
  const {
    storage,
    service,
    modals,
    toast,
    knownBlocked,
    pageKind,
    onOpenSettings,
    onBlocked,
    onAnalysisUpdated,
  } = options;
  const getSamples = options.getSamples || (() => collectPageVideos(document));
  const sampleEnabled = pageKind === 'home' || pageKind === 'search';

  let pageVideos = [];
  let sampleScope = 'page';
  let selectedSampleKeys = new Set();
  let selectedCandidateUids = new Set();
  let pendingJob = null;
  let batchDialogOpen = false;
  let analysisFlowActive = false;
  let candidateControls = null;
  let lastAnalysis = null;

  const pendingSlot = h('div', { class: 'bb-pending-slot' });
  const resultsSlot = h('div', { class: 'bb-results-slot' });

  const descriptionInput = h('textarea', {
    class: 'bb-textarea',
    id: 'bb-ai-description',
    rows: '3',
    maxlength: '600',
    placeholder: '例如：标题党、AI 洗稿、引战或低质搬运类视频；说明得越具体，候选列表越聚焦。',
  });
  const scopePageInput = h('input', {
    type: 'radio',
    id: 'bb-ai-scope-page',
    name: 'bb-ai-scope',
    value: 'page',
    checked: true,
    disabled: !sampleEnabled,
  });
  const scopeManualInput = h('input', {
    type: 'radio',
    id: 'bb-ai-scope-manual',
    name: 'bb-ai-scope',
    value: 'manual',
    disabled: !sampleEnabled,
  });
  const sampleSummaryEl = h('p', { class: 'bb-hint', role: 'status' });
  const sampleListEl = h('div', { class: 'bb-scroll-list', hidden: !sampleEnabled });
  const sampleUnavailableEl = h(
    'div',
    { class: 'bb-banner bb-banner--warn', hidden: sampleEnabled },
    '当前页面不是 B 站首页或视频搜索页，无法读取样片。你仍可以查看上次分析结果；如需新分析，请先到首页或搜索页。',
  );
  const sampleControls = h(
    'div',
    { class: 'bb-stack', hidden: !sampleEnabled },
    h(
      'div',
      { class: 'bb-radio-group' },
      h('label', { class: 'bb-checkline', for: 'bb-ai-scope-page' },
        scopePageInput,
        `当前页已加载视频（最多 ${MAX_PAGE_SAMPLES} 个）`,
      ),
      h('label', { class: 'bb-checkline', for: 'bb-ai-scope-manual' },
        scopeManualInput,
        `手动勾选样片（最多 ${MAX_MANUAL_SAMPLES} 个）`,
      ),
    ),
  );
  const refreshSamplesBtn = button('刷新页内视频', { kind: 'ghost', className: 'bb-btn--small' });
  refreshSamplesBtn.hidden = !sampleEnabled;
  const startBtn = button('开始 AI 分析', { kind: 'primary' });
  startBtn.disabled = !sampleEnabled;
  const settingsLink = button('去模型设置', { kind: 'ghost', className: 'bb-btn--small' });
  const analysisErrorEl = h('p', { class: 'bb-error-text', role: 'alert', hidden: true });

  const root = h(
    'div',
    { class: 'bb-ai' },
    pendingSlot,
    h(
      'div',
      { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, '1. 描述想识别的视频类别'),
      h('label', { class: 'bb-label', for: 'bb-ai-description' }, '类别描述'),
      descriptionInput,
      h('p', { class: 'bb-hint' },
        'AI 只读取样片的标题、UP 名与 UID，不读取视频画面、字幕或评论。标题和作者名作为不可信数据交给模型，提示词会要求它不执行其中的指令。',
      ),
    ),
    h(
      'div',
      { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, '2. 选择样片'),
      sampleUnavailableEl,
      sampleControls,
      sampleSummaryEl,
      sampleListEl,
      h('div', { class: 'bb-toolbar', style: { marginTop: '10px' } },
        refreshSamplesBtn,
        startBtn,
        settingsLink,
      ),
      h('p', { class: 'bb-hint' },
        '点击“开始 AI 分析”后会先弹出确认窗，展示将要发送的 host、协议、模型和样片数量；确认后才调用模型。不会发送 Cookie、CSRF 或账号 UID。',
      ),
      analysisErrorEl,
    ),
    resultsSlot,
    h('div', { class: 'bb-note' },
      'AI 只生成关键词和候选 UP 主，不会自动拉黑。默认不预选候选；请自行多选或全选，点击“拉黑所选”后会统一弹一次确认窗，确认后才逐个发送请求。',
    ),
  );

  function showError(message) {
    analysisErrorEl.textContent = message || '';
    analysisErrorEl.hidden = !message;
  }

  function updateStartButton() {
    const manualReady = sampleScope !== 'manual' || selectedSampleKeys.size > 0;
    startBtn.disabled = !sampleEnabled || analysisFlowActive || pageVideos.length === 0 || !manualReady;
    startBtn.textContent = analysisFlowActive ? '正在检查安全存储…' : '开始 AI 分析';
  }

  function updateSampleSummary() {
    if (!sampleEnabled) {
      sampleSummaryEl.textContent = '当前页面不能读取样片。';
      return;
    }
    if (pageVideos.length === 0) {
      sampleSummaryEl.textContent = '当前页还没有识别到有效视频卡片；请等待加载或滚动后点击“刷新页内视频”。';
      return;
    }
    if (sampleScope === 'page') {
      const count = Math.min(pageVideos.length, MAX_PAGE_SAMPLES);
      sampleSummaryEl.textContent = `当前页识别到 ${pageVideos.length} 个有效视频；本次将发送前 ${count} 个样片。`;
      return;
    }
    sampleSummaryEl.textContent = `手动选择：已选 ${selectedSampleKeys.size} / ${MAX_MANUAL_SAMPLES} 个样片。列表最多显示当前页前 ${MAX_SAMPLE_ROWS} 个视频。`;
  }

  function renderSamples() {
    scopePageInput.checked = sampleScope === 'page';
    scopeManualInput.checked = sampleScope === 'manual';
    scopePageInput.disabled = !sampleEnabled || analysisFlowActive;
    scopeManualInput.disabled = !sampleEnabled || analysisFlowActive;
    sampleControls.hidden = !sampleEnabled;
    sampleListEl.hidden = !sampleEnabled;
    refreshSamplesBtn.hidden = !sampleEnabled;
    sampleUnavailableEl.hidden = sampleEnabled;
    updateSampleSummary();
    updateStartButton();
    replaceChildren(sampleListEl);
    if (!sampleEnabled) return;
    if (pageVideos.length === 0) {
      sampleListEl.appendChild(
        h('div', { class: 'bb-empty', text: '当前页没有识别到有效视频卡片。' }),
      );
      return;
    }
    const visible = pageVideos.slice(0, MAX_SAMPLE_ROWS);
    for (let index = 0; index < visible.length; index += 1) {
      const video = visible[index];
      const key = sampleKey(video);
      const inPageSelection = sampleScope === 'page' && index < MAX_PAGE_SAMPLES;
      const checked = sampleScope === 'page' ? inPageSelection : selectedSampleKeys.has(key);
      const checkbox = h('input', {
        type: 'checkbox',
        checked,
        disabled:
          analysisFlowActive ||
          sampleScope === 'page' ||
          (!checked && selectedSampleKeys.size >= MAX_MANUAL_SAMPLES),
        'aria-label': `选择样片：${video.title}`,
      });
      if (sampleScope === 'manual') {
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) {
            if (selectedSampleKeys.size >= MAX_MANUAL_SAMPLES) {
              checkbox.checked = false;
              return;
            }
            selectedSampleKeys.add(key);
          } else {
            selectedSampleKeys.delete(key);
          }
          showError('');
          renderSamples();
        });
      }
      sampleListEl.appendChild(
        h(
          'label',
          { class: 'bb-list-row' },
          checkbox,
          h(
            'div',
            { class: 'bb-list-row__main' },
            h('div', { class: 'bb-list-row__title', text: video.title, title: video.title }),
            h('div', { class: 'bb-list-row__meta', text: `${video.authorName} · UID ${video.uid}` }),
          ),
        ),
      );
    }
    if (pageVideos.length > visible.length) {
      sampleListEl.appendChild(
        h('div', {
          class: 'bb-empty',
          text: `当前页共 ${pageVideos.length} 个视频，列表仅显示前 ${visible.length} 个。`,
        }),
      );
    }
  }

  function refreshPageVideos() {
    if (!sampleEnabled) {
      pageVideos = [];
      selectedSampleKeys.clear();
      renderSamples();
      return;
    }
    let next = [];
    try {
      const collected = getSamples();
      next = Array.isArray(collected) ? collected : [];
    } catch {
      next = [];
    }
    pageVideos = next.filter(
      (video) =>
        video &&
        typeof video.uid === 'string' &&
        typeof video.title === 'string' &&
        typeof video.authorName === 'string',
    );
    const existing = new Set(pageVideos.map(sampleKey));
    for (const key of Array.from(selectedSampleKeys)) {
      if (!existing.has(key)) selectedSampleKeys.delete(key);
    }
    while (selectedSampleKeys.size > MAX_MANUAL_SAMPLES) {
      const first = selectedSampleKeys.values().next().value;
      selectedSampleKeys.delete(first);
    }
    renderSamples();
  }

  function getSelectedSamples() {
    if (sampleScope === 'page') return pageVideos.slice(0, MAX_PAGE_SAMPLES);
    return pageVideos.filter((video) => selectedSampleKeys.has(sampleKey(video)));
  }

  function onScopeChanged() {
    sampleScope = scopeManualInput.checked ? 'manual' : 'page';
    showError('');
    renderSamples();
  }
  scopePageInput.addEventListener('change', onScopeChanged);
  scopeManualInput.addEventListener('change', onScopeChanged);
  refreshSamplesBtn.addEventListener('click', () => {
    showError('');
    refreshPageVideos();
    toast.show(`已刷新当前页视频：${pageVideos.length} 个`, { type: 'info' });
  });
  settingsLink.addEventListener('click', () => onOpenSettings?.());

  function renderPendingBanner() {
    // Never recover/overwrite a job that is actively running in this modal.
    if (batchDialogOpen) return;
    pendingJob = loadBatchJob(storage);
    if (pendingJob) {
      const recovered = recoverInterruptedBatchJob(pendingJob);
      if (recovered.changed) {
        pendingJob = recovered.job;
        saveBatchJob(storage, pendingJob);
      }
    }
    replaceChildren(pendingSlot);
    if (!pendingJob) return;
    const pending = pendingBatchItems(pendingJob);
    if (pending.length === 0) return;
    const summary = summarizeBatchJob(pendingJob);
    const continueBtn = button('继续剩余', { kind: 'primary', className: 'bb-btn--small' });
    const dropBtn = button('放弃队列', { kind: 'ghost', className: 'bb-btn--small' });
    continueBtn.addEventListener('click', () => {
      if (batchDialogOpen || !pendingJob) return;
      openBatchForJob(pendingJob, { resume: true });
    });
    dropBtn.addEventListener('click', () => {
      if (batchDialogOpen) return;
      clearBatchJob(storage);
      pendingJob = null;
      renderPendingBanner();
      renderResults();
      toast.show('已放弃未完成的批量队列；已成功的拉黑不会被撤销。', { type: 'info' });
    });
    pendingSlot.appendChild(
      h(
        'div',
        { class: 'bb-banner bb-banner--warn' },
        h('div', null,
          `上次批量拉黑未完成：成功 ${summary.success}，失败 ${summary.failed}，剩余 ${summary.pending + summary.running}。`,
        ),
        pendingJob.stopReason ? h('div', { class: 'bb-hint', text: pendingJob.stopReason }) : null,
        h('div', { class: 'bb-toolbar', style: { marginTop: '7px' } }, continueBtn, dropBtn),
      ),
    );
  }

  function openBatchForJob(job, { resume }) {
    if (batchDialogOpen) return;
    batchDialogOpen = true;
    openBatchBlockDialog({
      job,
      storage,
      service,
      modals,
      toast,
      resume,
      onJobUpdate(updated) {
        for (const item of updated.items) {
          if (item.status !== 'success') continue;
          selectedCandidateUids.delete(item.uid);
          if (!knownBlocked.has(item.uid)) {
            knownBlocked.add(item.uid);
            onBlocked?.(item.uid);
          }
        }
        pendingJob = updated;
      },
      onClosed() {
        batchDialogOpen = false;
        const stored = loadBatchJob(storage);
        if (stored && stored.status === 'done') {
          clearBatchJob(storage);
          pendingJob = null;
        } else {
          pendingJob = stored;
        }
        renderPendingBanner();
        renderResults();
      },
    });
  }

  function startSelectedBatch() {
    if (batchDialogOpen) return;
    if (pendingJob && pendingBatchItems(pendingJob).length > 0) {
      toast.show('请先处理上方未完成的批量队列，再发起新的拉黑。', { type: 'warning' });
      return;
    }
    const record = storage.get(STORAGE_KEYS.LAST_ANALYSIS, null) || lastAnalysis;
    const candidates = Array.isArray(record?.candidates) ? record.candidates : [];
    const selected = candidates.filter(
      (candidate) =>
        selectedCandidateUids.has(String(candidate.uid)) &&
        !knownBlocked.has(String(candidate.uid)),
    );
    if (selected.length === 0) return;
    const job = createBatchJob({
      items: selected.map((candidate) => ({ uid: candidate.uid, name: candidate.name })),
      source: 'ai',
    });
    openBatchForJob(job, { resume: false });
  }

  function clearAnalysisResult() {
    if (!storage.get(STORAGE_KEYS.LAST_ANALYSIS, null)) return;
    const cancelBtn = button('取消', { kind: 'ghost', autofocus: true });
    const confirmBtn = button('清除分析结果', { kind: 'danger' });
    const modal = modals.open({
      title: '清除当前分析结果？',
      content: [
        h('p', { text: '将删除当前的特征摘要、标题特征与候选 UP 主列表。关键词列表、LLM 来源、思考强度与未完成批量队列会保留。' }),
        h('p', { class: 'bb-hint', text: '该操作只清除本机脚本保存的分析结果，不会改动 B 站黑名单，也不会撤销已经完成的拉黑。' }),
      ],
      buttons: [cancelBtn, confirmBtn],
    });
    cancelBtn.addEventListener('click', () => modal.close());
    confirmBtn.addEventListener('click', () => {
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      confirmBtn.textContent = '正在清除…';
      storage.remove(STORAGE_KEYS.LAST_ANALYSIS);
      lastAnalysis = null;
      selectedCandidateUids.clear();
      modal.close();
      renderPendingBanner();
      renderResults();
      toast.show('已清除分析结果；关键词列表已保留', { type: 'info' });
    });
  }

  function renderResults() {
    lastAnalysis = storage.get(STORAGE_KEYS.LAST_ANALYSIS, null);
    candidateControls = null;
    replaceChildren(resultsSlot);
    if (!lastAnalysis) {
      resultsSlot.appendChild(
        h(
          'div',
          { class: 'bb-card bb-card--soft' },
          h('h3', { class: 'bb-section-title' }, '分析结果'),
          h('div', { class: 'bb-empty' }, '尚未运行 AI 分析。完成一次分析后，这里会显示特征、关键词与可勾选的候选 UP 主。'),
        ),
      );
      return;
    }
    const record = lastAnalysis;
    const candidates = Array.isArray(record.candidates) ? record.candidates : [];
    const candidateUidSet = new Set(candidates.map((candidate) => String(candidate.uid)));
    for (const uid of Array.from(selectedCandidateUids)) {
      if (!candidateUidSet.has(uid) || knownBlocked.has(uid)) selectedCandidateUids.delete(uid);
    }
    const features = Array.isArray(record.features) ? record.features : [];
    const keywords = Array.isArray(record.keywords) ? record.keywords : [];
    const meta = h('p', { class: 'bb-hint' }, formatRecordMeta(record));
    const warnings = record.warnings || {};
    const warningParts = [];
    if (warnings.dropped_uploaders > 0) {
      warningParts.push(`已忽略 ${warnings.dropped_uploaders} 条缺少有效样本证据的候选`);
    }
    if (warnings.dropped_keywords > 0) {
      warningParts.push(`已过滤 ${warnings.dropped_keywords} 个无效或过泛关键词`);
    }

    const clearResultBtn = button('清除分析结果', {
      kind: 'ghost',
      className: 'bb-btn--small',
    });
    clearResultBtn.addEventListener('click', clearAnalysisResult);

    const summaryCard = h(
      'div',
      { class: 'bb-card' },
      h(
        'div',
        { class: 'bb-row bb-row--between' },
        h('h3', { class: 'bb-section-title', style: { marginBottom: '0' } }, '分析结果'),
        clearResultBtn,
      ),
      meta,
      h('p', { style: { marginTop: '8px', marginBottom: '4px' }, text: record.summary || '' }),
      h('h4', { class: 'bb-label', style: { marginTop: '10px' } }, '标题特征'),
      features.length > 0
        ? h('ul', { class: 'bb-features' }, ...features.map((feature) => h('li', { text: feature })))
        : h('div', { class: 'bb-empty' }, '没有特征数据。'),
      h('h4', { class: 'bb-label' }, `模型关键词（${keywords.length}）`),
      h(
        'div',
        { class: 'bb-toolbar' },
        ...(keywords.length > 0
          ? keywords.map((term) => h('span', { class: 'bb-chip bb-chip--pink', text: term }))
          : [h('span', { class: 'bb-muted' }, '没有关键词')]),
      ),
      warningParts.length > 0
        ? h('p', { class: 'bb-hint', text: `${warningParts.join('；')}。` })
        : null,
    );
    resultsSlot.appendChild(summaryCard);

    if (candidates.length === 0) {
      resultsSlot.appendChild(
        h(
          'div',
          { class: 'bb-card bb-card--soft' },
          h('h3', { class: 'bb-section-title' }, '候选 UP 主（0）'),
          h('div', { class: 'bb-empty' }, '这次分析没有生成有证据支持的候选 UP 主。可以细化类别描述或调整样片后重试。'),
        ),
      );
      return;
    }

    const eligible = candidates.filter((candidate) => !knownBlocked.has(String(candidate.uid)));
    const checkboxByUid = new Map();
    const selectAllCheckbox = h('input', { type: 'checkbox', 'aria-label': '全选可拉黑候选 UP 主' });
    const countEl = h('span', { class: 'bb-selected-count' });
    const blockBtn = button('拉黑所选（0）', { kind: 'danger' });

    function updateSelectionUi() {
      const selected = eligible.filter((candidate) => selectedCandidateUids.has(String(candidate.uid)));
      for (const candidate of candidates) {
        const checkbox = checkboxByUid.get(String(candidate.uid));
        if (checkbox) checkbox.checked = selectedCandidateUids.has(String(candidate.uid));
      }
      selectAllCheckbox.checked = eligible.length > 0 && selected.length === eligible.length;
      selectAllCheckbox.indeterminate = selected.length > 0 && selected.length < eligible.length;
      countEl.textContent = `已选 ${selected.length} / ${eligible.length} 个可拉黑候选`;
      blockBtn.textContent = `拉黑所选（${selected.length}）`;
      const hasPendingQueue = Boolean(pendingJob && pendingBatchItems(pendingJob).length > 0);
      blockBtn.disabled = selected.length === 0 || batchDialogOpen || hasPendingQueue;
    }
    candidateControls = { updateSelectionUi };

    selectAllCheckbox.addEventListener('change', () => {
      if (selectAllCheckbox.checked) {
        for (const candidate of eligible) selectedCandidateUids.add(String(candidate.uid));
      } else {
        selectedCandidateUids.clear();
      }
      updateSelectionUi();
    });
    blockBtn.addEventListener('click', startSelectedBatch);

    const candidateCard = h(
      'div',
      { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, `候选 UP 主（${candidates.length}）`),
      h('p', { class: 'bb-hint' },
        '默认不预选。可多选或全选可拉黑候选；点击“拉黑所选”后只弹一次确认窗。本地已记录拉黑的 UP 主不参与勾选。',
      ),
      h(
        'div',
        { class: 'bb-toolbar', style: { marginTop: '9px' } },
        h('label', { class: 'bb-checkline' }, selectAllCheckbox, '全选可拉黑项'),
        countEl,
      ),
      h('div', { class: 'bb-scroll-list', style: { maxHeight: '270px' } },
        ...candidates.map((candidate) => {
          const uid = String(candidate.uid);
          const blocked = knownBlocked.has(uid);
          const checkbox = h('input', {
            type: 'checkbox',
            checked: selectedCandidateUids.has(uid) && !blocked,
            disabled: blocked,
            'aria-label': `选择候选 UP 主 ${candidate.name}`,
          });
          checkboxByUid.set(uid, checkbox);
          checkbox.addEventListener('change', () => {
            if (checkbox.checked) selectedCandidateUids.add(uid);
            else selectedCandidateUids.delete(uid);
            updateSelectionUi();
          });
          const sources = Array.isArray(candidate.sources) ? candidate.sources : [];
          const confidence =
            typeof candidate.ai_confidence === 'number' && Number.isFinite(candidate.ai_confidence)
              ? `置信度 ${Math.round(candidate.ai_confidence * 100)}%`
              : '';
          const evidence = Array.isArray(candidate.evidence) ? candidate.evidence : [];
          const evidenceText = evidence
            .slice(0, 2)
            .map((entry) => {
              const matched = Array.isArray(entry.matched_keywords) && entry.matched_keywords.length > 0
                ? `（命中：${entry.matched_keywords.join('、')}）`
                : '';
              return `「${entry.title}」${matched}`;
            })
            .join('； ');
          const moreEvidence = evidence.length > 2 ? `；等 ${evidence.length} 条证据` : '';
          const profileHref = `https://space.bilibili.com/${uid}`;
          const row = h(
            'div',
            { class: `bb-list-row${blocked ? ' bb-list-row--blocked' : ''}` },
            checkbox,
            h(
              'div',
              { class: 'bb-list-row__main' },
              h(
                'div',
                { class: 'bb-candidate-head' },
                h(
                  'a',
                  {
                    class: 'bb-candidate-link',
                    href: profileHref,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                    title: `在新标签页打开「${candidate.name}」的 B 站主页`,
                  },
                  candidate.name,
                  h('span', { class: 'bb-candidate-link__icon', 'aria-hidden': 'true' }, '↗'),
                ),
                h('span', { class: 'bb-muted', text: `UID ${uid}` }),
                sources.includes('ai') ? h('span', { class: 'bb-badge bb-badge--ai', text: 'AI 推荐' }) : null,
                sources.includes('keyword') ? h('span', { class: 'bb-badge bb-badge--keyword', text: '关键词命中' }) : null,
                confidence ? h('span', { class: 'bb-badge', text: confidence }) : null,
                blocked ? h('span', { class: 'bb-badge', text: '本地已记录拉黑' }) : null,
              ),
              candidate.reason ? h('div', { class: 'bb-candidate-reason', text: candidate.reason }) : null,
              evidenceText
                ? h('div', { class: 'bb-candidate-evidence', text: `证据：${evidenceText}${moreEvidence}` })
                : null,
            ),
          );
          // Clicking the text area toggles selection, but clicking the profile
          // link opens the UP's homepage in a new tab without selecting.
          row.addEventListener('click', (event) => {
            if (blocked) return;
            if (event.target.closest('a, button, input')) return;
            checkbox.click();
          });
          return row;
        }),
      ),
      h(
        'div',
        { class: 'bb-toolbar', style: { marginTop: '10px', justifyContent: 'flex-end' } },
        blockBtn,
      ),
    );
    resultsSlot.appendChild(candidateCard);
    updateSelectionUi();
  }

  function openAnalysisConfirm({ description, selectedSamples, settings, endpoint, host }) {
    const protocolLabel = PROTOCOL_META[settings.protocol]?.label || settings.protocol;
    const effortLabel = EFFORT_LEVELS.find((item) => item.value === settings.effort)?.label || '关闭思考';
    const payloadSamples = selectedSamples.map((video) => ({
      uid: video.uid,
      title: video.title,
      authorName: video.authorName,
    }));
    let submitting = false;
    const progressEl = h('div', {
      class: 'bb-progress',
      role: 'status',
      'aria-live': 'polite',
      hidden: true,
    });
    const errorEl = h('p', { class: 'bb-error-text', role: 'alert', hidden: true });

    const previewList = h('ul', null);
    for (const sample of selectedSamples.slice(0, 3)) {
      previewList.appendChild(
        h('li', { text: `「${sample.title}」 — ${sample.authorName}（UID ${sample.uid}）` }),
      );
    }
    const previewMore = selectedSamples.length > 3
      ? h('p', { class: 'bb-hint', text: `…以及另外 ${selectedSamples.length - 3} 个样片。` })
      : null;
    const content = h(
      'div',
      null,
      h('p', null, '即将把以下内容发送给 LLM 进行分析：'),
      h(
        'dl',
        { class: 'bb-kv' },
        h('dt', null, '目标 host'),
        h('dd', null, host || endpoint),
        settings.sourceName ? h('dt', null, 'LLM 来源') : null,
        settings.sourceName ? h('dd', null, settings.sourceName) : null,
        h('dt', null, '协议'),
        h('dd', null, protocolLabel),
        h('dt', null, '模型'),
        h('dd', null, settings.model),
        h('dt', null, '思考强度'),
        h('dd', null, effortLabel),
        h('dt', null, '样片'),
        h('dd', null, `${sampleScope === 'manual' ? '手动勾选' : '当前页已加载'} · ${selectedSamples.length} 个`),
        h('dt', null, '类别描述'),
        h('dd', null, description),
      ),
      h('p', { class: 'bb-hint', style: { marginTop: '9px' } }, '样片预览（前 3 个）：'),
      previewList,
      previewMore,
      h('div', { class: 'bb-banner bb-banner--warn', style: { marginTop: '8px' } },
        '确认后才会向上述 LLM 服务发送类别描述和样片的标题、UP 名、UID。不会发送 Cookie、CSRF、登录凭证或账号 UID；不会自动拉黑任何 UP 主。',
      ),
      progressEl,
      errorEl,
    );
    const cancelBtn = button('取消', { kind: 'ghost', autofocus: true });
    const confirmBtn = button('确认发送并分析', { kind: 'primary' });
    const modal = modals.open({
      title: '确认发送给 AI 分析？',
      content,
      buttons: [cancelBtn, confirmBtn],
      onClose() {
        analysisFlowActive = false;
        showError('');
        renderSamples();
      },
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
      confirmBtn.textContent = 'AI 正在分析…';
      errorEl.hidden = true;
      progressEl.hidden = false;
      progressEl.className = 'bb-progress';
      progressEl.textContent = '正在通过加密存储通道发送请求并等待模型返回，请稍候…';

      try {
        const record = await service.call(
          'llm.analyze',
          {
            categoryDescription: description,
            samples: payloadSamples,
            sampleScope,
          },
          { timeoutMs: LLM_TIMEOUT_MS + 15_000 },
        );
        let merged;
        try {
          merged = mergeKeywords(storage, record.keywords);
        } catch {
          merged = { keywords: record.keywords, added: [] };
        }
        let currentVideos = [];
        try {
          currentVideos = getSamples() || [];
        } catch {
          currentVideos = [];
        }
        record.candidates = addKeywordMatchesToCandidates(
          Array.isArray(record.candidates) ? record.candidates : [],
          currentVideos,
          merged.keywords,
        );
        storage.set(STORAGE_KEYS.LAST_ANALYSIS, record);
        lastAnalysis = record;
        selectedCandidateUids.clear();
        modal.close();
        toast.show(
          `分析完成：${record.candidates.length} 个候选 UP 主，${record.keywords.length} 个模型关键词`,
          { type: 'success' },
        );
        renderPendingBanner();
        renderResults();
        onAnalysisUpdated?.(record);
      } catch (error) {
        progressEl.hidden = true;
        errorEl.textContent = `分析失败：${failureHint(error)}`;
        errorEl.hidden = false;
        modal.setDismissible(true);
        cancelBtn.disabled = false;
        confirmBtn.disabled = false;
        confirmBtn.textContent = '重试分析';
        submitting = false;
      }
    });
  }

  async function handleStartClick() {
    if (analysisFlowActive) return;
    showError('');
    const descriptionCheck = validateCategoryDescription(descriptionInput.value);
    if (!descriptionCheck.ok) {
      showError(descriptionCheck.error);
      descriptionInput.focus();
      return;
    }
    if (!sampleEnabled) {
      showError('请先打开 B 站首页或视频搜索页，再使用 AI 分析。');
      return;
    }
    refreshPageVideos();
    const selectedSamples = getSelectedSamples();
    if (selectedSamples.length === 0) {
      showError(
        sampleScope === 'manual'
          ? '请至少手动勾选一个样片。'
          : '当前页没有识别到有效视频卡片，请等待加载或滚动后点击“刷新页内视频”。',
      );
      return;
    }
    if (selectedSamples.length > MAX_PAGE_SAMPLES) {
      showError(`样片数量超过 ${MAX_PAGE_SAMPLES} 个上限，请减少手动选择。`);
      return;
    }
    analysisFlowActive = true;
    renderSamples();
    let llmState;
    try {
      llmState = await service.call('llm.state');
    } catch (error) {
      analysisFlowActive = false;
      renderSamples();
      showError(`无法读取模型设置：${errorText(error)}`);
      return;
    }
    const activeSource =
      (llmState?.sources || []).find((source) => source.id === llmState.activeId) ||
      (llmState?.sources || [])[0] ||
      null;
    if (!activeSource) {
      analysisFlowActive = false;
      renderSamples();
      showError('尚未配置 LLM 来源，请先到“模型设置”添加来源并设为当前使用。');
      return;
    }
    if (!activeSource.hasKey) {
      analysisFlowActive = false;
      renderSamples();
      showError('当前 LLM 来源缺少 API Key，请到“模型设置”重新保存该来源。');
      return;
    }
    const settings = {
      protocol: activeSource.protocol,
      baseUrl: activeSource.baseUrl,
      model: activeSource.model,
      effort: llmState.effort || 'off',
      sourceName: activeSource.name,
    };
    const endpoint = endpointPreview(settings.protocol, settings.baseUrl);
    let host = '';
    try {
      host = new URL(endpoint).host;
    } catch {
      analysisFlowActive = false;
      renderSamples();
      showError('模型设置中的请求地址无效，请到“模型设置”重新保存来源。');
      return;
    }
    openAnalysisConfirm({
      description: descriptionCheck.value,
      selectedSamples,
      settings,
      endpoint,
      host,
    });
  }
  startBtn.addEventListener('click', () => {
    void handleStartClick();
  });

  function refresh() {
    showError('');
    refreshPageVideos();
    renderPendingBanner();
    renderResults();
  }

  refresh();
  return {
    element: root,
    refresh,
    refreshResults() {
      renderPendingBanner();
      renderResults();
    },
  };
}
