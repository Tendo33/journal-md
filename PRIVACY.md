# Privacy Policy

**Last updated: 2026-12-23** · applies to Journal to Markdown 1.6+

## Overview

`Journal to Markdown` is a browser extension that turns the journal article you are reading (PubMed Central, Europe PMC, PubMed, Springer Link / BMC / SpringerOpen, Nature, Frontiers, MDPI, PLOS, eLife, Wiley, Cell Press, Oxford Academic, Taylor & Francis, ScienceDirect) into Markdown. The project runs no server of its own. Conversion happens inside your browser; the extension only contacts the services listed below, and only when you export, copy or parse an article.

## What the extension stores

### `chrome.storage.sync`

Settings only: interface language, theme preference (light / dark / system), file name template, YAML front matter preset (`standard` / `obsidian`), custom tags, BibTeX append preference, whether to save images locally, your Obsidian vault name and folder if you enter them, whether to prefer structured full text, whether to look for legal free versions when a page shows only an abstract, whether to show the in-page Markdown button, and which supported sites are switched on. If you use browser account sync, your browser vendor syncs these through your account.

### `chrome.storage.local` (never synced)

- **Elsevier API key** (if you enter one): stored only in this browser (`chrome.storage.local`), never synced, sent only to `api.elsevier.com`.
- **PDF parsing settings**: which service you chose (PaddleOCR or MinerU) and **the keys you entered**. Keys are stored only in this browser profile and are sent only to the service they belong to.
- **The last PDF parsing task**: service, article title and page address, state and progress, the job ID returned by the service, an error code if it failed, and the saved file name. It is overwritten by the next task.
- **Optional local MCP bridge settings and pairing token** (`mcpEnabled`, `mcpPort`, `mcpVaultSubdir`, `mcpToken`): stored only in this browser profile and used only on `127.0.0.1` when enabled (see below).
- **Recent exports and export job progress** (`recentExports`, `exportJobs`): up to 20 recent entries on this device (see below).

### `chrome.storage.session` (memory only)

- **A question that has not been asked yet** (`unasked`): its words, the article's identifiers and address, and which other open articles were to come along. It is kept in the browser's memory (`chrome.storage.session`) so you can go on after closing the popup, signing in or reloading the page. It is never written to disk by the extension, and is forgotten once asked, after 30 minutes, or when the browser closes.

### Notes folder and exports

**Notes folder**: if you choose a folder in Settings, the browser gives the extension access to that folder only. The extension keeps the browser's reference to it in its own local storage (IndexedDB), writes the notes and images you save into it, and does not read your existing notes or send anything about the folder anywhere. "Turn off" in Settings removes the reference; the browser can also withdraw access at any time.

**Export progress and results** (page address, title, saved file name, error code; never the article text) are kept on your device for the 20 most recent pages, so the popup can show them after it is reopened.

**Recent exports**: the last 20 articles you exported, for the list in the popup. Each entry has only the title, whether it succeeded, the time, and the browser's download number so the file can be shown in its folder. It stays on your device.

Copying an article writes its Markdown to your clipboard. Downloads go to your browser's download folder. When you choose a question under “Ask an AI”, the question and the text go to your device clipboard and the AI site you selected opens in a new tab. The extension sends nothing to that site and puts none of the text in its address; pasting and sending are up to you. To offer asking about several articles at once, the popup reads the addresses and titles of the articles open in the same window; it reads their text only after you tick that box and choose a question. Your choice of site is stored on this device.

## Network requests

Nothing is requested when a page loads or when you open the popup. The in-page button only reads the extension's own settings.

If the article's page has no full text but the same article is open in another of your tabs, the extension uses the text from that tab. This happens entirely on your device: it asks the other open article tabs for their identifier, and only one with the same DOI is read.

### When you export or copy

