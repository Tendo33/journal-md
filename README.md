<div align="center">

<img src="docs/assets/hero.webp" alt="Journal to Markdown" width="100%" />

<br />

<h3>读期刊论文时，一键把全文存成干净的 Markdown，或者带着问题直接去问 AI。公式、表格、图注和参考文献都在。</h3>

<p>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/github/v/release/Tendo33/journal-md?style=flat&label=Release&labelColor=0D1117&color=14B8A6&logo=github&logoColor=E5E7EB" alt="GitHub Release" /></a>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/badge/Browsers-Chrome%20121%2B%20%C2%B7%20Firefox%20140%2B-1F2937?style=flat&labelColor=0D1117" alt="Chrome 121+ & Firefox 140+" /></a>
  <a href="PRIVACY.md"><img src="https://img.shields.io/badge/Privacy-Zero%20Server-1F2937?style=flat&labelColor=0D1117" alt="Privacy Zero Server" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-1F2937?style=flat&labelColor=0D1117" alt="MIT License" /></a>
</p>

<p>
  <a href="#快速开始">快速开始</a> &nbsp;·&nbsp;
  <a href="#核心亮点">核心亮点</a> &nbsp;·&nbsp;
  <a href="#界面预览">界面预览</a> &nbsp;·&nbsp;
  <a href="#导出架构">导出架构</a> &nbsp;·&nbsp;
  <a href="#参考文档">参考文档</a>
</p>

<sub><strong>简体中文</strong> &nbsp;/&nbsp; <a href="README_en.md">English</a></sub>

<br />
<br />

<img src="docs/assets/showcase.webp" alt="Journal to Markdown Showcase" width="100%" />

<sub>PLOS One 文章页上的扩展弹窗与右下角 M↓ 悬浮按钮（界面内置中英文并随系统自动适配浅色与深色模式）</sub>

</div>

---

## 核心亮点

