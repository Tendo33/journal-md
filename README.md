<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-light.svg">
  <img alt="Journal to Markdown" src="docs/assets/hero-light.svg" width="100%">
</picture>

<br/>

<p><strong>把正在阅读的期刊论文全文一键保存为干净的 Markdown，保留 TeX 公式、表格、图注与参考文献脚注。</strong></p>

<p>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/github/v/release/Tendo33/journal-md?style=flat-square&label=Release&labelColor=18181B&color=0F766E&logo=github&logoColor=E4E4E7" alt="GitHub Release" /></a>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/badge/Chrome-121%2B-27272A?style=flat-square&labelColor=18181B&logo=googlechrome&logoColor=E4E4E7" alt="Chrome 121+" /></a>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/badge/Firefox-140%2B-27272A?style=flat-square&labelColor=18181B&logo=firefoxbrowser&logoColor=E4E4E7" alt="Firefox 140+" /></a>
  <a href="src/manifest.json"><img src="https://img.shields.io/badge/Manifest-V3-27272A?style=flat-square&labelColor=18181B" alt="Manifest V3" /></a>
  <a href="PRIVACY.md"><img src="https://img.shields.io/badge/Privacy-Zero%20Server-27272A?style=flat-square&labelColor=18181B" alt="Privacy Zero Server" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-27272A?style=flat-square&labelColor=18181B" alt="MIT License" /></a>
</p>

<p>
  <a href="#快速开始">快速开始</a> &nbsp;&middot;&nbsp;
  <a href="#核心能力">核心能力</a> &nbsp;&middot;&nbsp;
  <a href="#界面预览">界面预览</a> &nbsp;&middot;&nbsp;
  <a href="#导出架构">导出架构</a> &nbsp;&middot;&nbsp;
  <a href="#参考文档">参考文档</a>
</p>

<sub><strong>简体中文</strong> &nbsp;·&nbsp; <a href="README_en.md">English</a></sub>

</div>