| Where | When | What is sent |
| --- | --- | --- |
| `https://www.ebi.ac.uk/europepmc/` (Europe PMC, EMBL-EBI) | On PMC and Europe PMC article pages, and on PubMed pages that show a PMCID | The article's PMCID, to fetch its open-access full text (`fullTextXML`) |
| `https://www.ebi.ac.uk/europepmc/` | On Springer/BMC, Nature, Frontiers, MDPI, PLOS, eLife, Wiley, Cell Press, Oxford Academic, Taylor & Francis, and ScienceDirect pages, when "Prefer structured full text" is on (default) | The article's DOI, to look up its PMCID; then the PMCID if the article is open access |
| `https://www.frontiersin.org/` | On Frontiers pages, when "Prefer structured full text" is on | A request for the article's own XML file, made from the page itself like any other request the page makes |
| `https://journals.plos.org/`, which redirects to PLOS's own storage (`corpus-prod.…r2.cloudflarestorage.com`) | On PLOS pages, when "Prefer structured full text" is on | A request for the article's own XML file, without cookies |
| `https://www.mdpi.com/` | On MDPI pages | One request for the article page you are viewing (same address), made from the page itself like a reload, because the site re-renders its formulas after loading; nothing else is sent |
| `https://api.unpaywall.org/` (Unpaywall, OurResearch) | Only when the page shows just the abstract and "Look for a free version" is on (default) | The article's DOI and the extension's contact address (`Tendo33@users.noreply.github.com`, required by Unpaywall), to find legal free copies (PMC, preprints, institutional repositories) |
| `https://api.biorxiv.org/`, `https://www.biorxiv.org/`, `https://www.medrxiv.org/` (Cold Spring Harbor Laboratory) | Same as above | The article's DOI, to find its bioRxiv / medRxiv preprint; then a request for that preprint's full-text XML |
| `https://api.elsevier.com/` (Elsevier) | Only when you entered an Elsevier API key and an Elsevier article page (DOI `10.1016/…`, or a ScienceDirect PII) shows just the abstract | The DOI or PII and your key (in the `X-ELS-APIKey` header), without cookies. Elsevier decides from your network whether to return the full text |
| The sites hosting the article's images | Only when you save images locally or open the preview page | Requests for the images shown on the page, without cookies. Images on hosts the extension has access to (the supported sites and the two image servers below) may be fetched by the extension's background page when the image server does not allow it otherwise |
| `media.springernature.com`, PLOS's image storage (`corpus-prod.…r2.cloudflarestorage.com`), `oup.silverchair-cdn.com` | Only when you save images locally from Springer / BMC / Nature / PLOS / Oxford Academic articles | Requests for the article's images, without cookies. Access to these hosts is granted when you install the extension; nothing is asked when you export. If an image still cannot be downloaded, the ZIP is saved anyway, that image keeps its web link in article.md, and a message names the host |

Requests to Europe PMC carry no cookies and no page address. When Europe PMC cannot be reached, is slow, or has no open-access copy, the extension uses the page you are viewing instead. Turning off "Prefer structured full text" stops all Europe PMC requests except the PubMed full-text lookup for articles that show a PMCID. Requests to Unpaywall and bioRxiv / medRxiv carry no cookies and no page address; turn off "Look for a free version" to stop them. Links to free versions found this way are shown in the popup; the extension opens or parses them only when you click.

On the preview page, a reference that has no link of its own has one to Google Scholar. Nothing is sent until you click it; then your browser opens Google Scholar with the text of that reference as the search.

### Quick PDF parse (on this page, no service)

"Quick PDF parse" downloads the article's PDF from the page you are on, like opening the PDF yourself (same site, with your sign-in), and reads its text layer with pdf.js inside that page. Nothing is sent to any other service and no key is needed. The extension injects its PDF reader (`pdf-fast.js`, part of the extension package) into the article tab only when you click the button.

### PDF parsing (optional, used only when you set it up)

PDF parsing is used only after you choose a service in Settings and enter your own key for it, and then click "Parse PDF" in the popup. Without a key the button is not shown and nothing is sent. The extension contacts **only the service you chose** and never switches to another one on failure. Access to the services' hosts is granted when you install the extension; nothing is asked when you parse.

