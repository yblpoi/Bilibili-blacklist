import {
  API_DELAY_LIMIT_MS,
  API_DELAY_MIN_MS,
  EFFORT_LEVELS,
  LLM_TEST_TIMEOUT_MS,
  MAX_SOURCE_NAME_LENGTH,
  PROTOCOL_META,
  PROTOCOLS,
} from '../core/constants.js';
import {
  THEME_OPTIONS,
  loadUiPrefs,
  updateUiPrefs,
} from '../core/ui-prefs.js';
import {
  defaultBaseUrlFor,
  endpointPreview,
  validateBaseUrl,
} from '../core/settings.js';
import {
  describeDelayRange,
  loadRequestPrefs,
  saveRequestPrefs,
} from '../core/request-prefs.js';
import {
  button,
  errorText,
  h,
  replaceChildren,
} from './dom.js';

function field(id, labelText, control, hintText) {
  return h(
    'div',
    { class: 'bb-field' },
    h('label', { class: 'bb-label', for: id }, labelText),
    control,
    hintText ? h('p', { class: 'bb-hint', text: hintText }) : null,
  );
}

function protocolLabel(protocol) {
  return PROTOCOL_META[protocol]?.shortLabel || protocol || '';
}

function sourceHost(source) {
  try {
    return new URL(source.baseUrl).host;
  } catch {
    return source.baseUrl || '';
  }
}

/**
 * Model settings for the v2 multi-source configuration.
 *
 * Each saved source entry contains protocol, Base URL, model ID and an
 * encrypted API Key record. Thinking effort is a global preference that can be
 * changed without modifying the source entry. The "测试模型" action always uses
 * thinking off and the protocol's minimum output-token budget.
 */
