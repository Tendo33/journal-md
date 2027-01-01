# journal-md

Browser extension (Chrome/Edge MV3 + Firefox) that converts open-access journal articles (Europe PMC JATS XML, Elsevier XML, publisher DOM adapters, and optional PDF OCR fallback) into clean Markdown.

## Architecture & Enforced Layer Boundaries

Import direction is strictly enforced by `.eslintrc.json` (`no-restricted-imports`):

- `vendor/pdf-parse-core/src/` — Vendored copy of `../arxiv-md/packages/pdf-parse-core/src/`. Never edit locally; edit in `arxiv-md`, resync, and verify with `../to-md-mcp` `npm run check:parity`. Zero extension imports.
- `src/core/` — Pure domain foundation: `article-ir.js`, `ids.js`, `filename.js`, `license.js`, `errors.js`, `export-options.js`, `sites/registry.js`, `oa/{open-access,open-version}.js`, `parsers/*`, `adapters/*`, `render/*`, `export/*`, `europepmc/*`, `elsevier/*`. Must not import `config`, `pdf`, `utils`, `background`, `content`, or `ui`.
- `src/config/` — Extension settings (`settings.js`, built on `core/export-options.js`) and locale lookup (`i18n.js`).
- `src/utils/` — Shared infrastructure (`job-result.js`, `result-text.js`, `messages.js`, `base64.js`) + byte-synced copies from `to-md-mcp/shared/`. Must not import `background`, `content`, `ui`, or `pdf`.
- `src/pdf/` — PDF provider registration (`providers.js` adding file-upload support to `paddleocrProvider`), PDF settings, page PDF fetch, fast text extraction.
- `src/background/`, `src/content/`, `src/ui/`, `src/offscreen/` — Entrypoint layers. Must not cross-import each other (`background` ↮ `content` ↮ `ui`).

## Cross-Repo Contracts (Single Source of Truth)

- **Shared modules (`to-md-mcp/shared/`)**: Do **not** hand-edit copies of `mcp-protocol.js`, `mcp-connection.js`, `mcp-panel.js`, `folder-store.js`, `obsidian-uri.js`, `export-jobs.js`, `save-panel.js`, `recent-exports.js`, `toolbar.js`, `ui-dom.js`, `page-ui.js`, `popup-app.js`, `settings-app.js`, `preview-page.js`, `note-parts.js`, `note-ask.js`, `ask-box.js`, `ask-many.js`, `note-render.js`, `diagnostics.js`, `welcome.js`, `blob-download.js`, `offscreen-download.js`, `clipboard.js`, `sender-guards.js`, `unzip.js`, `parsed-pdf.js`, or the shared stylesheets (`ui.css`, `popup.css`, `settings.css`, `preview.css`, `welcome.css`) in `src/ui/shared/`. Edit in `../to-md-mcp/shared/`, then run `npm run sync:shared` and `npm run check:parity` in `../to-md-mcp`. Per-extension identity lives only in `src/utils/mcp-identity.js`.
- **Offline conversion bundle**: `../to-md-mcp/scripts/cores/index.js` imports `src/core/article-ir.js`, `src/core/parsers/jats.js`, `src/core/render/markdown.js`, and `src/core/filename.js`. After changing those, run `npm run build:cores` and `npm run check:parity` in `../to-md-mcp`.
- **MCP RPC (`17391`)**: `export_url`, `export_active_tab`, `get_active_tab_info` (`src/background/mcp-bridge.js`).

## Commands

```bash
npm run lint                  # ESLint (including layer boundary checks)
npm run build                 # Chrome/Edge production build -> dist/
npm run build:firefox         # Firefox build -> dist-firefox/
npm run verify:dist:chrome    # Verify Chrome manifest, permissions & assets
npm run verify:dist:firefox   # Verify Firefox manifest, permissions & assets
npm test                      # Jest unit/integration suite
npm run check:keys            # Verify no literal API keys or tokens
```