**No confirmation.** Clicking "Parse PDF" sends the request straight away, whatever the article's licence. The extension still notes internally whether an article looks open access (CC BY / CC0, or a fully open-access site without a stricter licence), but this never blocks or delays the request. Only send PDFs you are allowed to share with a third party; the publisher's terms may forbid uploading subscription articles. Only the popup can start PDF parsing; web pages cannot.

What is sent:

- **PaddleOCR (default)**, operated by Baidu (AI Studio): your access key, the model name and **the PDF file** are sent to `paddleocr.aistudio-app.com`. The extension first downloads the PDF from the article's own site (one of the supported sites) in your browser, with your own network and sign-in, so that articles you have access to through a subscription can be parsed; your cookies stay with the publisher and are never sent to Baidu. If that download fails (for example the publisher returns a sign-in page), only **the link to the PDF** is sent and the service downloads it itself. The result (text and figure images) is downloaded from Baidu's storage domain `*.bj.bcebos.com`. To make AI Studio accept the request, the extension removes the `Origin` header on requests to `paddleocr.aistudio-app.com` only (a `declarativeNetRequest` rule).
- **MinerU**, operated by 上海人工智能创新中心（上海人工智能实验室）(Shanghai AI Laboratory, OpenDataLab): your key, **the link to the PDF**, and the model and language options are sent to `mineru.net`. The service downloads the PDF itself and returns a ZIP result on `cdn-mineru.openxlab.org.cn`, which your browser downloads.

With MinerU, a PDF that needs a login or a subscription usually cannot be downloaded by the service, so parsing fails rather than sending your session. With PaddleOCR, a subscription PDF you can open is uploaded as a file: check that the publisher's terms allow this before you click. These services are third parties and their own terms govern what you submit; neither publishes a specific retention period for files or results. See the [Baidu privacy policy (in Chinese)](https://www.baidu.com/duty/yinsiquan.html) and the [OpenDataLab privacy policy (in Chinese)](https://sso.openxlab.org.cn/protocol/privacy). Do not send PDFs you are not allowed to share with a third party.

### Optional local Agent / MCP bridge (loopback only)

