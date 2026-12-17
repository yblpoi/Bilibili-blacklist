# Bilibili Blacklist

一个运行在 **ScriptCat** 中的 Bilibili 黑名单工具脚本：在首页和搜索页逐个确认拉黑 UP 主，用可复现的 AI Skill 分析某类视频并生成关键词与候选 UP 列表，以及在一次确认后安全清理已经注销的黑名单账号。

> 当前处于实现阶段。完整安装、配置与安全说明会在功能完成并验证后补齐。

## 文档

- [需求确认与实施计划](docs/PLAN.md)
- [架构与安全设计](docs/ARCHITECTURE.md)

## 开发命令

```sh
npm install
npm test
npm run build
npm run verify
```

构建产物位于 `dist/bilibili-blacklist.user.js`。

