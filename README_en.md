<div align="center">

<img src="docs/assets/hero.webp" alt="Journal to Markdown" width="100%" />

<br />

<h3>Save the full text of the journal article you’re reading as clean Markdown, or take it to your AI with a question. Math, tables, captions and references come along.</h3>

<p>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/github/v/release/Tendo33/journal-md?style=flat&label=Release&labelColor=0D1117&color=14B8A6&logo=github&logoColor=E5E7EB" alt="GitHub Release" /></a>
  <a href="https://github.com/Tendo33/journal-md/releases"><img src="https://img.shields.io/badge/Browsers-Chrome%20121%2B%20%C2%B7%20Firefox%20140%2B-1F2937?style=flat&labelColor=0D1117" alt="Chrome 121+ & Firefox 140+" /></a>
  <a href="PRIVACY.md"><img src="https://img.shields.io/badge/Privacy-Zero%20Server-1F2937?style=flat&labelColor=0D1117" alt="Privacy Zero Server" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-1F2937?style=flat&labelColor=0D1117" alt="MIT License" /></a>
</p>

<p>
  <a href="#quick-start">Quick Start</a> &nbsp;·&nbsp;
  <a href="#highlights">Highlights</a> &nbsp;·&nbsp;
  <a href="#gallery">Gallery</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#reference">Reference</a>
</p>

<sub><a href="README.md">简体中文</a> &nbsp;/&nbsp; <strong>English</strong></sub>

<br />
<br />

<img src="docs/assets/showcase.en.webp" alt="Journal to Markdown Showcase" width="100%" />

<sub>Toolbar popup and bottom-right M↓ button on a PLOS One article page (English and Chinese built in; follows your light or dark theme)</sub>

</div>

---

## Highlights

