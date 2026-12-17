# 验证记录

验证时间：2026-12-17（Asia/Shanghai）

环境：

- Windows，Node.js 26.15.0，npm 11.21.3
- `sctl` 0.4.1 守护进程；Edge 159.0.4402.55；ScriptCat 1.5.2（`edge-f7f5`）
- B 站账号在验证时已登录；未记录或写入 Cookie、CSRF、API Key 到仓库

## 1. 自动化测试

```sh
npm test
```

结果：**76 项通过，0 项失败**（最后运行于交付前）。

覆盖范围：

- AES-256-GCM 加密/解密、`extractable: false` 设备密钥、密文篡改失败、缺失设备密钥、Key 清除与密文替换；
- OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 的 URL 归一化、请求头/请求体、思考强度映射、文本提取与错误脱敏；
- 自定义 Base URL 校验（仅 HTTPS，本机回环可 HTTP）；
- 每次 500–4000ms 随机延时、`navigator.locks` 参数、Promise 串行回退、缺少 CSRF 时零请求、HTTP 412/429/网络错误不重试；
- 样片输入规范化、严格 JSON 解析、样本证据校验、伪造 UID/证据丢弃、关键词规范化与本地标题匹配、候选合并、指纹确定性；
- 离线复现 CLI：同一输入与模型响应两次输出逐字节一致；
- 关键词存储、批量拉黑任务的状态机、停止与断点恢复、风控暂停、失败项不自动重试；
- 已注销账号双条件判定（含 `-412` 等错误不确认）、分页扫描、资料卡复核、扫描停止/续跑、清理 `act=6` 状态机与中断恢复；
- 仓库验证脚本：版本与元数据一致、Skill 生成资源同步、根目录无临时文件、无硬编码 Key。

## 2. 构建与仓库检查

```sh
npm run build
npm run verify
```

结果见交付前最后一次命令输出：`dist/bilibili-blacklist.user.js` 成功生成；`verify ok`。用户脚本元数据包含：

- `@match`：`www.bilibili.com/*`、`search.bilibili.com/*`、`account.bilibili.com/account/blacklist*`
- `@run-at document-start`
- `GM_getValue` / `GM_setValue` / `GM_deleteValue` / `GM_xmlhttpRequest`
- `@connect *`（用于用户自定义 LLM host）

## 3. ScriptCat 安装与真实页面

通过 `sctl install` 安装构建产物；ScriptCat 内脚本名称为“Bilibili 黑名单工具”，已启用。

- **首页** (`https://www.bilibili.com/`)：脚本挂载；每张有效视频卡片的 UP 主信息块后出现且仅出现 1 个“拉黑”按钮；动态加载卡片后按钮随 `MutationObserver` 追加。
- **视频搜索页** (`https://search.bilibili.com/all?keyword=编程&search_source=5`)：脚本挂载，40 张视频卡片均注入按钮。
- **黑名单账号页** (`https://account.bilibili.com/account/blacklist`)：脚本挂载，当前路径属于 `account` 路由；可打开“整理黑名单”页并显示扫描进度/结果。
- **控制台**：在搜索页通过 `sctl debug` 过滤脚本名与 `vault` 关键词，未发现脚本相关错误。

## 4. 加密与隐藏存储桥

在**搜索页**的真实 ScriptCat 环境中：

1. 打开“模型设置”，等隐藏 `www.bilibili.com` iframe 就绪，状态显示“尚未保存 API Key”。
2. 通过界面保存一个临时测试 Key；状态变为“已加密保存 API Key，可自动解锁”，输入框清空。
3. 在 `www.bilibili.com` 首页源直接读取 IndexedDB：存在 `device-key-v1`，`type=secret`、`extractable=false`、`algorithm=AES-GCM`、`length=256`。UI 消息跨源桥接正常，测试 Key 未回传父页面。
4. 通过界面“清除已保存的 Key”并在弹窗确认；状态回到“尚未保存 API Key”，再次读取 IndexedDB 确认设备密钥不存在。
5. 在 `account.bilibili.com/account/blacklist` 页面重复检查隐藏桥：能正常读取“尚未保存 API Key”状态。

说明：真实 ScriptCat 中直接读取 GM 存储不是用户界面能力；GM 中只有密文由单元测试及保存流程代码验证。测试 Key 为临时假值，已清除。

