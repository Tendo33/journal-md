<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-light.svg">
  <img alt="Journal to Markdown" src="docs/assets/hero-light.svg" width="100%">
</picture>

<br/>

<p><strong>Save the journal article you are reading as clean Markdown in one click—with TeX math, tables, figure captions, and footnoted references intact.</strong></p>

<p>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/github/v/release/Tendo33/journal-md?style=flat-square&label=Release&labelColor=18181B&color=0F766E&logo=github&logoColor=E4E4E7" alt="GitHub Release" /></a>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/badge/Chrome-121%2B-27272A?style=flat-square&labelColor=18181B&logo=googlechrome&logoColor=E4E4E7" alt="Chrome 121+" /></a>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/badge/Firefox-140%2B-27272A?style=flat-square&labelColor=18181B&logo=firefoxbrowser&logoColor=E4E4E7" alt="Firefox 140+" /></a>
  <a href="src/manifest.json"><img src="https://img.shields.io/badge/Manifest-V3-27272A?style=flat-square&labelColor=18181B" alt="Manifest V3" /></a>
  <a href="PRIVACY.md"><img src="https://img.shields.io/badge/Privacy-Zero%20Server-27272A?style=flat-square&labelColor=18181B" alt="Privacy Zero Server" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-27272A?style=flat-square&labelColor=18181B" alt="MIT License" /></a>
</p>

<p>
  <a href="#quick-start">Quick Start</a> &nbsp;&middot;&nbsp;
  <a href="#capabilities">Capabilities</a> &nbsp;&middot;&nbsp;
  <a href="#preview">Preview</a> &nbsp;&middot;&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;&middot;&nbsp;
  <a href="#reference">Reference</a>
</p>

<sub><a href="README.md">简体中文</a> &nbsp;·&nbsp; <strong>English</strong></sub>

</div>

