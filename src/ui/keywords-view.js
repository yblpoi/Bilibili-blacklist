import {
  keywordsToText,
  loadKeywords,
  saveKeywordsFromText,
} from '../core/keywords.js';
import { addKeywordMatchesToCandidates } from '../core/ai-analysis.js';
import { STORAGE_KEYS } from '../core/constants.js';
import { button, errorText, h } from './dom.js';

export function createKeywordsView(options) {
  const {
    storage,
    toast,
    getSamples,
    isSamplePage,
    onAnalysisChanged,
  } = options;
  const textarea = h('textarea', {
    class: 'bb-textarea',
    id: 'bb-keywords-textarea',
    rows: '8',
    spellcheck: 'false',
    placeholder: '每行一个关键词，例如：\nAI 绘画\n一键生成\n免费领取',
    'aria-label': '关键词列表，每行一个',
  });
  const infoEl = h('p', { class: 'bb-hint', role: 'status' });
  const errorEl = h('p', { class: 'bb-error-text', role: 'alert', hidden: true });
  const saveBtn = button('保存关键词', { kind: 'ghost' });
  const matchBtn = button('保存并用关键词匹配当前页', { kind: 'primary' });

  const root = h(
    'div',
    { class: 'bb-keywords' },
    h('h3', { class: 'bb-section-title' }, '关键词列表'),
    h('p', { class: 'bb-hint' },
      'AI 分析成功后，生成的关键词会自动追加到此处。每行一个，长度 2–30 个字符；过泛词（如“视频”“B站”）会被忽略。修改后点击保存。关键词只用于本地标题匹配候选，不会隐藏任何视频。',
    ),
    h('div', { class: 'bb-field', style: { marginTop: '10px' } },
      h('label', { class: 'bb-label', for: 'bb-keywords-textarea' }, '当前关键词'),
      textarea,
    ),
    h('div', { class: 'bb-toolbar' }, saveBtn, matchBtn),
    infoEl,
    errorEl,
    h('div', { class: 'bb-note' },
      '“匹配当前页”会把当前页已加载视频的标题按规范化后的关键词做字面子串匹配，把命中视频的 UP 主合并进上次 AI 分析的候选列表。匹配结果只是候选，仍需你勾选并确认后才会拉黑。',
    ),
  );

  function showInfo(message) {
    infoEl.textContent = message || '';
    errorEl.hidden = true;
    errorEl.textContent = '';
  }
  function showError(message) {
    errorEl.textContent = message || '';
    errorEl.hidden = false;
    infoEl.textContent = '';
  }

  function refresh() {
    const keywords = loadKeywords(storage);
    textarea.value = keywordsToText(keywords);
    showInfo(`已保存 ${keywords.length} 个关键词。`);
  }

  saveBtn.addEventListener('click', () => {
    const result = saveKeywordsFromText(storage, textarea.value);
    textarea.value = keywordsToText(result.keywords);
    const suffix = result.dropped > 0 ? `已忽略 ${result.dropped} 个无效或过泛条目。` : '';
    showInfo(`已保存 ${result.keywords.length} 个关键词。${suffix}`);
    toast.show(`关键词已保存（${result.keywords.length} 个）`, { type: 'success' });
    onAnalysisChanged?.();
  });

  matchBtn.addEventListener('click', () => {
    const saved = saveKeywordsFromText(storage, textarea.value);
    textarea.value = keywordsToText(saved.keywords);
    if (saved.dropped > 0) {
      showInfo(`已保存 ${saved.keywords.length} 个关键词，并忽略 ${saved.dropped} 个无效或过泛条目。`);
    }
    if (!isSamplePage()) {
      showError('请打开 B 站首页或视频搜索页后再使用关键词匹配。');
      return;
    }
    const record = storage.get(STORAGE_KEYS.LAST_ANALYSIS, null);
    if (!record || !Array.isArray(record.candidates)) {
      showError('还没有上次 AI 分析结果。请先在“AI 分析”页运行一次分析，再回来匹配关键词。');
      return;
    }
    if (saved.keywords.length === 0) {
      showError('关键词列表为空，无法匹配。请添加至少一个有效关键词并保存。');
      return;
    }
    const samples = getSamples();
    if (!Array.isArray(samples) || samples.length === 0) {
      showError('当前页没有识别到有效视频卡片，请刷新页面或滚动加载后重试。');
      return;
    }
    const before = Array.isArray(record.candidates) ? record.candidates.length : 0;
    const updatedCandidates = addKeywordMatchesToCandidates(
      record.candidates,
      samples,
      saved.keywords,
    );
    const updated = { ...record, candidates: updatedCandidates };
    storage.set(STORAGE_KEYS.LAST_ANALYSIS, updated);
    const added = Math.max(0, updatedCandidates.length - before);
    showInfo(`已用 ${saved.keywords.length} 个关键词匹配 ${samples.length} 个视频，候选 UP 主共 ${updatedCandidates.length} 个${added > 0 ? `（新增 ${added} 个）` : ''}。请到“AI 分析”页勾选并确认。`);
    toast.show(added > 0 ? `关键词匹配新增 ${added} 个候选 UP 主` : '关键词匹配完成，没有新增候选', {
      type: added > 0 ? 'success' : 'info',
    });
    onAnalysisChanged?.();
  });

  refresh();
  return { element: root, refresh };
}

