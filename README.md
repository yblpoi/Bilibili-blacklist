# Bilibili 黑名单工具

一个运行在 **ScriptCat** 中的 Bilibili 黑名单用户脚本，提供：

- 首页与视频搜索页：在视频卡的 UP 主后注入“拉黑”按钮，逐个弹窗确认后拉黑；
- AI 分析：用可复现的 Skill 分析某一类视频的标题特征，生成关键词与候选 UP 主，勾选后一次确认批量拉黑；
- 黑名单整理：只读扫描全部黑名单账号，二次确认“账号已注销”后，由用户一次确认并逐个清理；
- 模型配置：自定义 host / Base URL、模型、思考强度，支持 OpenAI Chat Completions、OpenAI Responses 与 Anthropic Messages，API Key 加密保存并自动解锁。

> 本项目只操作当前已登录的 B 站账号。所有拉黑与清理都有确认窗；不会自动、静默执行任何 B 站写操作。

## 安装

环境要求：Microsoft Edge / Chrome + [ScriptCat](https://docs.scriptcat.org/) 扩展，且浏览器已登录 B 站。

### 方式一：使用 `sctl`（推荐）

```sh
sctl install dist/bilibili-blacklist.user.js
```

命令会让 ScriptCat 在浏览器中弹出安装确认，请在弹窗中批准。安装后刷新 B 站首页、搜索页或黑名单账号页即可看到右下角“黑名单工具”悬浮按钮。

### 方式二：手动导入

在 ScriptCat 管理面板中选择导入本地脚本，选中仓库中的 [bilibili-blacklist.user.js](dist/bilibili-blacklist.user.js)。

## 使用指南

### 1. 单 UP 主拉黑

1. 打开 `https://www.bilibili.com/` 首页或 `https://search.bilibili.com/` 视频搜索结果页。
2. 每张有效视频卡片的 UP 主信息后会多出一个“拉黑”按钮。点击它。
3. 确认窗会显示 UP 主名称、UID、主页链接和操作说明；默认焦点在“取消”。
4. 点击“确认拉黑”后，脚本先进入全局限速队列，随机等待 0.5–4 秒，再发送拉黑请求。成功后会显示结果并把按钮标为“已拉黑”。

按钮通过 `MutationObserver` 跟随首页无限滚动和搜索页重新渲染；同一张卡片不会重复注入按钮。按钮位置在 UP 主信息块之后。

### 2. 模型设置与 API Key

打开“模型设置”页：

| 选项 | 说明 |
| --- | --- |
| 协议 | OpenAI Chat Completions 兼容、OpenAI Responses、Anthropic Messages（Claude 兼容） |
| Base URL / 自定义 host | 可填服务根地址、到 `/v1` 的地址或完整接口地址；仅允许 HTTPS，本机 localhost / 127.0.0.1 / ::1 允许 HTTP |
| 模型 ID | 原样发送给服务端，由服务商决定可用模型名 |
| 思考强度 | 不指定 / 低 / 中 / 高；不指定时不发送思考参数 |
| API Key | 输入后点击“加密保存 Key”，输入框会立即清空 |

请求地址预览会随协议和 Base URL 实时更新：

- `openai-chat`：追加 `/chat/completions`；思考强度映射为 `reasoning_effort`；
- `openai-responses`：追加 `/responses`；思考强度映射为 `reasoning: { effort }`；
- `anthropic-messages`：追加 `/messages`；思考强度映射为 `output_config: { effort }`；鉴权使用 `x-api-key` 与 `anthropic-version`。

脚本不发送 `temperature`、`top_p` 等兼容性不一致的参数；固定提示词、JSON Schema 与本地规范化负责可复现性。若所选模型不支持该协议的某个思考参数，服务端错误会在弹窗中显示，脚本不会静默降级或伪装成成功。

#### Key 如何加密和自动解锁

- 在 `www.bilibili.com` 源生成随机 256 位 AES-GCM 设备密钥；该密钥在 WebCrypto 中 `extractable: false`，保存到同源 IndexedDB；页面脚本不能导出原始密钥。
- API Key 只用该设备密钥加密后的密文和 IV 保存在 ScriptCat GM 存储；不会写入日志、任务记录或源码。
- 使用 Key 时自动从 IndexedDB 取设备密钥并解密，因此刷新/新标签页后无需重复输入主密码。
- 搜索页和账号页通过隐藏的 `www.bilibili.com` 安全存储 iframe 使用 Key；API Key 不通过消息回传，父页面只能请求“保存 / 清除 / 用已保存设置发起 LLM 请求”。
- 清除 Key 会同时删除 GM 密文与 IndexedDB 设备密钥。

**安全边界**：这是你在需求确认时选择的“自动解锁”便利模式。它能防止只看 ScriptCat 配置、备份或日志的人直接拿到明文 Key，但不能防御已经控制浏览器、扩展、或能在 `www.bilibili.com` 同源执行代码的攻击者。若需要更强防护，应改用每次输入主密码的 KDF 方案或独立的服务端代理。

### 3. AI 分析与可复现 Skill

1. 在模型设置页配置好协议、Base URL、模型、思考强度，并加密保存 API Key。
2. 打开 B 站首页或搜索页（建议先搜索目标类别并等待卡片加载；可向下滚动后点“刷新页内视频”）。
3. 在“AI 分析”页填写类别描述，例如“标题党、AI 洗稿、引战或低质搬运类视频”。
4. 选择样片范围：
   - **当前页已加载视频**：默认发送当前页前 40 个有效视频的标题、UP 名、UID；
   - **手动勾选样片**：在面板中勾选最多 20 个代表性样片。
5. 点击“开始 AI 分析”。确认窗会展示目标 host、协议、模型、思考强度、样片数量及前 3 个样片标题。此时还没有发送任何数据；点击“确认发送并分析”才发起请求。不会发送 Cookie、CSRF 或你的账号 UID。
6. 模型返回后，脚本会做严格校验：
   - 丢弃 UID 不存在、名字与 UID 样本不一致、证据不属于该 UID 的候选；
   - 丢弃过泛关键词、重复关键词和无效长度条目；
   - 合并重复候选与证据；相同输入、固定提示词与相同模型响应得到一致的规范化结果与指纹。
7. 分析成功后，“分析结果”区显示特征、关键词与带复选框的候选 UP 主。默认**不预选**；请自行多选或点“全选可拉黑项”。
8. 点击“拉黑所选（N）”：只弹出**一次**确认窗。确认后逐个串行拉黑，每次请求前随机等待 0.5–4 秒；弹窗中显示进度、成功、失败、剩余数量，可停止（在当前请求完成后生效）。失败项不会自动重试。
9. “关键词”页可编辑关键词并重新匹配当前页标题。匹配会调用同一个 Skill 的规范化和字面匹配算法，将命中标题的 UP 主合并进上次分析的候选列表；**不会隐藏或修改任何视频卡片**。

AI 分析只看标题、UP 名与 UID，不读取视频画面、字幕或评论。页面标题中的提示注入文字在提示词中被标记为不可信数据；本地校验仍只接受样本中存在的 UID 与证据。

#### Skill 文件

可复现 Skill 位于 [skills/bilibili-video-category-analysis/SKILL.md](skills/bilibili-video-category-analysis/SKILL.md)，包含：

- [prompt.md](skills/bilibili-video-category-analysis/prompt.md)：版本化固定提示词；
- [output.schema.json](skills/bilibili-video-category-analysis/output.schema.json)：严格输出 JSON Schema；
- [reproduce.mjs](skills/bilibili-video-category-analysis/scripts/reproduce.mjs)：离线复现规范化结果与输入/输出指纹。

构建时由 [generate-skill-assets.mjs](scripts/generate-skill-assets.mjs) 将同一份提示词与 Schema 生成到 [skill-assets.js](src/generated/skill-assets.js)，再打包进用户脚本。不要把 `src/generated` 中的文件手改；运行 `npm run generate:skill` 或 `npm run build` 重新生成。

离线复现：

```sh
node skills/bilibili-video-category-analysis/scripts/reproduce.mjs \
  --input path/to/input.json \
  --response path/to/model-response.txt
```

输入 JSON 形如 `{"category_description":"...","samples":[{"id":"v1","title":"...","author_name":"...","uid":"..."}]}`；模型响应可以是原始文本或 JSON 文件。输出含 `spec_version`、`input_fingerprint`、`output_fingerprint`、规范化结果与候选列表。

### 4. 整理黑名单并清理已注销账号

1. 打开“整理黑名单”页，点击“扫描已注销账号”。扫描是只读的：按每页 20 人读取全部黑名单，且仅对名称匹配的候选逐个查资料卡做二次确认。
2. 判定标准很保守：
   - 黑名单显示名称必须精确为 `账号已注销`（兼容异体 `帐号已注销`）；
   - 资料卡名称也必须精确匹配，或资料接口明确返回账号不存在（`-404`）；
   - 网络错误、限流、风控、名称不一致或无名称都只进入“待复核”，**绝不会**进入可清理列表或被自动清理。
3. 扫描可点“停止扫描”；当前请求完成后暂停，进度和已复核结果保存。再次点击“继续扫描”会从断点接着读取，不重复抓取前面页面。扫描完成后可“重新扫描”或“重置扫描进度”。
4. 扫描完成前不会显示可清理列表，也不会发送清理请求。完成后，在“已确认注销”列表中多选或全选，点击“清理所选（N）”。
5. 清理确认窗列出全部 UID，并说明操作不可恢复；只需确认一次。确认后逐个发送取消拉黑请求（`act=6`），每次请求前随机等待 0.5–4 秒；弹窗显示进度，可停止。关掉弹窗前不会自动继续。
6. 清理中如果网络/风控/登录错误，任务暂停；剩余未处理项保存在本机。再次打开“整理黑名单”页会看到“上次清理未完成”，点击“继续清理剩余”会先再次展示确认窗；已成功和失败项不会重新发送。若关闭页面，重新进入也可从断点恢复。

### 5. 限速与请求边界

- 所有脚本发出的 B 站 API 请求都由 `www.bilibili.com` 源的可信执行器统一执行，只开放四个操作：
  - `GET /x/relation?fid=`（关系查询，界面预检/验证用）
  - `GET /x/relation/blacks`（黑名单列表）
  - `GET /x/web-interface/card`（资料卡二次确认）
  - `POST /x/relation/modify`（仅 `act=5` 拉黑、`act=6` 取消拉黑）
- 执行器使用 `navigator.locks` 命名锁 `bb-blacklist-bilibili-api-v1`，跨标签页与隐藏存储 iframe 串行化；每次请求在**持锁状态**下随机等待 `500 + floor(random × 3501)` 毫秒（含端点 500–4000ms），再发送请求。任意时刻最多 1 个脚本 B 站请求在途。
- 隐藏存储桥与 `www` 首页共用同一个 `www.bilibili.com` 源锁；因此从搜索页、账号页同时操作也不会并发发出多个 B 站请求。
- 对 HTTP 412/429、B 站风控/限流/登录/CSRF 错误，批量任务会暂停，不自动重试或加频。网络错误与写请求超时不自动重试，避免重复操作；会保存进度并提示可能未知的结果。

## 开发与验证

```sh
npm install
npm test              # Node 内置测试框架，覆盖加密、协议、解析、限速、任务与清理
npm run generate:skill
npm run build         # 重新生成 Skill 内嵌资源并打包 dist/bilibili-blacklist.user.js
npm run verify        # 校验版本/元数据/Skill 同步/根目录清洁等
```

真实浏览器验证使用 ScriptCat 的 `sctl`：

```sh
sctl install dist/bilibili-blacklist.user.js
sctl tabs open https://www.bilibili.com/ --background
sctl page reload --tab <tab-id>
```

验证记录见 [docs/VERIFICATION.md](docs/VERIFICATION.md)。真实外部 LLM 请求需要你自己的服务、模型与 API Key，本仓库未包含任何真实凭据，也没有代替你向真实 LLM 发送内容；三种协议的请求/响应路径由单元测试与浏览器模拟测试覆盖。

## 仓库结构

```text
.
├─ src/
│  ├─ main.js                 启动、路由与组件装配
│  ├─ core/                   加密、限速、协议、分析、任务、清理核心逻辑
│  ├─ ui/                     Shadow DOM 样式、面板、弹窗、各功能视图
│  └─ generated/              由 Skill 文件生成的提示词与 Schema 资源
├─ tests/                     Node 单元测试与 Skill 离线复现测试
├─ skills/bilibili-video-category-analysis/
│  ├─ SKILL.md                可复现 Skill 说明
│  ├─ prompt.md               固定系统提示词
│  ├─ output.schema.json      输出 JSON Schema
│  └─ scripts/reproduce.mjs   离线复现 CLI
├─ scripts/                   构建、Skill 资源生成、仓库验证
├─ docs/                      计划、架构与验证记录
└─ dist/bilibili-blacklist.user.js   可安装的最终用户脚本
```

仓库根目录只放标准工程文件；构建与测试临时内容放在被忽略的 `.tmp/` 或系统临时目录，不提交任何本地临时文件。

## 已知边界

- 不隐藏视频、不改内容流；不自动拉黑或自动清理。
- 不分析视频画面、音频、字幕、评论；只分析样片元数据。
- 自动解锁的 Key 无法防御已控制浏览器或同源执行环境的攻击者（见上文安全边界）。
- 各模型/代理对 `reasoning_effort`、`output_config.effort` 等参数的支持不同；不支持时由服务端报错并显示脱敏后的错误信息，脚本不静默移除参数。
- 隐藏存储桥依赖 `www.bilibili.com` 可被同站子域 iframe 嵌入；如果 B 站未来更改嵌入策略，搜索页/账号页的 AI 与写操作需要通过 `www` 首页进行或等待适配。
- 真实的 AI 分析结果取决于你选择的模型与输入；脚本保证的是流程、严格结构校验、样本证据约束与规范化可复现，而不是模型推理本身的确定性。
- `www.bilibili.com` 的页面结构由 B 站控制，若卡片类名或搜索结构变更，行内按钮注入选择器可能需要更新。

## 设计文档

- [需求确认与实施计划](docs/PLAN.md)
- [架构与安全设计](docs/ARCHITECTURE.md)
- [验证记录](docs/VERIFICATION.md)

## License

MIT，见 [LICENSE](LICENSE)。

