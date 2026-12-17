# 架构与安全设计

## 1. 总体思路

脚本是一个由 `scripts/build.mjs` 打包的单文件 ScriptCat 用户脚本。源码使用浏览器原生 ESM 与 WebCrypto，不引入运行时第三方库；测试使用 Node 内置测试框架。

### 运行位置

- **主页面上下文**：`www.bilibili.com` 首页、`search.bilibili.com` 搜索结果页、`account.bilibili.com/account/blacklist` 页面。负责 UI、页面采样、候选/关键词/任务状态展示与所有确认窗。
- **可信执行器（vault frame）**：`https://www.bilibili.com/?bb_vault=1#<随机令牌>` 的隐藏 iframe，只在主页面不是 `www.bilibili.com` 源时按需加载。负责：
  - 持有非可导出设备密钥的 IndexedDB 存储；
  - 加解密 API Key 并直接发起 LLM 请求（Key 不返回父页面）；
  - 执行 B 站 API 请求，并通过 `navigator.locks` 与所有 www 标签页共用同一个串行限速锁。
- 首页本身就是 `www.bilibili.com`，直接在本页执行上述可信逻辑，无需 iframe。

### 为什么需要隐藏 iframe

WebCrypto 的不可导出 `CryptoKey` 只能在创建它的源中保存与使用，而 ScriptCat GM 存储可跨 `*.bilibili.com` 共享。为了让搜索页也能“自动解锁”且不将明文 Key 暴露给父页面：

1. 主页面在 closed shadow root 中创建隐藏 iframe 指向 www 首页，并附带随机令牌（URL fragment 不会发往服务器）。
2. iframe 里的脚本在 `document-start` 即停止首页加载并清空文档，只保留消息桥。
3. 双方用 `postMessage` 通信；只接受配对的主页面源、`event.source` 与随机令牌同时匹配的消息。
4. 父页面通过令牌鉴权通道请求：读取来源的无密钥状态、保存/删除/切换来源、修改全局思考强度、测试模型、用**当前使用的已保存来源**发起 AI 分析、执行白名单内 B 站请求；无法读取 Key，普通分析也不能通过消息重定向 Key 的目标地址。模型测试允许带草稿配置，但只在用户点击测试的本次请求中使用，不会保存草稿。
5. 父页面同样不能直接读取 iframe 的 IndexedDB（跨源）。

## 2. 限速模型

```
main page (any origin)
   │  RPC: bili.request(kind, params)   [+ token]
   ▼
www.bilibili.com executor
   │  navigator.locks.request('bb-bili-api-v1', {mode:'exclusive'}, ...)
   │     ├─ await sleep(500 + floor(random()*3501))
   │     ├─ POST/GET Bilibili API (one in flight)
   │     └─ release lock
   ▼
result back via postMessage
```

- 所有 B 站请求由可信执行器统一构造，只开放：
  - `relation.get`：`GET /x/relation?fid=`
  - `relation.modify`：`POST /x/relation/modify`（仅 `act=5` 拉黑 / `act=6` 取消拉黑）
  - `blacklist.list`：`GET /x/relation/blacks?re_version=0&ps=20&pn=`
  - `user.card`：`GET /x/web-interface/card?mid=&photo=false`
- 批量操作的请求前随机等待发生在锁内，因此跨标签页、跨子域连续批量请求也至少间隔 500ms 且单请求在途。单 UP 主拉黑在 RPC 中传 `skipDelay: true`，由执行器跳过随机等待（不调用 `onWait`、不 `sleep`），但仍先取得同一把全局串行锁，确认后立即发送。
- `navigator.locks` 不可用时退化为同一执行器内的 Promise 串行队列；并显示能力提示。
- 批量操作的随机等待使用 `crypto.getRandomValues` 生成均匀整数，范围为 `bb:v2:request-prefs` 中配置的 `[minMs, maxMs]`（默认 500–4000ms，含端点）；每次实际批量请求前都由可信执行器重新读取，保存后立即对后续请求生效，跨标签页/隐藏桥共享；硬下限 500ms，配置上限 3,600,000ms。两端相同即为固定等待。
- 连续任务可以停止；停止信号只在当前请求完成后生效，不会撤销已发出的请求。

