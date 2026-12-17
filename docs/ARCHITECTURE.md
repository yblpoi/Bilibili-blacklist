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
4. 父页面只能请求“保存/清除 Key、检查状态、用**已保存的**设置发起 LLM 请求、执行白名单内 B 站请求”；无法读取 Key，也不能通过消息重定向 Key 的目标地址。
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
- 请求前随机等待发生在锁内，因此跨标签页、跨子域连续请求也至少间隔 500ms 且单请求在途。
- `navigator.locks` 不可用时退化为同一执行器内的 Promise 串行队列；并显示能力提示。
- 随机等待使用 `crypto.getRandomValues` 生成均匀整数，范围 500–4000ms（含端点）。
- 连续任务可以停止；停止信号只在当前请求完成后生效，不会撤销已发出的请求。

## 3. API Key 加密与自动解锁

- 设备密钥：`crypto.subtle.generateKey({name:'AES-GCM',length:256}, false, ['encrypt','decrypt'])`，`extractable=false`，存入 www 源 IndexedDB 的 `keys` 仓库（`device-key-v1`）。
- API Key 密文：`AES-GCM`，每条密文随机 12 字节 IV；存储于 GM 键 `bb:v1:vault`：

```json
{
  "version": 1,
  "alg": "AES-GCM",
  "iv": "<base64 12 bytes>",
  "ciphertext": "<base64>",
  "updatedAt": "<ISO time>"
}
```

- 保存 Key 时：只读入密码框 → 发送给执行器 → 立即加密 → 清空输入框 → 仅返回 `hasKey` 状态。Key 不写 DOM、GM 配置、日志或任务记录。
- 使用 Key 时：执行器从 IndexedDB 取设备密钥 → 解密到局部变量 → 仅用于组装当前 LLM 请求的鉴权头 → `finally` 中尽力清空引用。由于 JavaScript 字符串不可变，无法保证内存零化；安全文档会如实说明。
- 错误消息：仅显示 HTTP 状态与服务端错误的摘要；如果错误文本中意外包含当前 Key，会用 `[REDACTED]` 替换。
- 设备密钥不可导出；清除 Key 时同时删除 GM 密文与 IndexedDB 密钥。

### 威胁模型摘要

**能防住**：仅读取 ScriptCat 存储/备份、查看源文件、查看日志、查看导出的任务记录、从父页面消息读取 Key。

**不能防住**：已控制浏览器/扩展进程、能执行 www.bilibili.com 同源代码或恶意扩展。自动解锁是用户确认的便利性取舍。

## 4. LLM 协议适配

- 统一输入：系统提示词来自固定 Skill；用户内容为序列化后的分析输入 JSON。
- **openai-chat**：`POST {base}/chat/completions`，`Authorization: Bearer <key>`；正文 `{model, messages:[system,user], stream:false}`；`effort !== 'off'` 时加 `reasoning_effort`。
- **openai-responses**：`POST {base}/responses`，`Authorization: Bearer <key>`；正文 `{model, instructions, input, stream:false}`；`effort !== 'off'` 时加 `reasoning:{effort}`。
- **anthropic-messages**：`POST {base}/messages`，`x-api-key:<key>`、`anthropic-version:2023-06-01`、`anthropic-dangerous-direct-browser-access:true`；正文 `{model, max_tokens:8192, system, messages:[{role:'user',content}]}`；`effort !== 'off'` 时加 `output_config:{effort}`。
- 统一提取文本：
  - Chat：`choices[0].message.content`（字符串或内容片段数组）。
  - Responses：遍历 `output[].content[]` 收集 `output_text`，兼容 SDK 聚合字段 `output_text`。
  - Messages：`content[]` 中 `type==='text'` 的 `text` 拼接。
- 不发送 `temperature`、`top_p` 等兼容性差或已被部分模型拒绝的参数；模型严格按提示词返回 JSON，解析失败或校验失败直接报错，不自动重试、不扣二次费用。

## 5. 分析 Skill 与确定性后处理

`skills/bilibili-video-category-analysis/` 是单一事实来源：

- `SKILL.md`：使用场景、输入、流程、规则与复现方法。
- `prompt.md`：固定系统提示词（含版本）。
- `output.schema.json`：允许的结构与数量约束。
- `scripts/reproduce.mjs`：给定输入与模型原始响应，离线生成规范化结果与 SHA-256 指纹。

构建时 `scripts/generate-skill-assets.mjs` 读取 `prompt.md` 与 `output.schema.json` 生成 `src/generated/skill-assets.js`，防止提示词漂移。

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
    rpc.js                 主页面 <-> vault frame 消息桥
    executor.js            www 源可信执行器、全局限速、B 站白名单请求
    llm-protocols.js       协议 URL、请求与响应提取
    settings.js            配置校验与默认值
    ai-analysis.js         prompt 输入、解析、验证、关键词、匹配
    cleanup.js             注销判定、扫描/清理状态转换
    jobs.js                串行任务执行、断点状态
  ui/
    styles.js              Shadow DOM 样式
    components.js          通用 DOM 与确认窗
    card-buttons.js        首页/搜索页行内按钮
    panel.js               管理面板与四个页签
  generated/
    skill-assets.js        构建生成（提示词、Schema、版本）
```

## 8. 数据与隐私

- 本地存储（同一脚本的 GM 存储跨子域共享）：设置（非密钥）、关键词、最近候选、扫描/批量任务断点、已拉黑 UID 缓存。所有条目带版本号。
- 不保存 LLM 返回的推理过程；仅保存结构化分析结果、输入指纹、模型与时间。
- 发送给 LLM 的数据仅限用户输入的类别描述、样本标题/UP 名/UID；不包含 Cookie、CSRF、账号 UID 或浏览历史。

## 9. 失败与恢复

- B 站接口返回 `code !== 0`：显示服务端 `message` 摘要；`-101`（未登录）、`-111`（CSRF 失败）等提示重新登录；`-412/-509/-799` 等视为限流/风控并停止当前任务，不自动重试。
- 单次网络失败：不自动重试写操作，避免重复；在结果中标记失败，由用户再次确认后重试。
- 扫描和清理的进度保存在 GM 存储。页面刷新或停止后再次打开对应页签，可看到未完成进度并继续；清理续跑会再次弹确认窗。
- 隐藏桥超时/失败：禁用依赖其的功能并提示刷新，不会退回到向不安全地址发送 Key。