## 5. 真实只读扫描（未清理任何账号）

在已安装脚本的搜索页“整理黑名单”中扫描当前账号黑名单：

- 读取 **724 人 / 37 页**，页大小 20；扫描过程中显示跨页进度与“全局限速队列”等待提示。
- 对黑名单中名称匹配的 16 个候选逐个查资料卡；结果显示：
  - **已确认注销：16 个**
  - **待复核：0 个**
  - 全部 16 个均因黑名单与资料卡名称都为“账号已注销”而确认。
- 未勾选任何候选，未点击“清理所选”；B 站黑名单总数保持 **724**。
- 扫描完成后在账号页“整理黑名单”也能刷新看到同一结果。

## 6. 已授权的单账号可恢复写入实测

用户授权“使用黑名单的一个用户做测试”。实际选取当前黑名单第 1 页中的 1 个普通、未注销账号（仓库不记录该账号 UID/昵称）：

1. 读取关系确认初始 `attribute` 含黑名单标志 `128`。
2. 直接使用 B 站官方接口（随机等待 2292ms 后 `POST /x/relation/modify`，`act=6`）解除该账号拉黑；返回 `code=0`，关系查询 `attribute=0`。
3. 在已安装脚本的首页中注入一张仅用于测试的隐藏样片卡片（UID 指向该账号），`MutationObserver` 自动在 UP 主后注入“拉黑”按钮。
4. 点击按钮，弹窗显示 UP 名、UID、主页与确认说明；默认焦点在“取消”。
5. 点击“确认拉黑”，经已安装脚本的安全存储桥与全局限速队列发送真实请求；弹窗关闭，Toast 显示“已拉黑「…」”，按钮变为“已拉黑”；从点击确认到完成约 4454ms。
6. 关系查询确认 `attribute=128`，黑名单总数仍为 **724**。移除测试卡片，无其他账号被操作。

该实测证明真实接口、确认流程、隐藏桥、随机延时和页面状态更新可用；仅涉及 1 个账号，最终状态已恢复。

## 7. 浏览器模拟测试（在注入构建产物 / Mock 接口下）

为避免在真实账号上批量写入或用 Mock 数据污染已安装脚本配置，以下流程用 Mock `fetch` / Mock `GM_xmlhttpRequest` 在真实 B 站页面中验证 UI 和核心流程：

- **AI 分析**：配置 Mock host/model/effort，加密保存假 Key，在首页选取 25 个已加载卡片；点击“开始 AI 分析”出现确认窗（显示目标 host、协议、模型、思考强度、样片数与预览，默认焦点“取消”）；确认后仅向配置地址发出 1 次请求，未泄漏 Key 到请求体；返回 2 个候选，特征/关键词/证据/来源渲染正常，关键词自动写入列表并完成本地匹配。
- **批量拉黑**：点“全选”、再点“拉黑所选（2）”，只出现 **1 个**确认窗；取消时请求数为 0；再次确认后两个 POST 按顺序执行、间隔约 528ms（落在 500–4000ms 内），进度弹窗显示“批量拉黑完成”，候选转为已拉黑记录。
- **清理已注销**：用 Mock 黑名单（5 人、1 页、4 个名称匹配候选，其中 1 个资料卡确认、3 个待复核）验证扫描 UI：确认数 1，待复核 3 未进入可清理列表；全选、确认窗取消时无写入；再次确认仅发送 1 次 `act=6`，完成后该候选从“已确认注销”列表移除，待复核仍保留。

## 8. 未执行 / 已知限制

- **真实外部 LLM 请求未执行**：没有用户提供的真实 LLM host、模型与 API Key。三种协议的请求/响应、错误脱敏与浏览器 UI 由单元测试和上述 Mock 覆盖；GM_xmlhttpRequest 适配器有单元测试，但未向外部服务发送真实推理请求。
- **真实批量清理未执行**：16 个已确认注销候选留给用户在界面中自行审核并确认；未对真实黑名单执行取消拉黑。
- **自动解锁安全边界**：按用户选择实现；可防直接读取存储/备份，不能防已控制浏览器或 `www.bilibili.com` 同源执行环境的攻击者。
- 真实模型可能因自身能力或对 `reasoning_effort` / `output_config.effort` 的支持不同而返回错误；脚本会原样提示脱敏后的错误，不静默改变参数。
- 页面卡片选择器依赖 B 站当前 DOM；若 B 站改版需要更新选择器并重新验证。