### 等待时间设置

- “设置”页（原“模型设置”页签）提供“等待时间”卡片：最短等待、最长等待两个整数毫秒输入框与“保存等待时间”按钮。
- 前端通过 `validateRequestDelay` 校验：整数、`minMs >= 500`、`maxMs >= minMs`、两项均不超过 3,600,000ms；校验失败不写入存储并保留原有效值。`saveRequestPrefs` 只写入校验通过的值到 `bb:v2:request-prefs`。
- 执行器通过 `createBiliExecutor({ getDelayRange: () => loadRequestPrefs(storage) })` 在每次加锁后的批量请求前读取最新区间并调用 `randomApiDelayMs(random, range)`；即使读到损坏/缺失的偏好，也由 `normalizeRequestDelay` 将下限夹到 500ms 且不会出现反向区间。`hooks.skipDelay === true` 时完全跳过等待与 `onWait`，仅执行锁、请求与 `onSend`。
- 该等待仅适用于脚本发起的**批量** B 站 API 请求（批量拉黑、扫描、资料卡复核、批量清理）；单个 UP 主拉黑不等待。LLM 请求的网络超时不受此设置影响。全局限速锁与“一次只允许一个 B 站请求在途”的约束不随设置改变。

## 3. API Key 加密与多来源条目

- 设备密钥：`crypto.subtle.generateKey({name:'AES-GCM',length:256}, false, ['encrypt','decrypt'])`，`extractable=false`，存入 www 源 IndexedDB 的 `keys` 仓库（`device-key-v1`）。多个来源共用这一把不可导出设备密钥。
- 多来源配置保存在 GM 键 `bb:v2:llm-config`；**每个来源是一个独立条目**，协议、Base URL、模型 ID 与加密 Key 在一起：

```json
{
  "version": 2,
  "activeId": "src-...",
  "effort": "off",
  "sources": [
    {
      "id": "src-...",
      "name": "工作用来源",
      "protocol": "openai-chat",
      "baseUrl": "https://gateway.example/v1",
      "model": "model-a",
      "key": {
        "version": 1,
        "alg": "AES-GCM",
        "iv": "<base64 12 bytes>",
        "ciphertext": "<base64>",
        "updatedAt": "<ISO time>"
      },
      "createdAt": "<ISO time>",
      "updatedAt": "<ISO time>"
    }
  ],
  "updatedAt": "<ISO time>"
}
```

- `effort` 是顶层全局偏好（`off` / `low` / `medium` / `high`），独立于来源条目；修改它只写顶层字段，不会改动 `sources`。
- 旧版 `bb:v1:settings` + `bb:v1:vault` 在首次升级且不存在 v2 配置时自动迁移为一个来源条目（密文原样保留，协议/Base URL/模型/旧 effort 一并迁移），随后只读写 v2 配置；旧键不删除。
- 保存来源时：只读入密码框 → 发送给可信执行器 → `vault.encryptToRecord` 生成密文记录 → 写入该来源的 `key` → 清空输入框 → 返回不含密文/Key 的 `publicState`。编辑已有来源时 API Key 留空会保留原密文记录。Key 不写 DOM 文本、日志或任务记录。
- 使用 Key 时：执行器通过 `vault.useRecordSecret(record, callback)` 从 IndexedDB 取设备密钥 → 解密到局部变量 → 只在回调内用于构造当前出站请求的鉴权头 → `finally` 中丢弃引用。JavaScript 字符串不可变，不能保证内存零化；安全文档如实说明。
- 错误消息：仅显示 HTTP 状态与服务端错误摘要；如果错误文本中意外包含当前 Key，会用 `[REDACTED]` 替换。
- 删除来源只移除该条目及其密文，不影响其他来源；旧版清除设备密钥的方法保留用于兼容，不再作为多来源界面的操作入口。