- **Take It to Your AI With a Question** — Click a ready-made question (“Is it reliable?”, “Method”, “Data table”) or write your own. Content and question are copied together and the AI site you chose opens: paste and ask. The sections it needs come along, and what is left out is named. Several tabs can be compared at once. No API key, and the extension never sends anything for you.
- **Structured Full Text Across 14 Publishers** — Supports PMC, Europe PMC, PubMed, Springer / BMC, Nature, Frontiers, MDPI, PLOS, eLife, Wiley, Cell Press, Oxford Academic, Taylor & Francis, and ScienceDirect—preferring Europe PMC JATS, Frontiers XML, or the Elsevier API and falling back cleanly to the page DOM. When the page already has the full text and tables, it waits 3 seconds at most.
- **Look Before You Save** — "View & pick parts" in the popup opens the rendered article in a new tab. Untick the sections you don't need, open anything left out to read it first, watch the word count, then copy or save just that selection.
- **Academic Front Matter & Structure** — Writes YAML front matter (`title`, `authors`, `journal`, `year`, `doi`, `pmid`, `pmcid`, `license`, `url`, `source_route`, `exported`), TeX math (`$...$` / `$$...$$`), GFM or merged-cell HTML tables, `[^n]` footnotes with DOI links, funding/COI/data availability sections, and supplementary file links.
- **Legal Open-Access Discovery** — On abstract-only pages, queries **Unpaywall** and **bioRxiv / medRxiv** by DOI for legal free versions: PMC author manuscripts and preprints export directly with source attribution, while free PDFs and arXiv preprints are listed in the popup (or export `abstract_only`). Shadow libraries such as Sci-Hub or LibGen are never used.
- **Local pdf.js Quick Parse + Optional OCR** — When an article has a PDF, "Save PDF text only" converts its text layer locally via `pdf.js` in seconds (columns, headings, hyphenation, captions, references)—**sent to no service, no key needed**. For scanned or unavailable full text, optionally configure your own key for PaddleOCR (default; browser downloads and uploads ≤50 MB so subscribed PDFs work) or MinerU (link only).
- **Agent / MCP Local Bridge (Optional, Zero Extra Permissions)** — Disabled by default; connects to loopback `ws://127.0.0.1:17391` with a Pairing Token. Use the unified [`to-md-mcp`](https://github.com/Tendo33/to-md-mcp) router (`npx -y to-md-mcp`, manages Journal + arXiv + Zhihu in one MCP config).
- **Save straight into your notes** — Pick your notes folder once in Settings; after that, **Save to …** writes the `.md` file and its images (in `images/`) there. If the browser withdraws access, one click in the popup restores it. Browsers that can't write to a folder, such as Firefox, can use **Save to Obsidian** instead (enter your vault name), with a ZIP download for images.
- **Save images locally** — Images are kept with the note, or packed in a ZIP (the note is named after the article) when you download. Cross-site figures from Springer / BMC / Nature, Oxford Academic, and PLOS are fetched in the background. After a download, the popup offers "Show in folder".
- **Four Entry Points, Cross-Browser & Bilingual** — Accessible keyboard/screen-reader **M↓ button**, toolbar popup, right-click menu, and `Alt+Shift+J` shortcut. Works on Chrome 121+ and Firefox 140+ with English/Chinese UI and automatic dark mode.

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
| PLOS | PLOS' own XML | Europe PMC JATS → the page |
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

- **Chrome**: install from the [Chrome Web Store](https://chromewebstore.google.com/detail/journal-to-markdown/dkkgncllehhjdfhmelmlpgnpopmgaggo). Requires Chrome 121 or later.
- **Edge, or to install by hand**: download `journal-md-v<version>-chrome.zip` from [GitHub Releases](https://github.com/Tendo33/journal-md/releases), unzip it, enable Developer mode in `chrome://extensions` (`edge://extensions`), and choose **Load unpacked**.
- **Firefox (140+)**: download `journal-md-v<version>-firefox.zip` from the same page (this section will point to AMO once the signed add-on is listed).

### Usage

1. Open an article on a supported site, e.g. <https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/>.
2. Click the **M↓** button at the bottom right to save the article, or click the toolbar icon and choose **Export Markdown**.
3. Turn on **Images** to keep the images too, or choose **Copy Markdown** to paste into Obsidian, Zotero, or an AI assistant.

| Entry point | What it does |
| --- | --- |
| **Page button** | **M↓** at the bottom right of article pages: click to save, right-click to copy, drag to move; hover for Copy, Ask AI and Hide (point at Ask AI for ready-made questions; one click copies the text and opens your AI site), or turn it off in Settings |
| **Toolbar popup** | Shows platform, title, DOI / PMCID / PMID, and full-text source; Save to your notes folder, Export, Copy, Save PDF text only; cloud "Convert PDF" once a key is set |
| **An open PDF** | Open a PDF from any site in the browser and click the toolbar icon to save it, copy it or ask an AI, using the text inside the PDF; coming from an article page, its title, authors and any unasked question come along |
| **Shortcut** | Export `Alt+Shift+J` (`Option+Shift+J` on macOS); copy has no default, set one at `chrome://extensions/shortcuts` |
| **Right-click menu** | "Export this page as Markdown", "Copy this page as Markdown" |

> [!TIP]
> When an article only exposes a PDF, try **Save PDF text only** first—it runs locally via `pdf.js` in seconds with no API key required. Use PaddleOCR or MinerU when dealing with scanned PDFs or complex formulas and tables.

---

## Gallery

<div align="center">

<img src="docs/screenshots/ask.en.png" alt="Preview page: choosing a question ticks the parts to bring" width="820" />

<sub><strong>Look first, then ask AI</strong> — Choose a question and the sections it needs are ticked; the bar says how much comes along</sub>

<br />
<br />

<img src="docs/screenshots/page-entry.png" alt="The M↓ button at the bottom right of an article page" width="820" />

<sub><strong>M↓ page button</strong> — export or copy Markdown straight from the article page</sub>

<br />
<br />

<img src="docs/screenshots/markdown-output.png" alt="The exported Markdown file" width="820" />

<sub><strong>Exported Markdown</strong> — YAML front matter, TeX math, tables, figure captions, and DOI-linked footnotes preserved</sub>

<br />
<br />

<img src="docs/screenshots/popup.en.png" alt="Toolbar popup" width="360" />

<sub><strong>Toolbar popup</strong> — Save and copy in the upper half, ask AI in the lower half</sub>

<br />
<br />

<img src="docs/screenshots/settings.png" alt="Settings page" width="760" />

<sub><strong>Settings page</strong> — pick your notes folder once, then save notes and images in one click</sub>

</div>

---

## Architecture

Whichever entry point starts an export, the pipeline checks for structured full text first, falls back to the current page DOM, and only then looks up legal free versions or PDF parsing:

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#111827', 'primaryTextColor': '#F3F4F6', 'primaryBorderColor': '#374151', 'lineColor': '#6B7280', 'secondaryColor': '#1F2937', 'tertiaryColor': '#0D1117', 'fontFamily': 'ui-sans-serif, system-ui, sans-serif'}}}%%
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
    J -->|ZIP| L["Article title.md + images/"]
    J -->|Copy| M["System Clipboard"]

    classDef surface fill:#111827,stroke:#374151,color:#F3F4F6,stroke-width:1.2px
    classDef accent fill:#14B8A6,stroke:#14B8A6,color:#0D1117,stroke-width:1.2px
    class A,B,C,D,E,F,H,I,J,K,L,M surface
    class G accent
```

> [!IMPORTANT]
> **Zero-server, on-demand requests**: Nothing is requested when a page loads or the popup opens. On export, the extension asks Europe PMC for open-access full text (sending only a PMCID or DOI—no cookies, no page URL), and queries Unpaywall / bioRxiv / medRxiv by DOI only on abstract-only pages. Cloud PDF parsing occurs only when you supply a key and click Parse. See Privacy & Permissions below and [PRIVACY.md](./PRIVACY.md).

---

### Moving from the bundled `mcp/`

`mcp/bin.js` is gone from this repository. [`to-md-mcp`](https://github.com/Tendo33/to-md-mcp) does everything it did, with no clone needed:

1. In your AI client's config, replace `"command": "node", "args": ["…/journal-md/mcp/bin.js"]` with `"command": "npx", "args": ["-y", "to-md-mcp"]`.
2. `JOURNAL_MD_PORT` and `JOURNAL_MD_TOKEN` still work, so the key in the extension stays as it is.
3. Tools lost their prefix: `journal_save_article` → `save_url`, `journal_read_article` → `read_url`, `journal_save_active_tab` → `save_active_tab`, `journal_batch_save` → `batch_save` (the `articles` list is now `urls`), `journal_convert_jats` → `convert_offline` (`xml` is now `content`, with `format: "jats_xml"`), `journal_bridge_status` → `bridge_status`.

## Reference

### Privacy & Permissions

- All permissions are granted at install; the extension never asks for one while you use it. See [docs/permissions.md](./docs/permissions.md) for what each permission is for, and [docs/store-listing.md](./docs/store-listing.md) for the store copy.
- Nothing is requested when a page loads or the popup opens. On export the extension asks Europe PMC for open-access full text, sending only a PMCID or DOI (no cookies, no page address); when only an abstract is visible, it looks up Unpaywall and bioRxiv / medRxiv by DOI.
- Cloud PDF parsing happens only when you have entered a key and click Parse, sending straight to the one provider you chose without asking again. With PaddleOCR, the extension downloads the PDF in your browser (using your network and sign-in) and uploads the file so subscribed articles can be parsed too (falling back to the link if download fails); MinerU always receives the link only. Only parse PDFs you are allowed to share with a third party.
- Full policy in [PRIVACY.md](./PRIVACY.md).

### Development & Packaging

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

<details>
<summary><strong>Settings Reference</strong></summary>

| Setting | What it does | Default |
| --- | --- | --- |
| Filename template | Use `{title}` `{year}` `{journal}` `{firstAuthor}` `{doi}` `{pmid}` `{pmcid}` | `{title} ({year})` |
| Notes folder | Pick it once; the `.md` and images are written there | Not set |
| Save images locally | Save images with the note, or in a ZIP when downloading; copies keep online links | On for a folder, off for downloads |
| Show the Markdown button on article pages | The M↓ button at the bottom right | On |
| Prefer structured full text | Try Europe PMC JATS first (Frontiers, PLOS: their own XML); fall back to the page on failure or timeout | On |
| Look up free versions when abstract only | Query Unpaywall and bioRxiv / medRxiv by DOI (the DOI is the only thing sent) | On |
| Elsevier API key | With a key, Elsevier articles (ScienceDirect, Cell, The Lancet, DOIs starting `10.1016/`, including when opened on PubMed) that show only an abstract are fetched as structured full text from the Elsevier API; Elsevier judges your subscription by your network. Request one free at the [Elsevier developer portal](https://dev.elsevier.com/apikey/manage). Stored in this browser only and sent only to `api.elsevier.com` | Not set |
| Language | Follow browser / 中文 / English | Follow browser |
| PDF parsing | Choose PaddleOCR (default) or MinerU, enter and test a key; keys stay in this browser (`chrome.storage.local`) | PaddleOCR, no key |
| Sites | Turn off sites you don't want to export from | All on |

Changes save automatically. "Restore defaults" resets options only; it keeps your keys, notes folder, Obsidian vault and export history. After a failed export, "Copy diagnostics" in the popup copies only the extension version, page type, error code, route and duration.

</details>

<details>
<summary><strong>Known Limitations</strong></summary>

- On Springer Link / Nature pages tables show only their caption and a "full table" link (the table lives on a separate page); with Europe PMC JATS the tables are complete.
- MDPI's XML download sits behind a bot check, so MDPI uses Europe PMC or the page.
- eLife folds long figure captions behind "see more"; a page-only export may carry the shortened caption (Europe PMC JATS has the full one).
- MinerU gets only the PDF link and downloads it itself, so PDFs that need a login or subscription usually fail there; PaddleOCR gets the file downloaded by your browser and does not have this problem (50 MB per file).
- "Save PDF text only" (local `pdf.js`) reads only the PDF text layer—formulas, tables, and figures may be incomplete, and scanned PDFs require cloud PDF parsing.

</details>

---

## The "to Markdown" Series

Three browser extensions sharing one visual language and export workflow across arXiv preprints, Zhihu, and journal full text:

| Extension | Scope | Get it |
| --- | --- | --- |
| [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) | arXiv papers (abstract, PDF, and HTML pages) | [Chrome Web Store](https://chromewebstore.google.com/detail/arxiv-to-markdown/pphdggfbjddgdljndgdablkhbdpbfnbd) |
| [Zhihu to Markdown](https://github.com/Tendo33/zhihu-md) | Zhihu articles, answers, questions, feeds, and hot list | [Chrome Web Store](https://chromewebstore.google.com/detail/zhihu-md/heeilejdelmogpbnbbhdokgfabmhkenh) |
| **Journal to Markdown** | PMC, PubMed, Springer, Nature, Frontiers, MDPI, PLOS, eLife &amp; 6 more | [Chrome Web Store](https://chromewebstore.google.com/detail/journal-to-markdown/dkkgncllehhjdfhmelmlpgnpopmgaggo) |

---

<div align="center">
  <sub><a href="./CHANGELOG.md">Changelog</a> &nbsp;·&nbsp; <a href="./PRIVACY.md">Privacy Policy</a> &nbsp;·&nbsp; <a href="./LICENSE">MIT License</a> &nbsp;·&nbsp; Built by <a href="https://github.com/Tendo33">Simon Sun (Tendo33)</a></sub>
</div>