---

# 第一轮迭代验证（2026-12-17 下午）

版本：`1.1.0`（构建与 ScriptCat 安装版本一致）。

## 1. 自动化与仓库验证

- `npm test`：**89 项通过，0 项失败**。新增/更新覆盖：
  - 多来源来源条目 CRUD、当前来源切换、独立密文 Key、编辑时留空保留原 Key；
  - 旧版单来源 `bb:v1:settings` + `bb:v1:vault` 自动迁移为 v2 条目（密文原样保留）；
  - 三协议关闭思考的显式参数与 low/medium/high 映射；
  - 测试请求固定关闭思考与最小 token 限额（Chat/Claude 1，Responses 16），测试不保存草稿、不自动重试；
  - 全局 `effort` 修改不改变来源条目；服务端错误与测试错误中的 Key 脱敏；
  - 主题偏好校验、跟随系统解析、悬浮按钮吸附边/高度持久化及非法值回退；
  - 多密文记录共用同一不可导出设备密钥，回调使用不修改密文。
- `npm run build`：成功生成 `dist/bilibili-blacklist.user.js`（`@version 1.1.0`）。
- `npm run verify`：通过（版本/元数据/Skill 同步/根目录清洁/无硬编码 Key）。

## 2. ScriptCat 真实页面与数据保留

通过 `sctl install` 更新 ScriptCat 中的现有脚本（同一 UUID，单实例、已启用），刷新真实首页页面验证：

1. 检测到旧版单来源配置并自动迁移为 v2 的一个来源条目；真实来源的加密 Key 密文被保留，未读取或记录明文。后续验证结束后恢复该来源为“当前使用”，全局思考强度恢复为“关闭思考”。
2. 验证前备份原有关键词列表（20 项）且当前无旧分析结果；完成 Mock 分析/清除测试后，通过界面重新保存该备份恢复原 20 项关键词；临时来源全部删除，临时分析结果已清除。
3. 重新加载页面后确认：仅保留 1 个真实来源条目且为当前使用、思考强度为 `off`（显示“关闭思考”）、无分析结果、关键词列表为原 20 项。

## 3. 主题与跟随系统

在真实首页（系统 `prefers-color-scheme: dark` 为 true）：

- 默认主题 `system`：host 与 `document.documentElement` 的 `data-bb-theme` 均为 `dark`，面板背景计算值为 `rgb(23, 26, 33)`；主题提示显示“跟随系统（当前系统为深色）”。
- 切换 `light`：两者均为 `light`，面板背景为 `rgb(255, 255, 255)`；切换 `dark`：两者均为 `dark`，背景 `rgb(23, 26, 33)`。
- 测试完成后恢复为 `system`，状态重新为 `dark`（与系统一致）。
- 保存浅色/深色截图检查了外观：设置卡、来源条目、输入框、文字与按钮在两种主题下均清晰可读。

## 4. 多来源、测试模型与全局思考强度（真实 GM_xmlhttpRequest + 本地 Mock 服务）

使用仅监听 `127.0.0.1:8787` 的临时 Mock LLM 服务，通过 ScriptCat 的 `GM_xmlhttpRequest` 发起真实请求，未连接任何外部推理服务：

1. **新增来源未保存时测试**：填写“OpenAI 模拟”（`openai-chat`，`http://127.0.0.1:8787/v1`，`mock-chat`，临时 Key），点击“测试模型”。
   - UI 返回“测试成功：127.0.0.1:8787 · mock-chat · 555 ms（协议：OpenAI Chat，思考：关闭，最少输出 token）”。
   - Mock 服务记录：路径 `/v1/chat/completions`、`isTest=true`、`maxTokens=1`、`reasoningEffort="none"`。
   - 测试后表单仍可保存，且此前草稿未写回存储；保存后来源列表出现该条目并成为当前使用。