### 威胁模型摘要

**能防住**：仅读取 ScriptCat 存储/备份、查看源文件、查看日志、查看导出的任务记录、从父页面消息读取 Key。

**不能防住**：已控制浏览器/扩展进程、能执行 www.bilibili.com 同源代码或恶意扩展。自动解锁是用户确认的便利性取舍。

## 4. LLM 协议适配

- 统一输入：系统提示词来自固定 Skill；用户内容为序列化后的分析输入 JSON。
- **openai-chat**：`POST {base}/chat/completions`，`Authorization: Bearer <key>`；正文 `{model, messages:[system,user], stream:false}`；`reasoning_effort` 为 `none`（关闭思考）或 low/medium/high。
- **openai-responses**：`POST {base}/responses`，`Authorization: Bearer <key>`；正文 `{model, instructions, input, stream:false}`；`reasoning: { effort }` 的 effort 为 `none`（关闭思考）或 low/medium/high。
- **anthropic-messages**：`POST {base}/messages`，`x-api-key:<key>`、`anthropic-version:2023-06-01`、`anthropic-dangerous-direct-browser-access:true`；正文 `{model, max_tokens:8192, system, messages:[{role:'user',content}]}`；关闭思考时加 `thinking:{type:'disabled'}`，其余强度加 `output_config:{effort}`。
- 统一提取文本：
  - Chat：`choices[0].message.content`（字符串或内容片段数组）。
  - Responses：遍历 `output[].content[]` 收集 `output_text`，兼容 SDK 聚合字段 `output_text`。
  - Messages：`content[]` 中 `type==='text'` 的 `text` 拼接。
- 不发送 `temperature`、`top_p` 等兼容性差或已被部分模型拒绝的参数；模型严格按提示词返回 JSON，解析失败或校验失败直接报错，不自动重试、不扣二次费用。

### 4.1 模型连接测试

- `llm.test` 接受 `sourceId` + 可选 `draft` + 可选 `apiKey`：新来源草稿必须带 Key；已保存来源留空 Key 时由可信执行器解密该来源的密文；传入草稿只参与本次测试，不写入配置。
- 测试始终使用 `effort: 'off'`，并覆盖最小输出预算：OpenAI Chat `max_tokens=1`、Anthropic Messages `max_tokens=1`、OpenAI Responses `max_output_tokens=16`；系统与用户提示词为极短连接测试文本。
- 测试成功条件：HTTP 2xx、响应是有效 JSON、且不存在 provider 错误对象（`error` 字段）。不要求可解析正文，因为最小 token 可能导致空文本、截断或 `finish_reason=length`；失败错误同样做 Key 脱敏，不自动重试。

## 5. 内置分析提示词（Skill）与确定性后处理

分析 Skill 只作为**内置提示词**存在于用户脚本中，用户无需在本地安装、运行任何 Skill、CLI 或复现脚本：

- 提示词源文件：`src/prompts/bilibili-video-category-analysis.prompt.md`（固定系统提示词，含版本占位符）。
- 输出结构约束：`src/prompts/bilibili-video-category-analysis.schema.json`。
- 说明文档：`docs/SKILL.md`（不参与运行，只是开发与维护说明）。
- 构建时 `scripts/generate-skill-assets.mjs` 读取上述两份源文件生成 `src/generated/skill-assets.js`，并被打包进 `dist/bilibili-blacklist.user.js`；`npm run build` 会自动同步，防止提示词漂移。仓库不再提供本地 Skill 运行/离线复现脚本。

确定性后处理：

