<div align="center">

<img src="assets/icon-128.png" width="96" alt="Journal to Markdown icon">

# Journal to Markdown

**Save the journal article you are reading as clean Markdown in one click.**

[![Chrome](https://img.shields.io/badge/Chrome-121%2B-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://github.com/Tendo33/journal-md/releases)
[![Firefox](https://img.shields.io/badge/Firefox-140%2B-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white)](https://github.com/Tendo33/journal-md/releases)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](src/manifest.json)
[![pdf.js](https://img.shields.io/badge/pdf.js-text_layer-E23F3F?style=flat-square&logo=mozilla&logoColor=white)](vendor/pdf-parse-core)

[![Release](https://img.shields.io/github/v/release/Tendo33/journal-md?style=flat-square&label=Release&color=0f766e)](https://github.com/Tendo33/journal-md/releases)
[![License](https://img.shields.io/badge/License-MIT-2EA043?style=flat-square)](LICENSE)
[![Privacy](https://img.shields.io/badge/Privacy-no_server-10B981?style=flat-square)](PRIVACY.md)

[Install](#install) · [Usage](#usage) · [Export flow](#how-an-export-runs) · [Supported sites](#supported-sites) · [Settings](#settings)

<sub>[中文](README.md) · English</sub>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero-dark.png">
  <img src="docs/screenshots/hero-light.png" width="860" alt="The extension popup and the M↓ button on a PMC article page">
</picture>

</div>

> **The "to Markdown" series**: [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) · [Zhihu to Markdown](https://github.com/Tendo33/zhihu-md) · **Journal to Markdown**. Three extensions with the same interface and export habits, for arXiv preprints, Zhihu and journal full text.

Export a full-text article page from PubMed Central, Nature, Frontiers and others to Markdown with title, authors, abstract, sections, math (TeX), tables, figure captions and footnoted references — ready for Obsidian, Zotero or an AI assistant.

## Features

- **Four ways in**: the **M↓ button** at the bottom right of article pages (menu: Download .md, Download ZIP, Copy), the toolbar popup, the right-click menu, and `Alt+Shift+J` (export). The button works with the keyboard and screen readers, follows dark mode, and can be hidden from its menu or in Settings.
- **Output**: YAML front matter (title, authors, journal, year, doi, pmid, pmcid, license, url, `source_route`, exported); math as `$…$` / `$$…$$`; simple tables as GFM, tables with merged cells kept as HTML; in-text citations as `[^n]` footnotes with DOI links; data availability, funding, competing interests and acknowledgements as their own sections; supplementary files listed with links.
- **Find it right after saving**: once an export finishes, the popup offers "Show in folder" and reveals the saved `.md` or `.zip` in your file manager, so you don't have to hunt through Downloads.
- **Download ZIP**: `article.md` + `images/`, with image links rewritten to the local files. Springer / BMC / Nature and PLOS images sit on servers that block cross-site downloads (`media.springernature.com`, PLOS's image storage), so they are downloaded in the background. If an image still fails, the ZIP is created anyway, that image keeps its web link, and a message says so.
- **Quick PDF parse**: when the article has a PDF, the popup offers "Quick PDF parse": the PDF is downloaded on the page (with your sign-in) and its text layer is converted to Markdown with pdf.js (columns, headings, hyphenation, captions, references) in seconds, **sent to no service, no key needed**. Formulas, tables and figures may be incomplete; scanned PDFs have no text layer, so use PDF parsing below.
- **PDF parsing (optional)**: when a page has no usable full text, the article PDF can be parsed by **PaddleOCR** (default) or **MinerU** with your own key; the result downloads as a ZIP. Once the selected service has a key in Settings, the popup shows "Parse PDF with …"; clicking it sends the PDF straight away, without asking again. With PaddleOCR the extension first downloads the PDF in your browser (your network, your sign-in) and uploads the file, so subscription articles you can open can be parsed too; if that download fails it sends the link instead. MinerU still gets the link only. Only parse PDFs you are allowed to share with a third party. Tokens stay in this browser (`chrome.storage.local`).
- **English and Chinese interface**, following the browser language or set in Settings.

| Page button | Exported Markdown |
| --- | --- |
| <img src="docs/screenshots/page-entry.png" alt="The M↓ button and its menu at the bottom right of an article page"> | <img src="docs/screenshots/markdown-output.png" alt="The exported Markdown file"> |

## Supported sites

| Site | Structured full text tried first | Fallback |
| --- | --- | --- |
| PubMed Central (pmc.ncbi.nlm.nih.gov) | Europe PMC JATS (by PMCID) | the page |
| Europe PMC (europepmc.org) | Europe PMC JATS (by PMCID) | the page |
| PubMed (pubmed.ncbi.nlm.nih.gov) | full text when the article has an open-access PMCID | citation + abstract + MeSH, marked "Abstract only" |
| Springer Link / BMC / SpringerOpen | Europe PMC JATS (looked up by DOI, open access only) | the page |
| Nature / Scientific Reports | Europe PMC JATS (by DOI) | the page |
| Frontiers | Frontiers' own XML | Europe PMC JATS → the page |
| MDPI | Europe PMC JATS (by DOI) | the page |
| PLOS | Europe PMC JATS (by DOI) | the page |
| eLife | Europe PMC JATS (by DOI) | the page |
| Wiley Online Library (including society journals on `*.onlinelibrary.wiley.com`) | Europe PMC JATS (by DOI, when open access) | the page (full text when you have access) |
| Cell Press (cell.com) | Europe PMC JATS (by DOI, when open access) | the page |
| Oxford Academic (academic.oup.com) | Europe PMC JATS (by DOI, when open access) | the page |
| Taylor & Francis Online | Europe PMC JATS (by DOI, when open access) | the page (table contents live in a pop-up; only table titles are exported) |
| ScienceDirect | Elsevier full-text API (with your Elsevier API key, on a subscribed institutional network) | citation + abstract (the page has a bot check, so the body is not read from it), then free versions |

It converts only pages you can already read: no paywall bypassing, no bulk crawling. Subscription articles you have access to can be exported from the page.

When a page only shows the abstract (usually because you don't have access), the extension asks **Unpaywall** and **bioRxiv / medRxiv** by DOI for a legal free version. Author manuscripts in PMC and bioRxiv / medRxiv preprints have structured full text and are exported directly (citation from the journal page; the file says which version the text comes from). Other free versions (arXiv preprints, repository PDFs) are listed in the popup; a PDF can be parsed with one click, and arXiv preprints are best exported with [arXiv to Markdown](https://github.com/Tendo33/arxiv-md). If nothing is found, no file is created; "Export abstract anyway" exports the abstract (marked `abstract_only`). Shadow libraries such as Sci-Hub or LibGen are never used.

## Install

- **Chrome / Edge**: download `journal-md-v<version>-chrome.zip` from [Releases](https://github.com/Tendo33/journal-md/releases), unzip it, enable developer mode in `chrome://extensions` (`edge://extensions`) and choose "Load unpacked".
- **Firefox** (140+): download `journal-md-v<version>-firefox.zip` from the same page; this section will point to AMO once the signed add-on is listed.
- Chrome Web Store and Edge Add-ons listings are in preparation.

## Usage

1. Open an article on a supported site, e.g. <https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/>.
2. Click the **M↓** button at the bottom right and choose Download .md, or click the toolbar icon and choose Export Markdown.
3. Choose Download ZIP to keep the images, or Copy Markdown to paste it somewhere.

| Entry point | What it does |
| --- | --- |
| Page button | M↓ at the bottom right of article pages: Download .md, Download ZIP, Copy; hide it from its menu or in Settings |
| Toolbar popup | Platform, title, DOI / PMCID / PMID and full-text source of the current article; Export, Copy, Download ZIP; Parse PDF once a key is set |
| Shortcut | Export `Alt+Shift+J` (`Option+Shift+J` on macOS); copy has no default, set one at `chrome://extensions/shortcuts` |
| Right-click menu | "Export this page as Markdown", "Copy this page as Markdown" |

<img src="docs/screenshots/popup.png" width="300" alt="Toolbar popup">

## How an export runs

Whichever entry point starts it, an export looks for structured full text first, falls back to the page, and only then considers a PDF.

```mermaid
flowchart LR
    A[Journal article page<br/>M↓ button, popup, context menu, shortcut] --> B{Which full text does this site prefer?}
    B -->|Europe PMC / JATS| C[Fetch structured text<br/>by PMCID or DOI]
    B -->|Frontiers / Elsevier| D[Frontiers XML<br/>or the Elsevier API]
    B -->|Other| E[Parse the current page DOM]
    C --> F{Full text found?}
    D --> F
    F -->|Yes| G[Convert to Markdown<br/>front matter, math, tables, footnotes]
    F -->|No, abstract only| H[Look up Unpaywall by DOI<br/>bioRxiv / medRxiv]
    H -->|PMC author manuscript or preprint| G
    H -->|Only free PDF links| I[Popup lists versions<br/>PDF parsing on demand]
    F -->|No, use the page| G
    G --> J{Output}
    J -->|.md| K[Single Markdown file]
    J -->|ZIP| L[article.md + images/]
    J -->|Copy| M[Clipboard]

    classDef client fill:#3B82F6,stroke:#2563EB,color:#fff,stroke-width:2px
    classDef service fill:#10B981,stroke:#059669,color:#fff,stroke-width:2px
    classDef data fill:#8B5CF6,stroke:#7C3AED,color:#fff,stroke-width:2px
    classDef choice fill:#F59E0B,stroke:#D97706,color:#fff,stroke-width:2px
    classDef external fill:#F43F5E,stroke:#E11D48,color:#fff,stroke-width:2px

    class A client
    class C,D,E,G service
    class K,L,M data
    class B,F,J choice
    class H,I external
```

## Settings

<img src="docs/screenshots/settings.png" width="720" alt="Settings page">

| Setting | What it does | Default |
| --- | --- | --- |
| Filename template | Use `{title}` `{year}` `{journal}` `{firstAuthor}` `{doi}` `{pmid}` `{pmcid}` | `{title} ({year})` |
| Include images | When off, only figure captions are kept | On |
| Show the Markdown button on article pages | The M↓ button at the bottom right | On |
| Prefer structured full text | Try Europe PMC JATS first (Frontiers: its own XML); fall back to the page on failure or timeout | On |
| Look up free versions when abstract only | Query Unpaywall and bioRxiv / medRxiv by DOI (the DOI is the only thing sent) | On |
| Elsevier API key | With a key, Elsevier articles (ScienceDirect, Cell, The Lancet, DOIs starting `10.1016/`, including when opened on PubMed) that show only an abstract are fetched as structured full text from the Elsevier API; Elsevier judges your subscription by your network. Request one free at the [Elsevier developer portal](https://dev.elsevier.com/apikey/manage). Stored in this browser only and sent only to api.elsevier.com | Not set |
| Language | Follow browser / 中文 / English | Follow browser |
| PDF parsing | Choose PaddleOCR (default) or MinerU, enter and test a key; keys stay in this browser | PaddleOCR, no key |
| Sites | Turn off sites you don't want to export from | All on |

Changes save automatically.

## Permissions

All permissions are granted at install; the extension never asks for one while you use it. See [docs/permissions.md](./docs/permissions.md) for what each one is for, and [docs/store-listing.md](./docs/store-listing.md) for the store copy.

## Privacy

Nothing is requested when a page loads or the popup opens. On export the extension asks Europe PMC for open-access full text, sending only a PMCID or DOI (no cookies, no page address). PDF parsing happens only when you have entered a key and click Parse, and contacts only the one service you chose. All permissions are granted at install; the extension never asks for one while you use it. See [PRIVACY.md](./PRIVACY.md) and [docs/permissions.md](./docs/permissions.md).

## Known limitations

- On Springer Link / Nature pages tables show only their caption and a "full table" link (the table lives on a separate page); with Europe PMC JATS the tables are complete.
- PLOS's JATS download redirects to a storage host without CORS, and MDPI's XML download sits behind a bot check, so those sites use Europe PMC or the page.
- eLife folds long figure captions behind "see more"; a page-only export may carry the shortened caption (Europe PMC JATS has the full one).
- MinerU gets only the PDF link and downloads it itself, so PDFs that need a login or subscription usually fail there; PaddleOCR gets the file downloaded by your browser and does not have this problem (50 MB per file).

## Development

Node 22 (see `.nvmrc`).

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

End-to-end smoke test: `scripts/e2e-smoke.js` (Playwright is installed outside the repo and passed in through `E2E_PLAYWRIGHT_DIR`). The PDF parsing core comes from arxiv-md, see `vendor/pdf-parse-core/README.md`.

Releases: pushing a `v*` tag runs the Release workflow, which builds, verifies and creates the GitHub Release (`.github/workflows/release.yml`).

## Also in the series

| Extension | For | Get it |
| --- | --- | --- |
| [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) | arXiv papers (abstract, PDF and HTML pages) | [Chrome Web Store](https://chromewebstore.google.com/detail/arxiv-to-markdown/pphdggfbjddgdljndgdablkhbdpbfnbd) |
| [Zhihu to Markdown](https://github.com/Tendo33/zhihu-md) | Zhihu articles, answers, questions, feeds, hot list | [Chrome Web Store](https://chromewebstore.google.com/detail/zhihu-md/heeilejdelmogpbnbbhdokgfabmhkenh) |
| **Journal to Markdown** | PMC, PubMed, Springer, Nature, Frontiers, MDPI, PLOS, eLife | [Releases](https://github.com/Tendo33/journal-md/releases) |

## Changelog

See [CHANGELOG.md](./CHANGELOG.md).

## License

[MIT](./LICENSE)