2. **Anthropic 来源**：新增“Claude 模拟”（`anthropic-messages`，`http://127.0.0.1:8787`，`mock-claude`，临时 Key）并点击测试。
   - UI 返回“测试成功：127.0.0.1:8787 · mock-claude · 39 ms（协议：Claude Messages，思考：关闭，最少输出 token）”。
   - Mock 服务记录：路径 `/v1/messages`、`isTest=true`、`maxTokens=1`、`thinkingType="disabled"`、无 `output_config`。
   - 保存后来源列表共 3 条（真实来源 + 2 个临时 Mock 来源），当前使用切换为 Claude 模拟。
3. **思考强度独立**：将全局“思考强度”从 `off`（关闭思考）改为 `high`，界面提示“思考强度已更新：高”；来源列表仍为 3 条，当前来源仍为 Claude 模拟，各来源内容未变。
4. **AI 分析**：用 Claude 模拟来源分析首页 27 个样片：
   - 确认窗显示目标 host、LLM 来源名、Anthropic Messages、`mock-claude`、思考强度“高”。
   - Mock 服务记录：路径 `/v1/messages`、`isTest=false`、`maxTokens=8192`、`outputEffort="high"`。
   - 结果头部显示“来源：Claude 模拟”；模型 3 个关键词与来源证据正常显示；3 个候选（2 个 AI 推荐 + 1 个由已保存关键词本地命中的候选）渲染正常。
5. **清理测试数据**：删除 2 个临时 Mock 来源（各经过确认窗），恢复真实来源为当前使用；全局思考强度恢复为 `off`。

说明：OpenAI Responses 协议的测试请求体/最小 token 限制由自动化测试覆盖；真实浏览器内通过 `GM_xmlhttpRequest` 验证了 OpenAI Chat 与 Anthropic Messages 两条路径。

## 5. 候选主页链接与清除分析结果

- 候选列表中 3 个候选的链接属性均为：`href="https://space.bilibili.com/<UID>"`、`target="_blank"`、`rel="noopener noreferrer"`，文本包含 ↗ 提示；候选名称使用链接元素并与复选框分离。
- 点击“清除分析结果”先出现确认窗：“清除当前分析结果？”；取消后结果仍保留；确认后结果区回到“尚未运行 AI 分析”，关键词列表保持不变（当时 23 项）。随后按备份恢复原 20 项关键词。
- “清除分析结果”按钮只在有分析结果时存在；清空后按钮消失。

## 6. 悬浮按钮拖动、透明与吸边

在真实首页通过 DOM `PointerEvent` 序列测试 `createFabController`（并非真实鼠标手势，但触发同一事件监听、坐标计算、吸附与存储逻辑）：

- 初始/空闲状态含 `bb-fab--idle`；`pointerenter` 后 `bb-fab--idle` 被移除（交互时透明规则解除）。
- 在按钮上 `pointerdown` → `pointermove`（横跨屏幕）→ `pointerup` 后：
  - 按钮吸附到最近的右边缘：`style="inset: 384px 0px auto auto;"`，`class` 为 `bb-fab bb-fab--docked-right bb-fab--idle`；
  - 释放后紧随的 `click()` 被抑制，面板保持隐藏（未误触打开）。
- 刷新页面后：仍为右侧吸附、`top=384px`、`bb-fab--idle`，即位置已被记住。
- 再次拖动到右侧靠下 `top=848px`，刷新页面后仍保持 `right:0; top:848px`；窗口尺寸变化时 `resize` 监听会重新夹取至可视区域。
- 使用临时禁用过渡的计算样式检查确认：非 idle 时 `opacity` 为 `1`，idle 时为 `0.22`（主题模块 `ui-prefs` 的单元测试与 `styles.js` 规则一致）。

## 7. 遗留与未做

- 没有调用用户真实来源对应的外部 LLM；验证结束已恢复真实来源为当前使用且未修改其配置/密文。由于真实模型对显式 `reasoning_effort: "none"`、`thinking: disabled` 的支持未知，用户可先用“测试模型”确认所选模型/代理是否接受关闭思考参数。
- 没有使用真实鼠标操作候选主页链接（后台标签页中脚本 `.click()` 不属于用户手势，浏览器不打开新标签页是预期行为）；已严格验证 `target="_blank"`、`rel` 与安全 URL 属性。用户实际点击时由浏览器打开新标签页。
- 没有执行批量拉黑或注销账号清理；清理扫描状态保持不变，未新增任何 B 站写操作。