1. 页面样本按 DOM 顺序编号 `v1..vN`，去重；记录页内序号、标题、UP 名、UID。
2. 输入 JSON 使用固定字段顺序、紧凑序列化，计算 SHA-256 作为输入指纹。
3. LLM 响应先严格解析 JSON（允许被 Markdown 代码围栏包裹），校验字段类型与数量。
4. 只接受样本中出现过的 `uid` 且 `name` 与同一 UID 的样本作者一致的候选；只接受样本内的证据 ID；不满足者丢弃并报告丢弃数量。
5. 关键词做 Unicode NFKC、去首尾空白、压缩连续空白、大小写折叠；按首次出现顺序去重，过滤过长/过短项。
6. 候选按 UID 合并去重，证据按样本编号排序；关键词匹配采用同一规范化函数的子串匹配。
7. 保存 `analysis_spec_version`、`input_fingerprint`、`model`、`protocol`、`host`、`createdAt`。相同输入、提示词版本与模型响应得到逐字节一致的规范化结果。

## 6. 页面采样

- 仅处理 `.bili-video-card` 内有标题文本、UP 主链接（`a.bili-video-card__info--owner[href*="space.bilibili.com/"]`）与作者名的卡片。
- UID 从 `space.bilibili.com/<数字>` 解析；标题优先取 `.bili-video-card__info--tit` 的 `title` 属性。
- 当前页样本模式：按 DOM 顺序取前 40 个唯一有效视频；手动样片模式：用户在面板的页面视频列表中勾选，最多 20 个。
- 不读取视频正文、评论、字幕或 Cookie；请求 JSON 只包含类别描述与样本 `{id,title,author_name,uid}`。

## 7. 模块划分

```
src/
  main.js                  启动与页面装配
  core/
    constants.js           全局常量、存储键
    storage.js             GM 存储适配
    crypto.js              AES-GCM、设备密钥创建
    idb-key-store.js       IndexedDB 非导出设备密钥
    vault.js               自动解锁加密仓库
    llm-config.js          v2 多来源配置、校验、旧版迁移、公共状态
    llm-service.js         多来源 CRUD、来源解密、模型测试、AI 分析
    settings.js            Base URL 安全校验与端点预览
    rpc.js                 主页面 <-> vault frame 消息桥
    executor.js            www 源可信执行器、全局限速、B 站白名单请求
    llm-protocols.js       协议 URL、请求与响应提取
    ai-analysis.js         prompt 输入、解析、验证、关键词、匹配
    cleanup.js             注销判定、扫描/清理状态转换
    batch-job.js           批量拉黑任务状态机与断点恢复
    ui-prefs.js            主题、悬浮按钮位置与失焦不透明度偏好
    request-prefs.js       批量 B 站请求的等待时间区间、校验与 500ms 下限
  ui/
    styles.js              Shadow DOM 样式
    dom.js / modal.js / toast.js / shell.js  通用 DOM、确认窗、Toast、面板框架
    theme.js               浅色 / 深色 / 跟随系统控制器
    fab-controller.js      悬浮按钮拖动、吸边、失焦透明
    card-buttons.js        首页/搜索页行内按钮
    settings-view.js       外观、多来源编辑器、测试模型、全局思考强度
    ai-view.js             样片选择、AI 确认、结果、候选链接、清除分析
    keywords-view.js       关键词编辑与本地匹配
    cleanup-view.js / cleanup-removal-dialog.js  清理界面与确认流程
    batch-block-dialog.js  一次确认的批量拉黑进度弹窗
  generated/
    skill-assets.js        构建生成（提示词、Schema、版本）
  prompts/
    bilibili-video-category-analysis.prompt.md   固定提示词源文件
    bilibili-video-category-analysis.schema.json 输出 Schema 源文件
```

## 8. 数据与隐私

- 本地存储（同一脚本的 GM 存储跨子域共享）：
  - `bb:v2:llm-config`：来源条目（协议/Base URL/模型/加密 Key 密文）、当前来源 ID、全局思考强度；
  - `bb:v2:ui-prefs`：主题偏好（system/light/dark）与悬浮按钮吸附边/垂直位置、`idleOpacityPercent`（0–100，默认 22）；
  - `bb:v2:request-prefs`：B 站请求等待时间区间 `{version:1,minMs,maxMs,updatedAt}`（默认 500–4000ms，minMs 硬下限 500ms）；
  - `bb:v1:keywords`、`bb:v1:last-analysis`、`bb:v1:known-blocked`、批量/清理任务断点等既有键。
  - 所有条目带版本号；旧版 `bb:v1:settings` / `bb:v1:vault` 只用于一次性迁移，不再由新界面写入。