> [!NOTE]
> **「to Markdown」系列**：[arXiv to Markdown](https://github.com/Tendo33/arxiv-md) · [Zhihu to Markdown](https://github.com/Tendo33/zhihu-md) · **Journal to Markdown** — 三款扩展共享同一套界面与导出习惯，分别覆盖 arXiv 预印本、知乎与期刊论文全文。

---

## 界面预览

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/hero-light.png">
  <img src="docs/screenshots/hero-light.png" width="860" alt="PMC 文章页上的扩展弹窗和右下角 M↓ 按钮">
</picture>

<sub>PMC 文章页上的扩展弹窗与右下角 M↓ 悬浮按钮</sub>

</div>

<br/>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/screenshots/page-entry.png" alt="文章页右下角的 M↓ 按钮和菜单" />
      <br/>
      <sub><strong>M↓ 页面按钮与菜单</strong> — 支持下载 .md、打包 ZIP 与一键复制</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/screenshots/markdown-output.png" alt="导出的 Markdown 文件" />
      <br/>
      <sub><strong>导出产物</strong> — 完整保留 Front Matter、公式、表格与参考文献脚注</sub>
    </td>
  </tr>
</table>

---

## 核心能力

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>01 · 14 大期刊平台结构化优先</h3>
      覆盖 PMC、Europe PMC、PubMed、Springer / BMC、Nature、Frontiers、MDPI、PLOS、eLife、Wiley、Cell Press、Oxford Academic、Taylor &amp; Francis 与 ScienceDirect。优先获取 Europe PMC JATS / Frontiers XML / Elsevier 接口全文，失败时平滑回退到当前页面 DOM。
    </td>
    <td width="50%" valign="top">
      <h3>02 · 完整学术元信息与正文结构</h3>
      输出带 YAML front matter（<code>title</code>、<code>authors</code>、<code>journal</code>、<code>year</code>、<code>doi</code>、<code>pmid</code>、<code>pmcid</code>、<code>license</code>、<code>url</code>、<code>source_route</code>、<code>exported</code>）的 Markdown；保留 TeX 公式、GFM / 合并单元格 HTML 表格、带 DOI 的 <code>[^n]</code> 脚注、数据可用性/基金/利益冲突/致谢与补充材料链接。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>03 · 合法免费版本自动发现</h3>
      当页面只有摘要时，按 DOI 查询 <strong>Unpaywall</strong> 与 <strong>bioRxiv / medRxiv</strong> 查找合法开放版本：PMC 作者稿与预印本直接导出全文并注明来源，其余免费 PDF 或 arXiv 链接在弹窗列出；也可选择导出 <code>abstract_only</code>。绝不使用 Sci-Hub、LibGen 等影子图书馆。
    </td>
    <td width="50%" valign="top">
      <h3>04 · 本地 pdf.js 快速解析 + 可选云端 OCR</h3>
      文章页含 PDF 时可在弹窗触发「快速解析 PDF」：浏览器内用 <code>pdf.js</code> 读取文字层转 Markdown（分栏、标题、断词、图注、参考文献），数秒完成、<strong>不发给任何外部服务且无需 Key</strong>。无可用全文或扫描版 PDF 可选配自有 Key 调用 PaddleOCR（默认，浏览器下载后上传 ≤50 MB，订阅文章亦可解析）或 MinerU（仅发链接）。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>05 · ZIP 图片打包与保存后直达</h3>
      下载 ZIP 包含 <code>article.md</code> + <code>images/</code> 并重写正文图片路径；自动由后台抓取 Springer / BMC / Nature（<code>media.springernature.com</code>）与 PLOS 的跨站受限图片。导出后弹窗提供「在文件夹中显示」，直接定位刚保存的文件。
    </td>
    <td width="50%" valign="top">
      <h3>06 · 四入口、跨浏览器与双语主题</h3>
      提供键盘与读屏友好的右下角 <strong>M↓ 悬浮按钮</strong>、工具栏弹窗、右键菜单与 <code>Alt+Shift+J</code> 快捷键；支持 Chrome 121+ 与 Firefox 140+，内置中英文界面并跟随系统浅色/深色模式。
    </td>
  </tr>
</table>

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
| PLOS | Europe PMC JATS（按 DOI） | 当前页面 |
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

- **Chrome / Edge**：在 [GitHub Releases](https://github.com/Tendo33/journal-md/releases) 下载 `journal-md-v<版本>-chrome.zip`，解压后打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启开发者模式并选择「加载已解压的扩展程序」。需要 Chrome 121+。
- **Firefox（140 及以上）**：同一页面下载 `journal-md-v<版本>-firefox.zip`（正式签名版本上架 AMO 后将更新此处）。
- Chrome Web Store 与 Edge 加载项上架准备中。

### 使用方式

1. 打开支持网站上的一篇文章，例如 <https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/>。
2. 点击页面右下角的 **M↓** 按钮选择「下载 .md」，或点击工具栏图标后选择「导出 Markdown」。
3. 想把图片一并保存，选择「下载 ZIP」；想直接粘贴进 Obsidian、Zotero 或 AI 对话，选择「复制 Markdown」。

<table>
  <tr>
    <td width="64%" valign="top">

| 入口 | 说明 |
| --- | --- |
| **页面按钮** | 文章页右下角 **M↓**：下载 .md、下载 ZIP、复制；可在按钮菜单或设置里隐藏 |
| **工具栏弹窗** | 显示平台、标题、DOI / PMCID / PMID 与全文来源；支持导出、复制、下载 ZIP、快速解析 PDF；填好 Key 后显示云端「解析 PDF」 |
| **快捷键** | 导出 `Alt+Shift+J`（macOS 为 `Option+Shift+J`）；复制默认不设，可在 `chrome://extensions/shortcuts` 指定 |
| **右键菜单** | 「导出本页为 Markdown」「复制本页为 Markdown」 |

    </td>
    <td width="36%" align="center" valign="middle">
      <img src="docs/screenshots/popup.png" width="300" alt="工具栏弹窗" />
      <br/>
      <sub>工具栏弹窗与文章元信息</sub>
    </td>
  </tr>
</table>

> [!TIP]
> 碰到只有 PDF 或受限于页面排版时，先试弹窗里的 **快速解析 PDF**（本地 `pdf.js`，秒出且无需 Key）；只有扫描件或需要高精度还原复杂公式/表格时再配置 PaddleOCR 或 MinerU。

---

## 导出架构

无论从哪个入口触发，核心管线都遵循「先找结构化全文 → 回退当前页面 DOM → 按 DOI 发现合法免费版本 / PDF 解析」的顺序：

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#18181B', 'primaryTextColor': '#F4F4F5', 'primaryBorderColor': '#3F3F46', 'lineColor': '#71717A', 'secondaryColor': '#27272A', 'tertiaryColor': '#09090B', 'fontFamily': 'ui-sans-serif, system-ui, sans-serif'}}}%%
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
    J -->|ZIP| L["article.md + images/"]
    J -->|复制| M["写入系统剪贴板"]

    classDef surface fill:#18181B,stroke:#3F3F46,color:#F4F4F5,stroke-width:1.2px
    classDef accent fill:#0F766E,stroke:#0F766E,color:#FFFFFF,stroke-width:1.2px
    class A,B,C,D,E,F,H,I,J,K,L,M surface
    class G accent
```

> [!IMPORTANT]
> **零服务器与按需请求**：加载页面或打开弹窗时不发任何外部请求。仅在触发导出时向 Europe PMC 查询开放获取全文（只发 PMCID 或 DOI，不带 Cookie 与页面地址）；仅摘要时按 DOI 查询 Unpaywall 与 bioRxiv / medRxiv；云端 PDF 解析仅在你填写 Key 并点击解析后发往所选单一服务。详见下方「隐私说明」与 [PRIVACY.md](./PRIVACY.md)。

---

## 参考文档

<details>
<summary><strong>设置项说明（Settings）</strong></summary>

<br/>

<div align="center">
  <img src="docs/screenshots/settings.png" width="720" alt="设置页" />
</div>

<br/>

| 设置项 | 说明 | 默认 |
| --- | --- | --- |
| 文件名模板 | 可用 `{title}` `{year}` `{journal}` `{firstAuthor}` `{doi}` `{pmid}` `{pmcid}` | `{title} ({year})` |
| 包含图片 | 关闭后只保留图注 | 开启 |
| 在文章页显示 Markdown 按钮 | 右下角 M↓ 按钮 | 开启 |
| 优先使用结构化全文 | 先取 Europe PMC JATS（Frontiers 用自己的 XML），失败或超时用当前页面 | 开启 |
| 只有摘要时查找免费版本 | 按 DOI 查 Unpaywall 和 bioRxiv / medRxiv（只发 DOI） | 开启 |
| Elsevier API Key | 填了之后，Elsevier 的文章（ScienceDirect、Cell、Lancet 等，DOI 以 `10.1016/` 开头，包括在 PubMed 上打开的）页面只有摘要时从 Elsevier 全文接口取结构化全文；Elsevier 按你的网络判断订阅。在 [Elsevier 开发者网站](https://dev.elsevier.com/apikey/manage) 免费申请，只存本浏览器、只发给 `api.elsevier.com` | 未填 |
| 界面语言 | 跟随浏览器 / 中文 / English | 跟随浏览器 |
| PDF 解析 | 选择 PaddleOCR（默认）或 MinerU，填写并测试 Key；Key 只存在本浏览器（`chrome.storage.local`） | PaddleOCR，未填 Key |
| 站点 | 逐个关闭不想导出的站点 | 全部开启 |

改动自动保存。

</details>

<details>
<summary><strong>权限与隐私说明（Permissions &amp; Privacy）</strong></summary>

- 所有权限都在安装时一次授予，使用中不会再弹出权限请求。逐项权限用途见 [docs/permissions.md](./docs/permissions.md)，商店上架文案见 [docs/store-listing.md](./docs/store-listing.md)。
- 打开弹窗、加载页面时不发任何请求。导出时才会向 Europe PMC 请求开放获取全文（只发 PMCID 或 DOI，不带 Cookie 和页面地址）；页面上只有摘要时，再按 DOI 查 Unpaywall 和 bioRxiv / medRxiv。
- PDF 解析只在你填了 Key 并点击解析时发生，点击后直接发送给所选单一服务（PaddleOCR 或 MinerU），不再二次确认。用 PaddleOCR 时插件先在浏览器里（使用你的网络与登录状态）下载 PDF 再上传，订阅文章亦可解析，下载失败时退回只发链接；MinerU 始终只发链接。请只解析你有权分享给第三方的 PDF。
- 完整声明见 [PRIVACY.md](./PRIVACY.md)。

</details>

<details>
<summary><strong>已知限制（Known Limitations）</strong></summary>

- Springer Link / Nature 页面上的表格只有表题和「完整表格」链接（表格内容在单独页面）；能从 Europe PMC 取到 JATS 时表格是完整的。
- PLOS 的 JATS 下载链接会跳转到没有跨域许可的存储域名，所以 PLOS 走 Europe PMC 或页面；MDPI 的 XML 下载有人机验证，同样不用。
- eLife 页面会把较长的图注折叠成「see more」，只从页面导出时图注可能不完整（走 Europe PMC 时完整）。
- 用 MinerU 解析时只把 PDF 链接交给它自己下载，需要登录或订阅才能下载的 PDF 通常会失败；PaddleOCR 由浏览器先下载再上传，没有这个问题（单个文件上限 50 MB）。
- 本地 `pdf.js` 快速解析仅读取 PDF 文字层，公式、表格与图片可能不完整；扫描版 PDF 没有文字层，请使用云端 PDF 解析。

</details>

<details>
<summary><strong>本地开发与构建（Development）</strong></summary>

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

</details>

---

## 「to Markdown」系列

| 扩展 | 适用场景 | 获取方式 |
| --- | --- | --- |
| [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) | arXiv 论文（摘要页、PDF、HTML） | [Chrome 应用商店](https://chromewebstore.google.com/detail/arxiv-to-markdown/pphdggfbjddgdljndgdablkhbdpbfnbd) |
| [Zhihu to Markdown](https://github.com/Tendo33/zhihu-md) | 知乎专栏文章、回答、问题、信息流、热榜 | [Chrome 应用商店](https://chromewebstore.google.com/detail/zhihu-md/heeilejdelmogpbnbbhdokgfabmhkenh) |
| **Journal to Markdown** | PMC、PubMed、Springer、Nature、Frontiers、MDPI、PLOS、eLife 等 14 平台 | [GitHub Releases](https://github.com/Tendo33/journal-md/releases) |

---

<div align="center">
  <sub><a href="./CHANGELOG.md">更新日志</a> &nbsp;·&nbsp; <a href="./PRIVACY.md">隐私声明</a> &nbsp;·&nbsp; <a href="./LICENSE">MIT License</a> &nbsp;·&nbsp; Built by <a href="https://github.com/Tendo33">Simon Sun (Tendo33)</a></sub>
</div>
