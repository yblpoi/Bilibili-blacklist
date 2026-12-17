import {
  EFFORT_LEVELS,
  PROTOCOLS,
  PROTOCOL_META,
} from '../core/constants.js';
import {
  endpointPreview,
  loadSettings,
  saveSettings,
  validateBaseUrl,
} from '../core/settings.js';
import { button, errorText, h } from './dom.js';

function createField(id, labelText, control, hintText) {
  return h(
    'div',
    { class: 'bb-field' },
    h('label', { class: 'bb-label', for: id }, labelText),
    control,
    hintText ? h('p', { class: 'bb-hint', text: hintText }) : null,
  );
}

export function createSettingsView(options) {
  const { storage, service, modals, toast, onChanged } = options;
  let loadedProtocol = 'openai-chat';
  let vaultStatus = 'unknown';
  let savingKey = false;

  const protocolSelect = h('select', {
    class: 'bb-select',
    id: 'bb-setting-protocol',
    'aria-label': 'LLM 协议',
  });
  for (const protocol of PROTOCOLS) {
    protocolSelect.appendChild(
      h('option', { value: protocol, text: PROTOCOL_META[protocol].label }),
    );
  }

  const baseUrlInput = h('input', {
    class: 'bb-input',
    id: 'bb-setting-base-url',
    type: 'url',
    inputmode: 'url',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: 'https://api.openai.com/v1',
  });
  const endpointEl = h('div', { class: 'bb-code-line', id: 'bb-setting-endpoint' });
  const endpointWrap = h(
    'div',
    { class: 'bb-field' },
    h('span', { class: 'bb-label' }, '最终请求地址预览'),
    endpointEl,
  );
  const protocolHint = h('p', {
    class: 'bb-hint',
    text: PROTOCOL_META['openai-chat'].endpointHint,
  });
  const protocolField = createField(
    'bb-setting-protocol',
    '协议',
    protocolSelect,
    null,
  );
  protocolField.appendChild(protocolHint);

  const modelInput = h('input', {
    class: 'bb-input',
    id: 'bb-setting-model',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    placeholder: '由你的服务商提供，例如 gpt-5.2',
  });
  const effortSelect = h('select', {
    class: 'bb-select',
    id: 'bb-setting-effort',
    'aria-label': '思考强度',
  });
  for (const item of EFFORT_LEVELS) {
    effortSelect.appendChild(h('option', { value: item.value, text: item.label }));
  }

  const settingsMessage = h('p', { class: 'bb-hint', role: 'status' });
  const saveSettingsBtn = button('保存模型设置', { kind: 'primary' });

  const vaultStatusEl = h('p', { class: 'bb-hint', role: 'status' });
  const keyInput = h('input', {
    class: 'bb-input',
    id: 'bb-setting-api-key',
    type: 'password',
    autocomplete: 'new-password',
    autocapitalize: 'off',
    spellcheck: 'false',
    placeholder: '输入新的 API Key 以加密保存或替换',
  });
  const saveKeyBtn = button('加密保存 Key', { kind: 'primary' });
  const deleteKeyBtn = button('清除已保存的 Key', { kind: 'ghost' });
  const keyMessage = h('p', { class: 'bb-hint', role: 'status' });

  const root = h(
    'div',
    { class: 'bb-settings' },
    h('div', { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, '模型与请求地址'),
      protocolField,
      createField('bb-setting-base-url', 'Base URL / 自定义 host', baseUrlInput, null),
      endpointWrap,
      createField('bb-setting-model', '模型 ID', modelInput, '使用服务商提供的准确模型 ID；文本原样发送。'),
      createField('bb-setting-effort', '思考强度', effortSelect, '“不指定”不会发送思考参数；低 / 中 / 高按协议映射到 reasoning_effort、reasoning.effort 或 output_config.effort。'),
      h('div', { class: 'bb-row bb-row--between' }, saveSettingsBtn, settingsMessage),
    ),
    h('div', { class: 'bb-card' },
      h('h3', { class: 'bb-section-title' }, 'API Key（加密保存，自动解锁）'),
      vaultStatusEl,
      createField(
        'bb-setting-api-key',
        'API Key',
        keyInput,
        '留空表示保持现有 Key 不变。保存后输入框会立即清空，Key 不会写入日志或出现在错误信息中。',
      ),
      h('div', { class: 'bb-toolbar' }, saveKeyBtn, deleteKeyBtn),
      keyMessage,
    ),
    h('div', { class: 'bb-note' },
      '安全说明：API Key 使用 AES-256-GCM 加密后保存在 ScriptCat 存储；设备密钥是保存在本机 www.bilibili.com IndexedDB 中、不可导出的 WebCrypto 密钥。自动解锁可避免每次输入主密码，但不能防御已控制浏览器、扩展或 B 站同源脚本执行环境的攻击者。',
    ),
  );

  function updateProtocolHint() {
    const meta = PROTOCOL_META[protocolSelect.value] || PROTOCOL_META['openai-chat'];
    protocolHint.textContent = meta.endpointHint;
  }

  function updateEndpointPreview() {
    const baseUrl = baseUrlInput.value.trim();
    const baseCheck = validateBaseUrl(baseUrl);
    if (!baseCheck.ok) {
      endpointEl.textContent = baseCheck.error;
      return;
    }
    const endpoint = endpointPreview(protocolSelect.value, baseUrl);
    endpointEl.textContent = endpoint
      ? `最终请求地址：${endpoint}`
      : '当前协议与 Base URL 无法组成有效地址。';
  }

  function setSettingsMessage(message, kind = 'hint') {
    settingsMessage.textContent = message || '';
    settingsMessage.className =
      kind === 'error' ? 'bb-error-text' : kind === 'success' ? 'bb-success-text' : 'bb-hint';
  }

  function setKeyMessage(message, kind = 'hint') {
    keyMessage.textContent = message || '';
    keyMessage.className =
      kind === 'error' ? 'bb-error-text' : kind === 'success' ? 'bb-success-text' : 'bb-hint';
  }

  function showVaultStatus(status) {
    vaultStatus = status;
    if (status === 'ready') {
      vaultStatusEl.textContent = '状态：已加密保存 API Key，可自动解锁。';
      vaultStatusEl.className = 'bb-success-text';
      deleteKeyBtn.disabled = false;
    } else if (status === 'empty') {
      vaultStatusEl.textContent = '状态：尚未保存 API Key。';
      vaultStatusEl.className = 'bb-hint';
      deleteKeyBtn.disabled = true;
    } else if (status === 'missing-device-key') {
      vaultStatusEl.textContent = '状态：密文存在，但本机设备密钥已失效，请重新保存 API Key。';
      vaultStatusEl.className = 'bb-error-text';
      deleteKeyBtn.disabled = false;
    } else if (status === 'corrupt') {
      vaultStatusEl.textContent = '状态：已保存的密文格式异常，请清除后重新保存 API Key。';
      vaultStatusEl.className = 'bb-error-text';
      deleteKeyBtn.disabled = false;
    } else {
      vaultStatusEl.textContent = '状态：正在检查安全存储…';
      vaultStatusEl.className = 'bb-hint';
      deleteKeyBtn.disabled = true;
    }
  }

  function refreshFromStorage() {
    const loaded = loadSettings(storage);
    const settings = loaded.settings;
    protocolSelect.value = PROTOCOLS.includes(settings.protocol)
      ? settings.protocol
      : 'openai-chat';
    baseUrlInput.value = settings.baseUrl || PROTOCOL_META[protocolSelect.value].defaultBaseUrl;
    modelInput.value = settings.model || '';
    effortSelect.value = EFFORT_LEVELS.some((item) => item.value === settings.effort)
      ? settings.effort
      : 'off';
    loadedProtocol = protocolSelect.value;
    updateProtocolHint();
    updateEndpointPreview();
    if (loaded.errors?.length && loaded.errors.length > 0) {
      setSettingsMessage(`已保存的配置需要修正：${loaded.errors.join('；')}`, 'error');
    }
  }

  async function refreshVaultStatus() {
    showVaultStatus('unknown');
    try {
      const status = await service.call('vault.status');
      showVaultStatus(status?.status || 'corrupt');
    } catch (error) {
      vaultStatus = 'error';
      vaultStatusEl.textContent = `无法访问安全存储：${errorText(error)}`;
      vaultStatusEl.className = 'bb-error-text';
      deleteKeyBtn.disabled = true;
    }
  }

  protocolSelect.addEventListener('change', () => {
    const oldDefault = PROTOCOL_META[loadedProtocol]?.defaultBaseUrl?.replace(/\/+$/, '') || '';
    const current = baseUrlInput.value.trim().replace(/\/+$/, '');
    const nextProtocol = protocolSelect.value;
    if (!current || current === oldDefault) {
      baseUrlInput.value = PROTOCOL_META[nextProtocol]?.defaultBaseUrl || '';
    }
    loadedProtocol = nextProtocol;
    updateProtocolHint();
    updateEndpointPreview();
    setSettingsMessage('');
  });
  baseUrlInput.addEventListener('input', () => {
    updateEndpointPreview();
    setSettingsMessage('');
  });

  saveSettingsBtn.addEventListener('click', () => {
    const result = saveSettings(storage, {
      version: 1,
      protocol: protocolSelect.value,
      baseUrl: baseUrlInput.value,
      model: modelInput.value,
      effort: effortSelect.value,
    });
    if (!result.ok) {
      setSettingsMessage(result.errors.join('；'), 'error');
      return;
    }
    updateEndpointPreview();
    setSettingsMessage('模型设置已保存。', 'success');
    toast.show('模型设置已保存', { type: 'success' });
    onChanged?.();
  });

  keyInput.addEventListener('input', () => setKeyMessage(''));

  saveKeyBtn.addEventListener('click', async () => {
    if (savingKey) return;
    const candidate = keyInput.value.trim();
    if (!candidate) {
      setKeyMessage('请输入要保存的 API Key。', 'error');
      keyInput.focus();
      return;
    }
    savingKey = true;
    saveKeyBtn.disabled = true;
    saveKeyBtn.textContent = '正在加密保存…';
    setKeyMessage('正在交给安全存储组件加密…');
    try {
      await service.call('vault.saveKey', { apiKey: candidate });
      keyInput.value = '';
      await refreshVaultStatus();
      setKeyMessage('API Key 已加密保存，并会自动解锁使用。', 'success');
      toast.show('API Key 已加密保存', { type: 'success' });
      onChanged?.();
    } catch (error) {
      setKeyMessage(`保存失败：${errorText(error)}`, 'error');
    } finally {
      savingKey = false;
      saveKeyBtn.disabled = false;
      saveKeyBtn.textContent = '加密保存 Key';
    }
  });

  deleteKeyBtn.addEventListener('click', () => {
    const cancelBtn = button('取消', { kind: 'ghost', autofocus: true });
    const confirmBtn = button('清除密钥', { kind: 'danger' });
    const modal = modals.open({
      title: '清除已保存的 API Key？',
      content: [
        h('p', { text: '这会删除加密保存的 API Key 与本机设备密钥。清除后需要重新输入 API Key 才能使用 AI 分析。' }),
        h('p', { class: 'bb-hint', text: '该操作只影响本脚本的本地配置，不会改动 B 站账号或黑名单。' }),
      ],
      buttons: [cancelBtn, confirmBtn],
    });
    cancelBtn.addEventListener('click', () => modal.close());
    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      cancelBtn.disabled = true;
      confirmBtn.textContent = '正在清除…';
      try {
        await service.call('vault.deleteKey');
        modal.close();
        keyInput.value = '';
        setKeyMessage('已清除保存的 API Key。', 'success');
        toast.show('已清除 API Key', { type: 'info' });
        await refreshVaultStatus();
        onChanged?.();
      } catch (error) {
        confirmBtn.disabled = false;
        cancelBtn.disabled = false;
        confirmBtn.textContent = '重试清除';
        setKeyMessage(`清除失败：${errorText(error)}`, 'error');
        modal.close();
      }
    });
  });

  refreshFromStorage();
  showVaultStatus('unknown');

  return {
    element: root,
    refreshFromStorage,
    refreshVaultStatus,
    get vaultStatus() {
      return vaultStatus;
    },
  };
}