If you explicitly switch on the optional **Agent / MCP & Direct Vault Save** bridge in Settings, the extension connects over WebSocket strictly to `ws://127.0.0.1:<port>` (default port `17391`) on your own machine so a local MCP server ([`to-md-mcp`](https://github.com/Tendo33/to-md-mcp)) can receive exported Markdown or save articles directly into your local vault.

- **Off by default**: no loopback connection is opened until you enable the bridge.
- **Loopback only**: traffic never leaves `127.0.0.1` and uses no extra permissions.
- **Local-only credentials**: bridge settings and pairing tokens stay in `chrome.storage.local` (never synced) and stop as soon as you turn the bridge off.

## What the extension does not do

- No project server, no analytics, no tracking, no account.
- Its script runs only on the supported sites listed below and reads a page only when you export, copy or parse it (the in-page button only looks at the page address). It does not follow links to fetch paywalled content.
- It does not send your browsing history, cookies or page addresses to Europe PMC, Unpaywall, bioRxiv / medRxiv or the PDF services.
- It does not use shadow libraries (Sci-Hub, Library Genesis, Anna's Archive and the like); free versions come only from legal open-access sources.
- It does not include anyone's API keys; PDF parsing uses only the key you enter.

## Permissions

| Permission | Why |
| --- | --- |
| `activeTab`, `scripting` | Read the current tab's address when you click the toolbar icon or use the shortcut, read the text of a PDF open in that tab when you save, copy or ask, and inject the converter into an article tab that was open before the extension was installed |
| `storage` | Save settings, PDF keys and the last PDF task (see above) |
| `downloads` | Save `.md`, `.zip` and PDF parsing results |
| `offscreen` | Chrome / Edge only: open a hidden local extension page to trigger Blob downloads with their intended filenames so other extensions cannot reset exported filenames to `download.md` |
| `contextMenus` | "Export this page as Markdown" / "Copy this page as Markdown" on supported pages |
| `clipboardWrite` | Copy Markdown |
| `https://pmc.ncbi.nlm.nih.gov/*`, `https://pubmed.ncbi.nlm.nih.gov/*`, `https://europepmc.org/*`, `https://link.springer.com/*`, `https://*.biomedcentral.com/*`, `https://*.springeropen.com/*`, `https://www.nature.com/*`, `https://www.frontiersin.org/*`, `https://www.mdpi.com/*`, `https://journals.plos.org/*`, `https://elifesciences.org/*`, `https://onlinelibrary.wiley.com/*`, `https://*.onlinelibrary.wiley.com/*`, `https://www.cell.com/*`, `https://academic.oup.com/*`, `https://www.tandfonline.com/*`, `https://www.sciencedirect.com/*` | Run the converter on article pages of these sites (and fetch images from them for ZIP files) |
| `https://www.ebi.ac.uk/europepmc/*` | Europe PMC REST API (full text and DOI lookup), only on export |
| `https://api.elsevier.com/*` | Elsevier full-text API, only with your own key and only for Elsevier articles whose page shows just the abstract |
| `https://api.unpaywall.org/*`, `https://api.biorxiv.org/*`, `https://www.biorxiv.org/*`, `https://www.medrxiv.org/*` | Look for a legal free version (Unpaywall; bioRxiv / medRxiv preprint and its full-text XML), only when you export a page that shows just the abstract |
| `https://paddleocr.aistudio-app.com/*`, `https://*.bj.bcebos.com/*` | PDF parsing with PaddleOCR. Contacted only when you click "Parse PDF" with PaddleOCR selected and a key entered |
| `https://mineru.net/*`, `https://cdn-mineru.openxlab.org.cn/*` | PDF parsing with MinerU. Contacted only when you click "Parse PDF" with MinerU selected and a key entered |
| `https://media.springernature.com/*`, `https://oup.silverchair-cdn.com/*` | Download the images of Springer Link / BMC / Nature / Oxford Academic articles (these image servers do not allow web pages to download them). Contacted only when you save images |
| `https://corpus-prod.f505aadad1e46610c8f8563037eb3c4b.r2.cloudflarestorage.com/*` | PLOS's file storage (every PLOS figure, formula image and article XML redirects to this one Cloudflare R2 bucket). Contacted only when you export a PLOS article |
| `declarativeNetRequestWithHostAccess` | Remove the `Origin` header on the extension's own requests to `paddleocr.aistudio-app.com` only. The rule is present from install, but no request goes to that domain unless you parse a PDF with PaddleOCR |

All of these are granted when you install the extension, in both Chrome/Edge and Firefox. The extension declares no optional permissions and never asks for a permission while you use it.

In Firefox the extension declares two required data collection categories: `websiteContent` (as arXiv to Markdown, which shares the PDF parsing code: article content is read in your browser to build the Markdown and, when you parse a PDF, the article PDF — the file with PaddleOCR, or its link — is sent to the service you chose) and `authenticationInfo` (the PDF service key you enter is sent to that service with each parsing request, and if you configure an Elsevier API key it is sent to `api.elsevier.com` on Elsevier full-text requests). Each key is your own credential; it is stored only in this browser and sent only to the service it belongs to.

## Your choices

- Turn off "Prefer structured full text", the in-page button or individual sites in Settings. To stop PDF parsing, delete your key.
- Delete a key in Settings; it is removed from the browser profile.
- Uninstall the extension to remove all of its local data.

## Open source

The source code is public: [https://github.com/Tendo33/journal-md](https://github.com/Tendo33/journal-md). The PDF parsing core is shared with [arXiv to Markdown](https://github.com/Tendo33/arxiv-md) (`vendor/pdf-parse-core`).

## Contact

For questions about privacy or data handling, open an issue in the repository.