> [!NOTE]
> **The "to Markdown" Series**: [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) · [Zhihu to Markdown](https://github.com/Tendo33/zhihu-md) · **Journal to Markdown** — three browser extensions sharing one interface and export workflow across arXiv preprints, Zhihu, and journal full text.

---

## Preview

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/hero-light.png">
  <img src="docs/screenshots/hero-light.png" width="860" alt="The extension popup and the M↓ button on a PMC article page">
</picture>

<sub>Toolbar popup and bottom-right M↓ button on a PubMed Central article page</sub>

</div>

<br/>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/screenshots/page-entry.png" alt="The M↓ button and its menu at the bottom right of an article page" />
      <br/>
      <sub><strong>M↓ page button &amp; menu</strong> — download .md, bundle ZIP, or copy Markdown</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/screenshots/markdown-output.png" alt="The exported Markdown file" />
      <br/>
      <sub><strong>Exported Markdown</strong> — YAML front matter, math, tables, and footnoted citations</sub>
    </td>
  </tr>
</table>

---

## Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>01 · Structured Full Text Across 14 Publishers</h3>
      Supports PMC, Europe PMC, PubMed, Springer / BMC, Nature, Frontiers, MDPI, PLOS, eLife, Wiley, Cell Press, Oxford Academic, Taylor &amp; Francis, and ScienceDirect—preferring Europe PMC JATS, Frontiers XML, or the Elsevier API and falling back cleanly to the page DOM.
    </td>
    <td width="50%" valign="top">
      <h3>02 · Academic Front Matter &amp; Structure</h3>
      Writes YAML front matter (<code>title</code>, <code>authors</code>, <code>journal</code>, <code>year</code>, <code>doi</code>, <code>pmid</code>, <code>pmcid</code>, <code>license</code>, <code>url</code>, <code>source_route</code>, <code>exported</code>), TeX math (<code>$...$</code> / <code>$$...$$</code>), GFM or merged-cell HTML tables, <code>[^n]</code> footnotes with DOI links, funding/COI/data availability sections, and supplementary file links.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>03 · Legal Open-Access Discovery</h3>
      On abstract-only pages, queries <strong>Unpaywall</strong> and <strong>bioRxiv / medRxiv</strong> by DOI for legal free versions: PMC author manuscripts and preprints export directly with source attribution, while free PDFs and arXiv preprints are listed in the popup (or export <code>abstract_only</code>). Shadow libraries such as Sci-Hub or LibGen are never used.
    </td>
    <td width="50%" valign="top">
      <h3>04 · Local pdf.js Quick Parse + Optional OCR</h3>
      When an article has a PDF, "Quick PDF parse" converts its text layer locally via <code>pdf.js</code> in seconds (columns, headings, hyphenation, captions, references)—<strong>sent to no service, no key needed</strong>. For scanned or unavailable full text, optionally configure your own key for PaddleOCR (default; browser downloads and uploads ≤50 MB so subscribed PDFs work) or MinerU (link only).
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>05 · Image ZIP &amp; Reveal in Folder</h3>
      Downloads <code>article.md</code> + <code>images/</code> with local image links, fetching cross-site restricted figures (<code>media.springernature.com</code> and PLOS storage) in the background. After saving, the popup offers one-click "Show in folder" to reveal the file immediately.
    </td>
    <td width="50%" valign="top">
      <h3>06 · Four Entry Points, Cross-Browser &amp; Bilingual</h3>
      Accessible keyboard/screen-reader <strong>M↓ button</strong>, toolbar popup, right-click menu, and <code>Alt+Shift+J</code> shortcut. Works on Chrome 121+ and Firefox 140+ with English/Chinese UI and automatic dark mode.
    </td>
  </tr>
</table>

### Supported Sites

| Site | Structured full text tried first | Fallback |
| --- | --- | --- |
| PubMed Central (`pmc.ncbi.nlm.nih.gov`) | Europe PMC JATS (by PMCID) | the page |
| Europe PMC (`europepmc.org`) | Europe PMC JATS (by PMCID) | the page |
| PubMed (`pubmed.ncbi.nlm.nih.gov`) | full text when the article has an open-access PMCID | citation + abstract + MeSH, marked "Abstract only" |
| Springer Link / BMC / SpringerOpen | Europe PMC JATS (looked up by DOI, open access only) | the page |
| Nature / Scientific Reports | Europe PMC JATS (by DOI) | the page |
| Frontiers | Frontiers' own XML | Europe PMC JATS → the page |
| MDPI | Europe PMC JATS (by DOI) | the page |
| PLOS | Europe PMC JATS (by DOI) | the page |
| eLife | Europe PMC JATS (by DOI) | the page |
| Wiley Online Library (including society journals on `*.onlinelibrary.wiley.com`) | Europe PMC JATS (by DOI, when open access) | the page (full text when you have access) |
| Cell Press (`cell.com`) | Europe PMC JATS (by DOI, when open access) | the page |
| Oxford Academic (`academic.oup.com`) | Europe PMC JATS (by DOI, when open access) | the page |
| Taylor & Francis Online | Europe PMC JATS (by DOI, when open access) | the page (table contents live in a pop-up; only table titles are exported) |
| ScienceDirect | Elsevier full-text API (with your Elsevier API key, on a subscribed institutional network) | citation + abstract (the page has a bot check, so the body is not read from it), then free versions |

It converts only pages you can already read: no paywall bypassing, no bulk crawling. Subscription articles you have access to can be exported from the page. For arXiv preprints, use [arXiv to Markdown](https://github.com/Tendo33/arxiv-md).

---

## Quick Start

### Install

- **Chrome / Edge**: download `journal-md-v<version>-chrome.zip` from [GitHub Releases](https://github.com/Tendo33/journal-md/releases), unzip it, enable Developer mode in `chrome://extensions` (`edge://extensions`), and choose **Load unpacked**. Requires Chrome 121+.
- **Firefox (140+)**: download `journal-md-v<version>-firefox.zip` from the same page (this section will point to AMO once the signed add-on is listed).
- Chrome Web Store and Edge Add-ons listings are in preparation.

### Usage

1. Open an article on a supported site, e.g. <https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/>.
2. Click the **M↓** button at the bottom right and choose **Download .md**, or click the toolbar icon and choose **Export Markdown**.
3. Choose **Download ZIP** to keep images locally, or **Copy Markdown** to paste into Obsidian, Zotero, or an AI assistant.

<table>
  <tr>
    <td width="64%" valign="top">

| Entry point | What it does |
| --- | --- |
| **Page button** | **M↓** at the bottom right of article pages: Download .md, Download ZIP, Copy; hide from its menu or Settings |
| **Toolbar popup** | Shows platform, title, DOI / PMCID / PMID, and full-text source; Export, Copy, Download ZIP, Quick PDF parse; cloud "Parse PDF" once a key is set |
| **Shortcut** | Export `Alt+Shift+J` (`Option+Shift+J` on macOS); copy has no default, set one at `chrome://extensions/shortcuts` |
| **Right-click menu** | "Export this page as Markdown", "Copy this page as Markdown" |

    </td>
    <td width="36%" align="center" valign="middle">
      <img src="docs/screenshots/popup.png" width="300" alt="Toolbar popup" />
      <br/>
      <sub>Toolbar popup &amp; article metadata</sub>
    </td>
  </tr>
</table>

> [!TIP]
> When an article only exposes a PDF, try **Quick PDF parse** first—it runs locally via `pdf.js` in seconds with no API key required. Use PaddleOCR or MinerU when dealing with scanned PDFs or complex formulas and tables.

---

## Architecture

Whichever entry point starts an export, the pipeline checks for structured full text first, falls back to the current page DOM, and only then looks up legal free versions or PDF parsing:

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#18181B', 'primaryTextColor': '#F4F4F5', 'primaryBorderColor': '#3F3F46', 'lineColor': '#71717A', 'secondaryColor': '#27272A', 'tertiaryColor': '#09090B', 'fontFamily': 'ui-sans-serif, system-ui, sans-serif'}}}%%
flowchart LR
    A["Journal Article Page (M↓ / Popup / Menu / Shortcut)"] --> B{"Preferred Full Text"}
    B -->|Europe PMC| C["Fetch JATS XML by PMCID or DOI"]
    B -->|Frontiers / Elsevier| D["Frontiers XML or Elsevier API"]
    B -->|Page Fallback| E["Parse Current Page DOM"]
    C --> F{"Full Text Found?"}
    D --> F
    F -->|Yes| G["Local Markdown Converter (Front Matter / Math / Tables / Footnotes)"]
    F -->|No, Use Page| E
    E --> G
    F -->|Abstract Only| H["Query Unpaywall / bioRxiv / medRxiv by DOI"]
    H -->|PMC Manuscript or Preprint| G
    H -->|Free PDF Link| I["Local pdf.js Quick Parse or Optional OCR"]
    G --> J{"Output"}
    J -->|.md| K["Single Markdown File"]
    J -->|ZIP| L["article.md + images/"]
    J -->|Copy| M["System Clipboard"]

    classDef surface fill:#18181B,stroke:#3F3F46,color:#F4F4F5,stroke-width:1.2px
    classDef accent fill:#0F766E,stroke:#0F766E,color:#FFFFFF,stroke-width:1.2px
    class A,B,C,D,E,F,H,I,J,K,L,M surface
    class G accent
```

> [!IMPORTANT]
> **Zero-server, on-demand requests**: Nothing is requested when a page loads or the popup opens. On export, the extension asks Europe PMC for open-access full text (sending only a PMCID or DOI—no cookies, no page URL), and queries Unpaywall / bioRxiv / medRxiv by DOI only on abstract-only pages. Cloud PDF parsing occurs only when you supply a key and click Parse. See Privacy Details below and [PRIVACY.md](./PRIVACY.md).

---

## Reference

<details>
<summary><strong>Settings Reference</strong></summary>

<br/>

<div align="center">
  <img src="docs/screenshots/settings.png" width="720" alt="Settings page" />
</div>

<br/>

| Setting | What it does | Default |
| --- | --- | --- |
| Filename template | Use `{title}` `{year}` `{journal}` `{firstAuthor}` `{doi}` `{pmid}` `{pmcid}` | `{title} ({year})` |
| Include images | When off, only figure captions are kept | On |
| Show the Markdown button on article pages | The M↓ button at the bottom right | On |
| Prefer structured full text | Try Europe PMC JATS first (Frontiers: its own XML); fall back to the page on failure or timeout | On |
| Look up free versions when abstract only | Query Unpaywall and bioRxiv / medRxiv by DOI (the DOI is the only thing sent) | On |
| Elsevier API key | With a key, Elsevier articles (ScienceDirect, Cell, The Lancet, DOIs starting `10.1016/`, including when opened on PubMed) that show only an abstract are fetched as structured full text from the Elsevier API; Elsevier judges your subscription by your network. Request one free at the [Elsevier developer portal](https://dev.elsevier.com/apikey/manage). Stored in this browser only and sent only to `api.elsevier.com` | Not set |
| Language | Follow browser / 中文 / English | Follow browser |
| PDF parsing | Choose PaddleOCR (default) or MinerU, enter and test a key; keys stay in this browser (`chrome.storage.local`) | PaddleOCR, no key |
| Sites | Turn off sites you don't want to export from | All on |

Changes save automatically.

</details>

<details>
<summary><strong>Permissions &amp; Privacy</strong></summary>

- All permissions are granted at install; the extension never asks for one while you use it. See [docs/permissions.md](./docs/permissions.md) for what each permission is for, and [docs/store-listing.md](./docs/store-listing.md) for the store copy.
- Nothing is requested when a page loads or the popup opens. On export the extension asks Europe PMC for open-access full text, sending only a PMCID or DOI (no cookies, no page address); when only an abstract is visible, it looks up Unpaywall and bioRxiv / medRxiv by DOI.
- Cloud PDF parsing happens only when you have entered a key and click Parse, sending straight to the one provider you chose without asking again. With PaddleOCR, the extension downloads the PDF in your browser (using your network and sign-in) and uploads the file so subscribed articles can be parsed too (falling back to the link if download fails); MinerU always receives the link only. Only parse PDFs you are allowed to share with a third party.
- Full policy in [PRIVACY.md](./PRIVACY.md).

</details>

<details>
<summary><strong>Known Limitations</strong></summary>

- On Springer Link / Nature pages tables show only their caption and a "full table" link (the table lives on a separate page); with Europe PMC JATS the tables are complete.
- PLOS's JATS download redirects to a storage host without CORS, and MDPI's XML download sits behind a bot check, so those sites use Europe PMC or the page.
- eLife folds long figure captions behind "see more"; a page-only export may carry the shortened caption (Europe PMC JATS has the full one).
- MinerU gets only the PDF link and downloads it itself, so PDFs that need a login or subscription usually fail there; PaddleOCR gets the file downloaded by your browser and does not have this problem (50 MB per file).
- Local `pdf.js` Quick PDF parse reads only the PDF text layer—formulas, tables, and figures may be incomplete, and scanned PDFs require cloud PDF parsing.

</details>

<details>
<summary><strong>Development &amp; Packaging</strong></summary>

Requires Node 22 (see `.nvmrc`).

```bash
npm ci
npm run lint && npm test          # unit tests use tests/fixtures only, no network
npm run build                     # Chrome / Edge → dist/
npm run build:firefox             # Firefox → dist-firefox/
npm run verify:dist:chrome        # permission allowlist, locales, no source maps / keys
npm run verify:dist:firefox       # plus the gecko id
npm run check:keys
npm run package                   # build/*-chrome.zip, *-firefox.zip, SHA256SUMS.txt
```

- End-to-end smoke test: `scripts/e2e-smoke.js` (Playwright is installed outside the repo and passed in through `E2E_PLAYWRIGHT_DIR`).
- The PDF parsing core comes from `arxiv-md`; see [vendor/pdf-parse-core/README.md](./vendor/pdf-parse-core/README.md).
- Releases: pushing a `v*` tag runs the Release workflow, which builds, verifies, and creates the GitHub Release ([.github/workflows/release.yml](./.github/workflows/release.yml)).

</details>

---

## The "to Markdown" Series

| Extension | Scope | Get it |
| --- | --- | --- |
| [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) | arXiv papers (abstract, PDF, and HTML pages) | [Chrome Web Store](https://chromewebstore.google.com/detail/arxiv-to-markdown/pphdggfbjddgdljndgdablkhbdpbfnbd) |
| [Zhihu to Markdown](https://github.com/Tendo33/zhihu-md) | Zhihu articles, answers, questions, feeds, and hot list | [Chrome Web Store](https://chromewebstore.google.com/detail/zhihu-md/heeilejdelmogpbnbbhdokgfabmhkenh) |
| **Journal to Markdown** | PMC, PubMed, Springer, Nature, Frontiers, MDPI, PLOS, eLife &amp; 6 more | [GitHub Releases](https://github.com/Tendo33/journal-md/releases) |

---

<div align="center">
  <sub><a href="./CHANGELOG.md">Changelog</a> &nbsp;·&nbsp; <a href="./PRIVACY.md">Privacy Policy</a> &nbsp;·&nbsp; <a href="./LICENSE">MIT License</a> &nbsp;·&nbsp; Built by <a href="https://github.com/Tendo33">Simon Sun (Tendo33)</a></sub>
</div>