export function createSettingsView(options) {
  const { storage, service, modals, toast, themeController, applyFabIdleOpacity } = options;
  let state = { version: 2, activeId: null, effort: 'off', sources: [] };
  let editingId = null;
  let editingNew = false;
  let editorReady = false;
  let dirty = false;
  let busy = null;
  let busyKind = null;
  let refreshSerial = 0;
  let loadedProtocol = 'openai-chat';
  let editorPulseTimer = null;

  const themeSelect = h('select', {
    class: 'bb-select',
    id: 'bb-setting-theme',
    'aria-label': '界面主题',
  });
  for (const item of THEME_OPTIONS) {
    themeSelect.appendChild(h('option', { value: item.value, text: item.label }));
  }
  const themeHintEl = h('p', { class: 'bb-hint', id: 'bb-theme-hint' });
  const idleOpacityInput = h('input', {
    type: 'range',
    id: 'bb-setting-idle-opacity',
    min: '0',
    max: '100',
    step: '1',
    'aria-label': '悬浮按钮失去焦点后的不透明度百分比',
  });
  const idleOpacityValueEl = h('output', {
    class: 'bb-range-value',
    for: 'bb-setting-idle-opacity',
  });

  const delayMinInput = h('input', {
    class: 'bb-input',
    id: 'bb-setting-delay-min',
    type: 'number',
    min: String(API_DELAY_MIN_MS),
    max: String(API_DELAY_LIMIT_MS),
    step: '50',
    inputmode: 'numeric',
    autocomplete: 'off',
  });
  const delayMaxInput = h('input', {
    class: 'bb-input',
    id: 'bb-setting-delay-max',
    type: 'number',
    min: String(API_DELAY_MIN_MS),
    max: String(API_DELAY_LIMIT_MS),
    step: '50',
    inputmode: 'numeric',
    autocomplete: 'off',
  });
  const saveDelayBtn = button('保存等待时间', { kind: 'primary' });
  const delayMessageEl = h('p', { class: 'bb-hint', role: 'status' });

  const sourceListEl = h('div', { class: 'bb-source-list' });
  const sourceSummaryEl = h('p', { class: 'bb-hint', role: 'status' });
  const newSourceBtn = button('＋ 新增来源', { kind: 'ghost', className: 'bb-btn--small' });

  const editorTitleEl = h('h3', { class: 'bb-section-title' }, '新增来源');
  const nameInput = h('input', {
    class: 'bb-input',
    id: 'bb-source-name',
    type: 'text',
    maxlength: String(MAX_SOURCE_NAME_LENGTH),
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: '可选，例如：工作用 OpenAI / 本地代理',
  });
  const protocolSelect = h('select', {
    class: 'bb-select',
    id: 'bb-source-protocol',
    'aria-label': 'LLM 协议',
  });
  for (const protocol of PROTOCOLS) {
    protocolSelect.appendChild(
      h('option', { value: protocol, text: PROTOCOL_META[protocol].label }),
    );
  }
  const protocolHintEl = h('p', {
    class: 'bb-hint',
    text: PROTOCOL_META['openai-chat'].endpointHint,
  });
  const baseUrlInput = h('input', {
    class: 'bb-input',
    id: 'bb-source-base-url',
    type: 'url',
    inputmode: 'url',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'https://api.openai.com/v1',
  });
  const endpointEl = h('div', { class: 'bb-code-line' });
  const modelInput = h('input', {
    class: 'bb-input',
    id: 'bb-source-model',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: '由你的服务商提供，例如 gpt-5.2',
  });
  const keyInput = h('input', {
    class: 'bb-input',
    id: 'bb-source-api-key',
    type: 'password',
    autocomplete: 'new-password',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: '请输入 API Key',
  });
  const keyStatusEl = h('p', { class: 'bb-hint' });
  const makeActiveInput = h('input', {
    type: 'checkbox',
    id: 'bb-source-make-active',
  });
  const saveSourceBtn = button('保存来源', { kind: 'primary' });
  const testModelBtn = button('测试模型', { kind: 'ghost' });
  const cancelEditBtn = button('取消编辑', { kind: 'ghost', className: 'bb-btn--small' });
  const deleteSourceBtn = button('删除来源', { kind: 'ghost', className: 'bb-btn--small' });
  const editorMessageEl = h('p', {
    class: 'bb-hint',
    role: 'status',
    'aria-live': 'polite',
    hidden: true,
  });

  const effortSelect = h('select', {
    class: 'bb-select',
    id: 'bb-setting-effort',
    'aria-label': '全局思考强度',
  });
  for (const item of EFFORT_LEVELS) {
    effortSelect.appendChild(h('option', { value: item.value, text: item.label }));
  }
  const effortMessageEl = h('p', { class: 'bb-hint', role: 'status' });

  const root = h(
    'div',
    { class: 'bb-settings' },
    h(
      'div',
      { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, '外观'),
      field('bb-setting-theme', '主题', themeSelect, '支持浅色、深色，或跟随系统外观自动切换。'),
      themeHintEl,
      h(
        'div',
        { class: 'bb-field', style: { marginTop: '12px' } },
        h('label', { class: 'bb-label', for: 'bb-setting-idle-opacity' }, '悬浮按钮失去焦点后的不透明度'),
        h('div', { class: 'bb-range-row' }, idleOpacityInput, idleOpacityValueEl),
        h('p', {
          class: 'bb-hint',
          text: '0% 完全透明，100% 保持不透明；默认 22%。修改立即生效并保存。',
        }),
      ),
    ),
    h(
      'div',
      { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, '等待时间'),
      h('p', { class: 'bb-hint' },
        '每次脚本向 B 站发送 API 请求前，都会按这里的最短–最长区间随机等待。默认 500–4000ms；最短不得低于 500ms；两端填相同值即固定等待。保存后对后续请求立即生效，并与其他标签页共用。',
      ),
      h(
        'div',
        { class: 'bb-actions-grid', style: { marginTop: '10px' } },
        field('bb-setting-delay-min', '最短等待（毫秒）', delayMinInput, null),
        field('bb-setting-delay-max', '最长等待（毫秒）', delayMaxInput, null),
      ),
      h('div', { class: 'bb-toolbar' }, saveDelayBtn, delayMessageEl),
    ),
    h(
      'div',
      { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, 'LLM 来源'),
      h('p', { class: 'bb-hint' },
        '每个来源是一个独立条目，保存协议、Base URL、模型 ID 与加密 API Key。可保存多个来源，并随时切换当前使用的一个。',
      ),
      sourceSummaryEl,
      h('div', { class: 'bb-toolbar', style: { marginTop: '8px' } }, newSourceBtn),
      sourceListEl,
    ),
    h(
      'div',
      { class: 'bb-card bb-editor-card' },
      editorTitleEl,
      h(
        'div',
        { class: 'bb-stack' },
        field('bb-source-name', '来源名称（可选）', nameInput, '不填则使用模型 ID 作为名称，便于区分多个来源。'),
        h(
          'div',
          { class: 'bb-field' },
          h('label', { class: 'bb-label', for: 'bb-source-protocol' }, '协议'),
          protocolSelect,
          protocolHintEl,
        ),
        field('bb-source-base-url', 'Base URL / 自定义 host', baseUrlInput, null),
        h('div', { class: 'bb-field' }, h('span', { class: 'bb-label' }, '最终请求地址预览'), endpointEl),
        field('bb-source-model', '模型 ID', modelInput, '原样发送给服务商；不同来源可以各自使用不同模型。'),
        h(
          'div',
          { class: 'bb-field' },
          h('label', { class: 'bb-label', for: 'bb-source-api-key' }, 'API Key'),
          keyInput,
          keyStatusEl,
        ),
        h('label', { class: 'bb-checkline' }, makeActiveInput, '保存后设为当前使用'),
      ),
      h(
        'div',
        { class: 'bb-toolbar', style: { marginTop: '10px' } },
        saveSourceBtn,
        testModelBtn,
        cancelEditBtn,
        deleteSourceBtn,
      ),
      editorMessageEl,
      h('p', { class: 'bb-hint' },
        '“测试模型”不会保存配置。测试时始终关闭思考，并只请求最少输出 token（Chat / Claude 为 1，Responses 为 16），用于验证 host、模型与 API Key 是否可用。',
      ),
    ),
    h(
      'div',
      { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, '思考强度（全局）'),
      h('p', { class: 'bb-hint' },
        '思考强度独立于来源条目，修改后立即生效，不会改变已保存的协议、Base URL、模型或 API Key。选择“关闭思考”时会显式发送关闭参数；模型不支持时服务端会返回错误。',
      ),
      h('div', { class: 'bb-field', style: { marginTop: '10px' } },
        h('label', { class: 'bb-label', for: 'bb-setting-effort' }, '当前思考强度'),
        effortSelect,
      ),
      effortMessageEl,
    ),
    h('div', { class: 'bb-note' },
      '安全说明：每个来源的 API Key 都只以 AES-256-GCM 密文保存在对应条目中，设备密钥是本机 www.bilibili.com 源 IndexedDB 里不可导出的 WebCrypto 密钥。自动解锁可避免每次输入主密码，但不能防御已控制浏览器、扩展或 B 站同源脚本执行环境的攻击者。',
    ),
  );
  const editorCard = root.querySelector('.bb-editor-card');

  function getEditingSource() {
    if (!editingId) return null;
    return state.sources.find((source) => source.id === editingId) || null;
  }

  function setEditorMessage(message, kind = 'hint') {
    editorMessageEl.textContent = message || '';
    editorMessageEl.hidden = !message;
    editorMessageEl.className =
      kind === 'error' ? 'bb-error-text' : kind === 'success' ? 'bb-success-text' : 'bb-hint';
  }

  function setEffortMessage(message, kind = 'hint') {
    effortMessageEl.textContent = message || '';
    effortMessageEl.className =
      kind === 'error' ? 'bb-error-text' : kind === 'success' ? 'bb-success-text' : 'bb-hint';
  }

  function updateThemeHint() {
    const pref = themeController?.preference || themeSelect.value;
    const resolved = themeController?.resolved || (pref === 'dark' ? 'dark' : 'light');
    const prefLabel = THEME_OPTIONS.find((item) => item.value === pref)?.label || pref;
    themeHintEl.textContent = pref === 'system'
      ? `当前：跟随系统（当前系统为${resolved === 'dark' ? '深色' : '浅色'}）。`
      : `当前：${prefLabel}模式。`;
  }

  function refreshIdleOpacity() {
    const value = loadUiPrefs(storage).fab.idleOpacityPercent;
    idleOpacityInput.value = String(value);
    idleOpacityValueEl.textContent = `${value}%`;
  }

  function onIdleOpacityInput() {
    const value = Math.min(100, Math.max(0, Math.round(Number(idleOpacityInput.value) || 0)));
    updateUiPrefs(storage, { fab: { idleOpacityPercent: value } });
    applyFabIdleOpacity?.(value);
    idleOpacityValueEl.textContent = `${value}%`;
  }

  function setDelayMessage(message, kind = 'hint') {
    delayMessageEl.textContent = message || '';
    delayMessageEl.className =
      kind === 'error' ? 'bb-error-text' : kind === 'success' ? 'bb-success-text' : 'bb-hint';
  }

  function refreshDelaySettings() {
    const range = loadRequestPrefs(storage);
    delayMinInput.value = String(range.minMs);
    delayMaxInput.value = String(range.maxMs);
    const mode = range.minMs === range.maxMs ? '固定等待' : '区间随机等待';
    setDelayMessage(`当前：${describeDelayRange(range)}（${mode}）。`);
  }

  function saveDelaySettings() {
    const rawMin = delayMinInput.value.trim();
    const rawMax = delayMaxInput.value.trim();
    if (rawMin === '' || rawMax === '') {
      setDelayMessage('请填写最短等待时间和最长等待时间（单位：毫秒）。', 'error');
      return;
    }
    const result = saveRequestPrefs(storage, {
      minMs: Number(rawMin),
      maxMs: Number(rawMax),
    });
    if (!result.ok) {
      setDelayMessage(result.errors.join('；'), 'error');
      return;
    }
    delayMinInput.value = String(result.value.minMs);
    delayMaxInput.value = String(result.value.maxMs);
    setDelayMessage(
      `等待时间已保存：${describeDelayRange(result.value)}（后续 B 站请求立即生效）。`,
      'success',
    );
    toast.show('等待时间已保存', { type: 'success' });
  }

  function updateEndpointPreview() {
    const baseCheck = validateBaseUrl(baseUrlInput.value);
    if (!baseCheck.ok) {
      endpointEl.textContent = baseCheck.error;
      return;
    }
    const endpoint = endpointPreview(protocolSelect.value, baseCheck.value);
    endpointEl.textContent = endpoint
      ? `最终请求地址：${endpoint}`
      : '当前协议与 Base URL 无法组成有效地址。';
  }

  function updateProtocolHint() {
    protocolHintEl.textContent =
      PROTOCOL_META[protocolSelect.value]?.endpointHint || '';
  }

  function updateKeyStatus() {
    if (editingId) {
      const source = getEditingSource();
      if (source?.hasKey) {
        keyStatusEl.textContent = 'API Key：已加密保存。留空表示保持现有 Key 不变。';
        keyInput.placeholder = '留空表示保持现有 API Key';
      } else {
        keyStatusEl.textContent = 'API Key：该来源尚未保存 Key，请重新输入后再保存。';
        keyInput.placeholder = '请输入新的 API Key';
      }
    } else {
      keyStatusEl.textContent = 'API Key：新来源必须填写，保存后立即加密并清空输入框。';
      keyInput.placeholder = '请输入 API Key';
    }
  }

  function refreshMakeActiveState() {
    const isCurrentEditing = Boolean(editingId && editingId === state.activeId);
    makeActiveInput.disabled = Boolean(busy) || isCurrentEditing;
    if (isCurrentEditing) makeActiveInput.checked = true;
  }

  function updateEditorButtons() {
    saveSourceBtn.disabled = Boolean(busy);
    testModelBtn.disabled = Boolean(busy);
    newSourceBtn.disabled = Boolean(busy);
    cancelEditBtn.disabled = Boolean(busy);
    deleteSourceBtn.disabled = Boolean(busy);
    saveSourceBtn.textContent = busy && busyKind === 'save' ? '正在保存…' : '保存来源';
    testModelBtn.textContent = busy && busyKind === 'test' ? '正在测试…' : '测试模型';
    deleteSourceBtn.hidden = !editingId;
    cancelEditBtn.hidden = !dirty && !(editingNew && state.sources.length > 0);
    for (const element of sourceListEl.querySelectorAll('button, input')) {
      element.disabled = Boolean(busy);
    }
    refreshMakeActiveState();
  }

  function setBusy(nextBusy, kind = null) {
    busy = Boolean(nextBusy);
    busyKind = busy ? kind : null;
    updateEditorButtons();
  }

  function markDirty() {
    dirty = true;
    setEditorMessage('');
    updateEditorButtons();
  }

  function revealEditor(options = {}) {
    if (!editorCard) return;
    editorCard.classList.remove('bb-editor-card--pulse');
    // Reading offsetWidth restarts the highlight even when clicked repeatedly.
    void editorCard.offsetWidth;
    editorCard.classList.add('bb-editor-card--pulse');
    if (editorPulseTimer) clearTimeout(editorPulseTimer);
    editorPulseTimer = setTimeout(() => {
      editorCard.classList.remove('bb-editor-card--pulse');
      editorPulseTimer = null;
    }, 1100);
    // Scroll the panel body directly (not scrollIntoView) so the reveal is
    // immediate and reliable even in background tabs or shadow DOM.
    const scroller = editorCard.closest('.bb-panel__body');
    if (scroller) {
      const scrollerRect = scroller.getBoundingClientRect();
      const editorRect = editorCard.getBoundingClientRect();
      const nextTop = scroller.scrollTop + (editorRect.top - scrollerRect.top) - 8;
      scroller.scrollTop = Math.max(0, nextTop);
    } else {
      try {
        editorCard.scrollIntoView({ block: 'start' });
      } catch {
        // Best-effort fallback for non-standard environments.
      }
    }
    if (options.focus) {
      try {
        nameInput.focus({ preventScroll: true });
      } catch {
        nameInput.focus();
      }
    }
  }

  function loadEditorForSource(source, options = {}) {
    editingId = source.id;
    editingNew = false;
    editorReady = true;
    dirty = false;
    editorTitleEl.textContent = `编辑来源：${source.name}`;
    nameInput.value = source.name;
    protocolSelect.value = source.protocol;
    loadedProtocol = source.protocol;
    baseUrlInput.value = source.baseUrl;
    modelInput.value = source.model;
    keyInput.value = '';
    makeActiveInput.checked = source.id === state.activeId;
    updateProtocolHint();
    updateEndpointPreview();
    updateKeyStatus();
    setEditorMessage('');
    updateEditorButtons();
    if (options.focus) revealEditor({ focus: true });
  }

  function startNewEditor(options = {}) {
    editingId = null;
    editingNew = true;
    editorReady = true;
    dirty = false;
    const active = state.sources.find((source) => source.id === state.activeId) || state.sources[0];
    const protocol = active?.protocol || 'openai-chat';
    editorTitleEl.textContent = '新增来源';
    nameInput.value = '';
    protocolSelect.value = protocol;
    loadedProtocol = protocol;
    baseUrlInput.value = defaultBaseUrlFor(protocol);
    modelInput.value = '';
    keyInput.value = '';
    makeActiveInput.checked = true;
    updateProtocolHint();
    updateEndpointPreview();
    updateKeyStatus();
    setEditorMessage('');
    updateEditorButtons();
    if (options.focus) revealEditor({ focus: true });
  }

  function loadDefaultEditor() {
    const active = state.sources.find((source) => source.id === state.activeId) || state.sources[0];
    if (active) loadEditorForSource(active);
    else startNewEditor();
  }

  function renderEffort() {
    effortSelect.value = EFFORT_LEVELS.some((item) => item.value === state.effort)
      ? state.effort
      : 'off';
    const label = EFFORT_LEVELS.find((item) => item.value === effortSelect.value)?.label || '';
    setEffortMessage(`当前：${label}`, 'hint');
  }

  function confirmDiscardAndEdit(source) {
    const cancelBtn = button('继续编辑', { kind: 'ghost', autofocus: true });
    const discardBtn = button('放弃修改并编辑', { kind: 'danger' });
    const modal = modals.open({
      title: '放弃未保存的修改？',
      content: [
        h('p', { text: `当前来源有未保存修改。放弃这些修改并编辑「${source.name}」？` }),
        h('p', { class: 'bb-hint', text: '放弃后输入框会恢复为已保存的内容；不会影响任何 B 站操作。' }),
      ],
      buttons: [cancelBtn, discardBtn],
    });
    cancelBtn.addEventListener('click', () => modal.close());
    discardBtn.addEventListener('click', () => {
      modal.close();
      loadEditorForSource(source, { focus: true });
      setEditorMessage('已放弃未保存修改，正在编辑所选来源。', 'hint');
    });
  }

  function renderSources() {
    replaceChildren(sourceListEl);
    if (state.sources.length === 0) {
      sourceSummaryEl.textContent = '尚未保存任何 LLM 来源。';
      sourceSummaryEl.className = 'bb-hint';
      sourceListEl.appendChild(h('div', { class: 'bb-empty' }, '填写下方表单并保存第一个来源后，即可开始 AI 分析。'));
      updateEditorButtons();
      return;
    }
    const active = state.sources.find((source) => source.id === state.activeId) || state.sources[0];
    sourceSummaryEl.textContent = `已保存 ${state.sources.length} 个来源；当前使用：${active.name}`;
    sourceSummaryEl.className = 'bb-hint';
    for (const source of state.sources) {
      const isActive = source.id === state.activeId;
      const radio = h('input', {
        type: 'radio',
        name: 'bb-llm-active-source',
        value: source.id,
        checked: isActive,
        'aria-label': `设为当前使用的 LLM 来源：${source.name}`,
      });
      radio.addEventListener('change', () => {
        if (radio.checked) void activateSource(source.id);
      });
      const editBtn = button('编辑', { kind: 'ghost', className: 'bb-btn--small' });
      editBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (busy) return;
        const current = state.sources.find((item) => item.id === source.id);
        if (!current) return;
        if (dirty) {
          if (editingId === current.id) {
            // Clicking Edit for the source already open should still respond:
            // reveal the editor, focus the name field and explain the state.
            setEditorMessage('正在编辑这个来源；修改后请点击“保存来源”。未保存修改不会被覆盖。', 'hint');
            revealEditor({ focus: true });
            return;
          }
          confirmDiscardAndEdit(current);
          return;
        }
        loadEditorForSource(current, { focus: true });
      });
      const meta = `${protocolLabel(source.protocol)} · ${source.model} · ${sourceHost(source)}`;
      sourceListEl.appendChild(
        h(
          'div',
          { class: `bb-source-row${isActive ? ' bb-source-row--active' : ''}` },
          radio,
          h(
            'div',
            { class: 'bb-source-row__main' },
            h(
              'div',
              { class: 'bb-source-row__name' },
              h('span', { text: source.name }),
              isActive ? h('span', { class: 'bb-badge bb-badge--ai' }, '当前使用') : null,
              source.hasKey ? null : h('span', { class: 'bb-badge bb-badge--danger' }, '缺少 Key'),
            ),
            h('div', { class: 'bb-source-row__meta', text: meta }),
          ),
          h('div', { class: 'bb-source-row__actions' }, editBtn),
        ),
      );
    }
    updateEditorButtons();
  }

  async function refresh() {
    themeSelect.value = themeController?.preference || themeSelect.value || 'system';
    updateThemeHint();
    refreshIdleOpacity();
    refreshDelaySettings();
    const serial = ++refreshSerial;
    try {
      const next = await service.call('llm.state');
      if (serial !== refreshSerial) return;
      state = {
        version: 2,
        activeId: next.activeId || null,
        effort: next.effort || 'off',
        sources: Array.isArray(next.sources) ? next.sources : [],
      };
    } catch (error) {
      if (serial !== refreshSerial) return;
      sourceSummaryEl.textContent = `无法加载设置：${errorText(error)}`;
      sourceSummaryEl.className = 'bb-error-text';
      return;
    }
    renderSources();
    renderEffort();
    if (!editorReady || !dirty) {
      if (editingNew && !dirty && editorReady) {
        // Keep an unsaved blank "新增来源" form when sources exist; otherwise
        // fall back to the active source so the editor always reflects saved data.
        if (state.sources.length > 0) {
          updateKeyStatus();
          updateEditorButtons();
        } else {
          startNewEditor();
        }
      } else {
        loadDefaultEditor();
      }
    } else {
      updateEditorButtons();
    }
  }

  async function activateSource(id) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await service.call('llm.setActive', { id });
      state = result.state;
      renderSources();
      if (editingId && !dirty) {
        const current = getEditingSource();
        if (current) loadEditorForSource(current);
      }
      setEditorMessage('已切换当前使用的 LLM 来源。', 'success');
      toast.show('已切换当前使用的 LLM 来源', { type: 'success' });
      updateEditorButtons();
    } catch (error) {
      setEditorMessage(`切换来源失败：${errorText(error)}`, 'error');
      renderSources();
    } finally {
      setBusy(false);
    }
  }

  async function saveSource() {
    if (busy) return;
    if (!editingId && !keyInput.value.trim()) {
      setEditorMessage('新来源必须填写 API Key。', 'error');
      keyInput.focus();
      return;
    }
    setBusy(true, 'save');
    setEditorMessage('正在加密保存来源…');
    try {
      const payload = {
        id: editingId || undefined,
        name: nameInput.value.trim(),
        protocol: protocolSelect.value,
        baseUrl: baseUrlInput.value.trim(),
        model: modelInput.value.trim(),
        apiKey: keyInput.value.trim() || undefined,
        makeActive: makeActiveInput.checked ? true : undefined,
      };
      const result = await service.call('llm.saveSource', payload);
      state = result.state;
      dirty = false;
      renderSources();
      renderEffort();
      const saved = state.sources.find((source) => source.id === result.sourceId);
      if (saved) loadEditorForSource(saved);
      else loadDefaultEditor();
      setEditorMessage('来源已保存；API Key 已加密。', 'success');
      toast.show('LLM 来源已保存', { type: 'success' });
    } catch (error) {
      setEditorMessage(`保存失败：${errorText(error)}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function testModel() {
    if (busy) return;
    if (!editingId && !keyInput.value.trim()) {
      setEditorMessage('请先填写该来源的 API Key，再测试模型。', 'error');
      keyInput.focus();
      return;
    }
    setBusy(true, 'test');
    setEditorMessage('正在测试模型：已关闭思考，并仅请求最少输出 token…');
    try {
      const result = await service.call(
        'llm.test',
        {
          sourceId: editingId || undefined,
          draft: {
            name: nameInput.value.trim(),
            protocol: protocolSelect.value,
            baseUrl: baseUrlInput.value.trim(),
            model: modelInput.value.trim(),
          },
          apiKey: keyInput.value.trim() || undefined,
        },
        { timeoutMs: LLM_TEST_TIMEOUT_MS + 15_000 },
      );
      setEditorMessage(
        `测试成功：${result.host} · ${result.model} · ${result.latencyMs} ms（协议：${protocolLabel(result.protocol)}，思考：关闭，最少输出 token）。`,
        'success',
      );
      toast.show('模型连接测试成功', { type: 'success' });
    } catch (error) {
      setEditorMessage(`测试失败：${errorText(error)}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  function cancelEdit() {
    if (busy) return;
    dirty = false;
    setEditorMessage('');
    if (editingId) {
      const current = getEditingSource();
      if (current) {
        loadEditorForSource(current);
        return;
      }
    }
    const active = state.sources.find((source) => source.id === state.activeId) || state.sources[0];
    if (active) loadEditorForSource(active);
    else startNewEditor();
  }

  function openDeleteDialog() {
    if (busy || !editingId) return;
    const source = getEditingSource();
    if (!source) return;
    const cancelBtn = button('取消', { kind: 'ghost', autofocus: true });
    const confirmBtn = button('删除来源', { kind: 'danger' });
    const modal = modals.open({
      title: `删除 LLM 来源「${source.name}」？`,
      content: [
        h('p', { text: '将删除该来源的协议、Base URL、模型 ID 与加密 API Key。若它是当前使用来源，会自动切换到其他来源或清空选择。' }),
        h('p', { class: 'bb-hint', text: '该操作只影响本脚本的模型配置，不会改动 B 站账号、黑名单或关键词。' }),
      ],
      buttons: [cancelBtn, confirmBtn],
    });
    cancelBtn.addEventListener('click', () => modal.close());
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      confirmBtn.textContent = '正在删除…';
      setBusy(true);
      try {
        const result = await service.call('llm.deleteSource', { id: source.id });
        state = result.state;
        editingId = null;
        dirty = false;
        modal.close();
        renderSources();
        renderEffort();
        loadDefaultEditor();
        setEditorMessage('来源已删除。', 'success');
        toast.show('LLM 来源已删除', { type: 'info' });
      } catch (error) {
        modal.close();
        setEditorMessage(`删除失败：${errorText(error)}`, 'error');
      } finally {
        setBusy(false);
      }
    });
  }

  async function changeEffort() {
    const next = effortSelect.value;
    const previous = state.effort;
    effortSelect.disabled = true;
    try {
      const result = await service.call('llm.setEffort', { effort: next });
      state = result.state;
      renderEffort();
      setEffortMessage(
        `思考强度已更新：${EFFORT_LEVELS.find((item) => item.value === state.effort)?.label || ''}。`,
        'success',
      );
      toast.show('思考强度已更新', { type: 'success' });
    } catch (error) {
      effortSelect.value = previous;
      setEffortMessage(`更新思考强度失败：${errorText(error)}`, 'error');
    } finally {
      effortSelect.disabled = false;
    }
  }

  themeSelect.addEventListener('change', () => {
    themeController?.setTheme(themeSelect.value);
    updateThemeHint();
  });
  idleOpacityInput.addEventListener('input', onIdleOpacityInput);
  saveDelayBtn.addEventListener('click', saveDelaySettings);
  delayMinInput.addEventListener('input', () => {
    setDelayMessage('等待时间有未保存修改；请点击“保存等待时间”。');
  });
  delayMaxInput.addEventListener('input', () => {
    setDelayMessage('等待时间有未保存修改；请点击“保存等待时间”。');
  });
  newSourceBtn.addEventListener('click', () => {
    if (busy) return;
    if (dirty) {
      setEditorMessage('当前来源有未保存修改，请先点击“保存来源”或“取消编辑”。', 'error');
      revealEditor({ focus: true });
      toast.show('请先保存或取消当前编辑', { type: 'warning' });
      return;
    }
    startNewEditor({ focus: true });
  });
  saveSourceBtn.addEventListener('click', () => {
    void saveSource();
  });
  testModelBtn.addEventListener('click', () => {
    void testModel();
  });
  cancelEditBtn.addEventListener('click', cancelEdit);
  deleteSourceBtn.addEventListener('click', openDeleteDialog);
  effortSelect.addEventListener('change', () => {
    void changeEffort();
  });

  protocolSelect.addEventListener('change', () => {
    const oldDefault = defaultBaseUrlFor(loadedProtocol).replace(/\/+$/, '');
    const current = baseUrlInput.value.trim().replace(/\/+$/, '');
    const nextProtocol = protocolSelect.value;
    if (!current || current === oldDefault) {
      baseUrlInput.value = defaultBaseUrlFor(nextProtocol);
    }
    loadedProtocol = nextProtocol;
    updateProtocolHint();
    updateEndpointPreview();
    markDirty();
  });
  for (const input of [nameInput, baseUrlInput, modelInput, keyInput]) {
    input.addEventListener('input', () => {
      if (input === baseUrlInput) updateEndpointPreview();
      markDirty();
    });
  }
  makeActiveInput.addEventListener('change', markDirty);

  themeSelect.value = themeController?.preference || 'system';
  updateThemeHint();
  refreshIdleOpacity();
  refreshDelaySettings();
  renderEffort();
  updateKeyStatus();
  updateEndpointPreview();
  updateEditorButtons();
  void refresh();

  return { element: root, refresh };
}