- **带着问题去问 AI** — 点一个现成的问题（「结论可靠吗」「怎么做的」「整理数据」），或自己写一个，内容和问题就一起复制好，并打开你选的 AI 网站，粘贴就能问。自动带上用得上的章节，没带的会写明，也能几个标签页一起比较。不需要 API Key，扩展不会替你发送。
- **14 大期刊平台结构化优先** — 覆盖 PMC、Europe PMC、PubMed、Springer / BMC、Nature、Frontiers、MDPI、PLOS、eLife、Wiley、Cell Press、Oxford Academic、Taylor & Francis 与 ScienceDirect。优先获取 Europe PMC JATS / Frontiers XML / Elsevier 接口全文，失败时平滑回退到当前页面 DOM；本页正文和表格都完整时，最多等 3 秒。
- **先看再存，只留需要的部分** — 弹窗里点「先看内容，挑章节」，在新标签页看完整内容（公式、表格、图片都渲染好），取消勾选不要的章节，或一键去掉参考文献和附录，再复制或保存；字数实时更新。
- **完整学术元信息与自定义输出** — 输出带 YAML front matter（支持 **标准** 题录与 **Obsidian** 预设，自动写入 `source: "journal"`、`saved_at`、`tags`、`aliases` 与自定义标签）的 Markdown，支持自定义文件名模板与实时预览；保留 TeX 公式（`$...$` / `$$...$$`）、GFM / 合并单元格 HTML 表格、带 DOI 的 `[^n]` 脚注、数据可用性/基金/利益冲突/致谢与补充材料链接。
- **合法免费版本自动发现** — 当页面只有摘要时，按 DOI 查询 **Unpaywall** 与 **bioRxiv / medRxiv** 查找合法开放版本：PMC 作者稿与预印本直接导出全文并注明来源，其余免费 PDF 或 arXiv 链接在弹窗列出；也可选择导出 `abstract_only`。绝不使用 Sci-Hub、LibGen 等影子图书馆。
- **本地 pdf.js 快速解析 + 可选云端 OCR** — 文章页含 PDF 时可在弹窗触发「只存 PDF 里的文字」，网页按钮取不到全文时也会给出「只存 PDF 里的文字」：浏览器内用 `pdf.js` 读取文字层转 Markdown（分栏、标题、断词、图注、参考文献），数秒完成、**不发给任何外部服务且无需 Key**。无可用全文或扫描版 PDF 可选配自有 Key 调用 PaddleOCR（默认，浏览器下载后上传 ≤50 MB，订阅文章亦可解析）或 MinerU（仅发链接）。
- **Agent / MCP 本地桥接（可选，零新增权限）** — 默认关闭；开启后通过本机回环 `ws://127.0.0.1:17391` + Pairing Token 通信。使用统一零依赖包 [`to-md-mcp`](https://github.com/Tendo33/to-md-mcp)（`npx -y to-md-mcp`，一条配置同时接管期刊 / arXiv / 知乎三插件），让 Claude Code、Cursor、Claude Desktop 借助浏览器机构订阅权限读取/保存期刊全文。
- **直接存进笔记库** — 在设置里选一次笔记文件夹，之后点「保存到 …」就把 `.md` 和图片写进去，图片放在 `images/`。浏览器收回权限时，弹窗里点一下即可恢复。Firefox 等不支持直接写文件夹的浏览器可以填 Obsidian 库名，用「存入 Obsidian」新建笔记，图片改用 ZIP 下载。
- **图片存到本地** — 图片和正文一起保存，直接下载时打成 ZIP（正文用论文标题命名）；Springer / BMC / Nature、Oxford Academic 与 PLOS 的跨站图片由后台抓取。下载后弹窗提供「在文件夹中显示」。
- **四个入口与跨浏览器** — 弹窗只有一个主按钮，点完就在原位变成进度和结果；配合点一下就保存的右下角 **M↓ 悬浮按钮**、右键菜单与 `Alt+Shift+J` 快捷键；支持 Chrome 121+ 与 Firefox 140+，内置中英文界面，浅色与深色模式均通过 WCAG AA 对比度校验。

### 支持的网站

| 网站 | 优先使用的结构化全文 | 兜底 |
| --- | --- | --- |
| PubMed Central（`pmc.ncbi.nlm.nih.gov`） | Europe PMC JATS（按 PMCID） | 当前页面 |
| Europe PMC（`europepmc.org`） | Europe PMC JATS（按 PMCID） | 当前页面 |
| PubMed（`pubmed.ncbi.nlm.nih.gov`） | 有 PMCID 且开放获取时取全文 | 题录 + 摘要 + MeSH，标记「仅摘要」 |
| Springer Link / BMC / SpringerOpen | Europe PMC JATS（按 DOI 查找，开放获取时） | 当前页面 |
| Nature / Scientific Reports | Europe PMC JATS（按 DOI） | 当前页面 |
| Frontiers | Frontiers 自己的 XML | Europe PMC JATS → 当前页面 |
| MDPI | Europe PMC JATS（按 DOI） | 当前页面 |
| PLOS | PLOS 自己的 XML | Europe PMC JATS → 当前页面 |
| eLife | Europe PMC JATS（按 DOI） | 当前页面 |
| Wiley Online Library（含 `*.onlinelibrary.wiley.com` 学会期刊） | Europe PMC JATS（按 DOI，开放获取时） | 当前页面（有订阅权限时就是全文） |
| Cell Press（`cell.com`） | Europe PMC JATS（按 DOI，开放获取时） | 当前页面 |
| Oxford Academic（`academic.oup.com`） | Europe PMC JATS（按 DOI，开放获取时） | 当前页面 |
| Taylor & Francis Online | Europe PMC JATS（按 DOI，开放获取时） | 当前页面（表格内容在弹窗里，只导出表题） |
| ScienceDirect | Elsevier 全文接口（填了 Elsevier API Key、在订阅的机构网络里） | 题录 + 摘要（页面有人机验证，不从页面取正文），再找免费版本 |

只转换你本来就能看到的页面：不绕过付费墙，不批量抓取。订阅文章在你有权限时也能从当前页面导出。遇到 arXiv 预印本时推荐配合同系列 [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) 导出。

---

## 快速开始

### 安装

- **Chrome**：从 [Chrome 应用商店](https://chromewebstore.google.com/detail/journal-to-markdown/dkkgncllehhjdfhmelmlpgnpopmgaggo) 安装。需要 Chrome 121 或更高版本。
- **Edge 或手动安装**：在 [GitHub Releases](https://github.com/Tendo33/journal-md/releases) 下载 `journal-md-v<版本>-chrome.zip`，解压后打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启开发者模式并选择「加载已解压的扩展程序」。
- **Firefox（140 及以上）**：同一页面下载 `journal-md-v<版本>-firefox.zip`（正式签名版本上架 AMO 后将更新此处）。

### 使用方式

1. 打开支持网站上的一篇文章，例如 <https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/>。
2. 点击页面右下角的 **M↓** 按钮直接保存，或点击工具栏图标后选择「导出 Markdown」。
3. 想把图片一并保存，打开「图片存到本地」；想直接粘贴进 Obsidian、Zotero 或 AI 对话，选择「复制 Markdown」。

| 入口 | 说明 |
| --- | --- |
| **页面按钮** | 文章页右下角 **M↓**：点一下保存，右键复制，可拖动；悬停时出现复制、问 AI 和隐藏，指到「问 AI」就列出现成的问题，点一个就复制好并打开你选的 AI 网站，也可在设置里关闭 |
| **工具栏弹窗** | 显示平台、标题、DOI / PMCID / PMID 与全文来源；支持保存到笔记文件夹、导出、复制、只存 PDF 里的文字；填好 Key 后显示云端「用 … 转换 PDF」 |
| **打开着的 PDF** | 在浏览器里打开任何网站上的 PDF，点工具栏图标就能存、复制或问 AI，用的是 PDF 里的文字；从文章页过去的，题录和没问出去的问题会跟着过去 |
| **快捷键** | 导出 `Alt+Shift+J`（macOS 为 `Option+Shift+J`）；复制默认不设，可在 `chrome://extensions/shortcuts` 指定 |
| **右键菜单** | 「导出本页为 Markdown」「复制本页为 Markdown」 |

> [!TIP]
> 碰到只有 PDF 或受限于页面排版时，先试弹窗里的 **只存 PDF 里的文字**（本地 `pdf.js`，秒出且无需 Key）；只有扫描件或需要高精度还原复杂公式/表格时再配置 PaddleOCR 或 MinerU。

---

## 界面预览

<div align="center">

<img src="docs/screenshots/ask.png" alt="预览页：选好问题后自动勾选要带的部分" width="820" />

<sub><strong>先看内容，再问 AI</strong> — 选一个问题，用得上的章节自动勾好，顶栏写明带了多少</sub>

<br />
<br />

<img src="docs/screenshots/page-entry.png" alt="文章页右下角的 M↓ 按钮" width="820" />

<sub><strong>M↓ 页面按钮</strong> — 在文章页右下角直接导出或复制 Markdown</sub>

<br />
<br />

<img src="docs/screenshots/markdown-output.png" alt="导出的 Markdown 文件" width="820" />

<sub><strong>导出产物</strong> — 保留 YAML front matter、TeX 公式、表格、图注与带 DOI 的参考文献脚注</sub>

<br />
<br />

<img src="docs/screenshots/popup.png" alt="工具栏弹窗" width="360" />

<sub><strong>工具栏弹窗</strong> — 上半部分保存和复制，下半部分问 AI</sub>

<br />
<br />

<img src="docs/screenshots/settings.png" alt="设置页" width="760" />

<sub><strong>设置页</strong> — 选好笔记文件夹，之后一次点击就把正文和图片存进去</sub>

</div>

---

## 导出架构

无论从哪个入口触发，核心管线都遵循「先找结构化全文 → 回退当前页面 DOM → 按 DOI 发现合法免费版本 / PDF 解析」的顺序：

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#111827', 'primaryTextColor': '#F3F4F6', 'primaryBorderColor': '#374151', 'lineColor': '#6B7280', 'secondaryColor': '#1F2937', 'tertiaryColor': '#0D1117', 'fontFamily': 'ui-sans-serif, system-ui, sans-serif'}}}%%
flowchart LR
    A["期刊文章页 (M↓ 按钮 / 弹窗 / 右键 / 快捷键)"] --> B{"优先全文策略"}
    B -->|Europe PMC| C["按 PMCID / DOI 拉取 JATS XML"]
    B -->|Frontiers / Elsevier| D["Frontiers XML 或 Elsevier API"]
    B -->|页面回退| E["解析当前页面 DOM"]
    C --> F{"拿到全文?"}
    D --> F
    F -->|是| G["本地转 Markdown (Front Matter / 公式 / 表格 / 脚注)"]
    F -->|否，用页面| E
    E --> G
    F -->|仅摘要| H["按 DOI 查 Unpaywall / bioRxiv / medRxiv"]
    H -->|PMC 作者稿或预印本| G
    H -->|免费 PDF 链接| I["本地 pdf.js 快速解析或按需 OCR"]
    G --> J{"输出形态"}
    J -->|.md| K["单个 Markdown 文件"]
    J -->|ZIP| L["论文标题.md + images/"]
    J -->|复制| M["写入系统剪贴板"]

    classDef surface fill:#111827,stroke:#374151,color:#F3F4F6,stroke-width:1.2px
    classDef accent fill:#14B8A6,stroke:#14B8A6,color:#0D1117,stroke-width:1.2px
    class A,B,C,D,E,F,H,I,J,K,L,M surface
    class G accent
```

> [!IMPORTANT]
> **零服务器与按需请求**：加载页面或打开弹窗时不发任何外部请求。仅在触发导出时向 Europe PMC 查询开放获取全文（只发 PMCID 或 DOI，不带 Cookie 与页面地址）；仅摘要时按 DOI 查询 Unpaywall 与 bioRxiv / medRxiv；云端 PDF 解析仅在你填写 Key 并点击解析后发往所选单一服务。详见下方「隐私与权限」与 [PRIVACY.md](./PRIVACY.md)。

---

### 从仓库内 `mcp/` 迁移

仓库自带的 `mcp/bin.js` 已删除，能力全部由 [`to-md-mcp`](https://github.com/Tendo33/to-md-mcp) 提供，不需要再克隆仓库：

1. 把 AI 客户端配置里的 `"command": "node", "args": ["…/journal-md/mcp/bin.js"]` 换成 `"command": "npx", "args": ["-y", "to-md-mcp"]`。
2. 原来的 `JOURNAL_MD_PORT` / `JOURNAL_MD_TOKEN` 环境变量继续有效，扩展里的密钥不用改。
3. 工具名去掉了前缀：`journal_save_article` → `save_url`，`journal_read_article` → `read_url`，`journal_save_active_tab` → `save_active_tab`，`journal_batch_save` → `batch_save`，列表参数 `articles` 改叫 `urls`，`journal_convert_jats` → `convert_offline`（`xml` 改叫 `content`，并加 `format: "jats_xml"`），`journal_bridge_status` → `bridge_status`。

## 参考文档

### 隐私与权限

- 所有权限都在安装时一次授予，使用中不会再弹出权限请求。逐项权限用途见 [docs/permissions.md](./docs/permissions.md)，商店上架文案见 [docs/store-listing.md](./docs/store-listing.md)。
- 打开弹窗、加载页面时不发任何请求。导出时才会向 Europe PMC 请求开放获取全文（只发 PMCID 或 DOI，不带 Cookie 和页面地址）；页面上只有摘要时，再按 DOI 查 Unpaywall 和 bioRxiv / medRxiv。
- PDF 解析只在你填了 Key 并点击解析时发生，点击后直接发送给所选单一服务（PaddleOCR 或 MinerU），不再二次确认。用 PaddleOCR 时插件先在浏览器里（使用你的网络与登录状态）下载 PDF 再上传，订阅文章亦可解析，下载失败时退回只发链接；MinerU 始终只发链接。请只解析你有权分享给第三方的 PDF。
- 完整声明见 [PRIVACY.md](./PRIVACY.md)。

### 本地开发与构建

需要 Node 22（见 `.nvmrc`）。

```bash
npm ci
npm run lint && npm test          # 单元测试只用 tests/fixtures，不访问网络
npm run build                     # Chrome / Edge → dist/
npm run build:firefox             # Firefox → dist-firefox/
npm run verify:dist:chrome        # 权限白名单、locales、无 source map / Key
npm run verify:dist:firefox       # 另加 gecko id
npm run check:keys
npm run package                   # build/*-chrome.zip、*-firefox.zip、SHA256SUMS.txt
```

- 端到端冒烟见 `scripts/e2e-smoke.js`（Playwright 装在仓库外，经 `E2E_PLAYWRIGHT_DIR` 传入）。
- PDF 解析内核来自 `arxiv-md`，见 [vendor/pdf-parse-core/README.md](./vendor/pdf-parse-core/README.md)。
- 发版流程：推送 `v*` 标签后由 GitHub Actions 自动构建、校验并创建 Release（见 [.github/workflows/release.yml](./.github/workflows/release.yml)）。

<details>
<summary><strong>设置项明细（Settings Reference）</strong></summary>

| 设置项 | 说明 | 默认 |
| --- | --- | --- |
| 文件名模板 | 可用 `{title}` `{year}` `{journal}` `{firstAuthor}` `{doi}` `{pmid}` `{pmcid}` | `{title} ({year})` |
| 笔记文件夹 | 选一次后直接写入 `.md` 和图片 | 未选择 |
| 图片存到本地 | 存文件夹时一起保存图片，下载时打成 ZIP；复制保留在线链接 | 存文件夹时开启，下载时关闭 |
| 在文章页显示 Markdown 按钮 | 右下角 M↓ 按钮 | 开启 |
| 优先使用结构化全文 | 先取 Europe PMC JATS（Frontiers、PLOS 用自己的 XML），失败或超时用当前页面 | 开启 |
| 只有摘要时查找免费版本 | 按 DOI 查 Unpaywall 和 bioRxiv / medRxiv（只发 DOI） | 开启 |
| Elsevier API Key | 填了之后，Elsevier 的文章（ScienceDirect、Cell、Lancet 等，DOI 以 `10.1016/` 开头，包括在 PubMed 上打开的）页面只有摘要时从 Elsevier 全文接口取结构化全文；Elsevier 按你的网络判断订阅。在 [Elsevier 开发者网站](https://dev.elsevier.com/apikey/manage) 免费申请，只存本浏览器、只发给 `api.elsevier.com` | 未填 |
| 界面语言 | 跟随浏览器 / 中文 / English | 跟随浏览器 |
| PDF 解析 | 选择 PaddleOCR（默认）或 MinerU，填写并测试 Key；Key 只存在本浏览器（`chrome.storage.local`） | PaddleOCR，未填 Key |
| 站点 | 逐个关闭不想导出的站点 | 全部开启 |

改动自动保存。「恢复默认」只重置选项，不动各种 Key、笔记文件夹、Obsidian 库和导出记录。导出失败时可在弹窗里「复制诊断信息」，内容只有扩展版本、页面类型、错误码、路径和耗时。

</details>

<details>
<summary><strong>已知限制（Known Limitations）</strong></summary>

- Springer Link / Nature 页面上的表格只有表题和「完整表格」链接（表格内容在单独页面）；能从 Europe PMC 取到 JATS 时表格是完整的。
- MDPI 的 XML 下载有人机验证，所以不用，走 Europe PMC 或页面。
- eLife 页面会把较长的图注折叠成「see more」，只从页面导出时图注可能不完整（走 Europe PMC 时完整）。
- 用 MinerU 解析时只把 PDF 链接交给它自己下载，需要登录或订阅才能下载的 PDF 通常会失败；PaddleOCR 由浏览器先下载再上传，没有这个问题（单个文件上限 50 MB）。
- 本地 `pdf.js` 仅读取 PDF 文字层，公式、表格与图片可能不完整；扫描版 PDF 没有文字层，请使用云端 PDF 解析。

</details>

---

## 「to Markdown」系列

三款扩展共享同一套界面语言与导出习惯，分别覆盖 arXiv 预印本、知乎与期刊论文全文：

| 扩展 | 适用场景 | 获取方式 |
| --- | --- | --- |
| [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) | arXiv 论文（摘要页、PDF、HTML） | [Chrome 应用商店](https://chromewebstore.google.com/detail/arxiv-to-markdown/pphdggfbjddgdljndgdablkhbdpbfnbd) |
| [Zhihu to Markdown](https://github.com/Tendo33/zhihu-md) | 知乎专栏文章、回答、问题、信息流、热榜 | [Chrome 应用商店](https://chromewebstore.google.com/detail/zhihu-md/heeilejdelmogpbnbbhdokgfabmhkenh) |
| **Journal to Markdown** | PMC、PubMed、Springer、Nature、Frontiers、MDPI、PLOS、eLife 等 14 平台 | [Chrome 应用商店](https://chromewebstore.google.com/detail/journal-to-markdown/dkkgncllehhjdfhmelmlpgnpopmgaggo) |

---

<div align="center">
  <sub><a href="./CHANGELOG.md">更新日志</a> &nbsp;·&nbsp; <a href="./PRIVACY.md">隐私声明</a> &nbsp;·&nbsp; <a href="./LICENSE">MIT License</a> &nbsp;·&nbsp; Built by <a href="https://github.com/Tendo33">Simon Sun (Tendo33)</a></sub>
</div>