- 不保存 LLM 返回的推理过程；仅保存结构化分析结果、输入指纹、模型与时间。
- 发送给 LLM 的数据仅限用户输入的类别描述、样本标题/UP 名/UID；不包含 Cookie、CSRF、账号 UID 或浏览历史。

## 9. 界面状态与交互

### 主题

- `src/core/ui-prefs.js` 保存 `theme: 'system' | 'light' | 'dark'`，默认 `system`。
- `src/ui/theme.js` 在 `www`/搜索/账号页的 Shadow DOM host 与 `document.documentElement` 写入 `data-bb-theme="light|dark"`；主题变量由 `styles.js` 的 `:host` / `:host([data-bb-theme="dark"])` 定义，行内“拉黑”按钮样式通过 `html[data-bb-theme="dark"] .bb-row-block` 适配。
- `system` 模式监听 `matchMedia('(prefers-color-scheme: dark)')` 的 `change` 事件并即时重新应用；切换偏好写入 `bb:v2:ui-prefs`。

### 悬浮按钮拖动与吸边

- `createFabController` 管理 DOM 事件与位置状态；初始从 `ui-prefs.fab` 恢复吸附边与 `top`，无记录时默认右侧靠下。
- `pointerdown` 记录起点并调用 `setPointerCapture`；只有移动超过 5px 才进入拖动，避免误触发点击；`pointerup` 后若发生拖动则抑制紧随其后的 `click`，面板不会被意外打开。
- 释放后按按钮中心相对视口中心选择左/右边缘（`left:0` 或 `right:0`），垂直位置限制在 `8px` 到视口高度减按钮高度减 `8px` 之间，并持久化到 `ui-prefs.fab`。
- 拖动采用按钮中心坐标；当胶囊靠近左右边缘（72px 内）时，`bb-fab--compact` 通过 width / padding / border-radius / label opacity 过渡动画收缩为 42px 单字“黑”圆球，避免文字竖排；离开边缘或松开鼠标时移除该类并恢复完整胶囊。松开后按中心选择最近左右边缘并恢复样式。
- 失去鼠标悬停、键盘焦点或窗口失焦时，添加 `bb-fab--idle`，不透明度读取 `--fab-idle-opacity`（来自 `ui-prefs.fab.idleOpacityPercent`，0–100%，默认 22%）；鼠标移入或键盘聚焦时移除。按钮始终保持可点击/可聚焦；窗口 `resize` 时重新夹取位置。
- 打开面板时焦点移入当前页签，使悬浮按钮失焦并进入透明吸附状态；页面刷新后恢复上次的吸附边与高度。

### 候选主页链接与清除分析结果

- 候选列表每行是独立 `div`（不是 `<label>`），UP 主名称是 `target="_blank" rel="noopener noreferrer"` 的 `https://space.bilibili.com/<UID>` 链接；点击链接不会切换勾选。点击候选行其他文字仍可切换勾选。
- “清除分析结果”按钮只出现在有分析结果时。确认弹窗后删除 `bb:v1:last-analysis` 并清空当前候选选择；不动 `bb:v1:keywords`、LLM 配置、未完成批量队列或 B 站黑名单。

## 10. 失败与恢复

- B 站接口返回 `code !== 0`：显示服务端 `message` 摘要；`-101`（未登录）、`-111`（CSRF 失败）等提示重新登录；`-412/-509/-799` 等视为限流/风控并停止当前任务，不自动重试。
- 单次网络失败：不自动重试写操作，避免重复；在结果中标记失败，由用户再次确认后重试。
- 扫描和清理的进度保存在 GM 存储。页面刷新或停止后再次打开对应页签，可看到未完成进度并继续；清理续跑会再次弹确认窗。
- 隐藏桥超时/失败：禁用依赖其的功能并提示刷新，不会退回到向不安全地址发送 Key。
