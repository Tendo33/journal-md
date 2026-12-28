# Architecture

本文档描述 `journal-md` 当前的模块分层与自动化架构约束。

## 运行时分层

```text
vendor/pdf-parse-core/ (与 arxiv-md 字节同步，零扩展依赖)
src/core/              (纯领域层，零外部层依赖)
  ↓
src/config/            (同步设置与国际化，依赖 core/export-options)
src/utils/             (共享基础设施 + to-md-mcp/shared 同步模块)
src/pdf/               (PDF 后端注册、页面抓取与本地文字层提取)
  ↓
src/background/   src/content/   src/ui/   src/offscreen/ (仅依赖 utils/offscreen-download)
```

### 核心模块边界

- **`vendor/pdf-parse-core/src/`**：独立 PDF 解析内核（PaddleOCR / MinerU provider、错误分类、输出整理与 ZIP），与 `arxiv-md/packages/pdf-parse-core/src/` 保持字节一致（由 `to-md-mcp` `check:parity` 校验），禁止依赖 `src/`。
- **`src/core/`**：纯领域模型与解析/渲染流水线（零外部层依赖）：
  - `article-ir.js`：统一文章中间表示（IR）与结构判定（`hasBody`、`hasContent`、`sectionHasContent`）
  - `export-options.js`：导出选项默认值与归一化（`DEFAULT_EXPORT_SETTINGS`、`normalizeExportSettings`）
  - `parsers/jats.js` + `parsers/jats-front-back.js`：JATS XML 正文与题录/文末/参考文献解析
  - `parsers/html-blocks.js`、`parsers/elsevier.js`：出版商 DOM 与 Elsevier XML 解析
  - `adapters/`：PubMed、PMC、Europe PMC 及各出版商站点适配器
  - `oa/`：开放获取判定（`open-access.js`）、Unpaywall、bioRxiv/medRxiv、免费版本编排
  - `render/`：Markdown、Front Matter、表格与 BibTeX 渲染
  - `export/pipeline.js`：端到端导出决策流水线
- **`src/config/`**：`i18n.js` 国际化文案与 `settings.js` 扩展同步设置归一化。
- **`src/utils/`**：跨入口共享基础设施（消息常量、结果文案 `result-text.js`、`job-result.js` 及 `to-md-mcp/shared/` 同步模块），禁止反向依赖 `core/`、`pdf/` 与任何运行壳层。
- **`src/pdf/`**：PDF 后端注册表、站点页 PDF 下载与本地文字层提取（`text-extract.js`、`text-layout.js`），禁止反向依赖任何运行壳层。
- **`src/content/`**：支持站点注入脚本（`index.js`、图片抓取 `article-images.js` 与按需注入的 `pdf-fast.js`）；页面按钮和结果卡片来自共用的 `utils/page-ui.js`。
- **`src/ui/`**：
  - `popup/popup.js` + `popup/popup-view.js` + `popup/pdf-row.js`（骨架是共用的 `utils/popup-app.js`）
  - `options/options.js`（骨架是共用的 `utils/settings-app.js`）
  - `welcome/welcome.js`
- **`src/background/`**：Service Worker 消息路由、资产抓取、导出任务调度与离屏下载。
- **`src/offscreen/`**：Chromium 离屏 `<a download>` 触发页，仅依赖 `utils/offscreen-download.js`。

## 自动化架构守卫

由 `.eslintrc.json`（`no-restricted-imports` + `no-unused-vars: error`）与基于 `@babel/core` AST 解析的 `tests/architecture-boundaries.test.js` 持续强制检查：

- 零循环依赖、零未解析相对/别名导入（覆盖 `@`、`@core`、`@utils`、`@config`、`@pdf-core` 及动态 `import()`）、零孤立源码模块
- 零跨层破例（`core` 零外部层依赖，`utils` 零业务/壳层依赖，四个运行壳层彼此完全隔离）
