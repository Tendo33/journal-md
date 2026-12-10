/**
 * Journal-MD Model Context Protocol (MCP) Server
 *
 * Implements JSON-RPC 2.0 over stdio (MCP spec 2024-11-05) so Claude Code,
 * Cursor, Claude Desktop, and other AI agents can directly read and save
 * academic journal articles via the local browser extension bridge or convert
 * JATS XML offline.
 */

import { saveMarkdownToDisk } from './file-writer.js';
import { convertJatsXml } from './jats-converter.js';
import { estimateMarkdownStats } from '../src/core/export-options.js';

export const MCP_SPEC_VERSION = '2024-11-05';
export const SERVER_INFO = Object.freeze({
  name: 'journal-md-mcp',
  version: '1.4.0',
});

export const MCP_TOOLS = [
  {
    name: 'journal_save_article',
    description: 'Fetch a supported academic journal article URL (PMC, Europe PMC, PubMed, Springer/BMC, Nature, Frontiers, MDPI, PLOS, eLife, Wiley, Cell Press, Oxford Academic, Taylor & Francis, ScienceDirect) through the Journal-MD browser extension and save it as Markdown (with optional uncompressed local images) to output_dir.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Supported journal article URL, PMCID (e.g. PMC7095418), PMID (e.g. PMID:32284562), or OA DOI (e.g. 10.1038/...)' },
        output_dir: { type: 'string', description: 'Local directory where the .md file (and optional images folder) will be written' },
        download_images: { type: 'boolean', description: 'Download article figures into an uncompressed local images/ folder alongside the Markdown file (default: false)' },
        image_dir: { type: 'string', description: 'Subfolder name for downloaded images (default: images)' },
        allow_abstract: { type: 'boolean', description: 'Export metadata & abstract even if only the abstract is available (default: false)' },
        filename_template: { type: 'string', description: 'Optional filename template using {title}, {year}, {journal}, {author}, {firstAuthor}, {doi}, {pmid}, {pmcid}, {date}' },
        front_matter_style: { type: 'string', enum: ['standard', 'obsidian'], description: 'YAML Front Matter preset: standard or obsidian' },
        custom_tags: { type: 'string', description: 'Optional comma-separated YAML tags' },
        append_bibtex: { type: 'boolean', description: 'Append a ## BibTeX citation block at the end of Markdown (default: false)' },
        overwrite: { type: 'boolean', description: 'Overwrite existing file if present (default: true)' },
      },
      required: ['url', 'output_dir'],
    },
  },
  {
    name: 'journal_read_article',
    description: 'Fetch a supported journal article URL through the Journal-MD browser extension and return its Markdown content (with YAML Front Matter, TeX equations, tables, and references) directly to the agent without writing to disk.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Supported journal article URL, PMCID, PMID, or OA DOI to read' },
        allow_abstract: { type: 'boolean', description: 'Return abstract-only Markdown if full text is unavailable (default: false)' },
        front_matter_style: { type: 'string', enum: ['standard', 'obsidian'], description: 'YAML Front Matter preset' },
        custom_tags: { type: 'string', description: 'Optional comma-separated YAML tags' },
        append_bibtex: { type: 'boolean', description: 'Append a ## BibTeX citation block at the end of Markdown (default: false)' },
      },
      required: ['url'],
    },
  },
  {
    name: 'journal_save_active_tab',
    description: 'Export the academic journal article currently open in the user\'s active browser tab. If output_dir is provided, writes the Markdown (and optional images) to disk; otherwise returns the Markdown content directly.',
    inputSchema: {
      type: 'object',
      properties: {
        output_dir: { type: 'string', description: 'Optional local directory to save the exported Markdown file' },
        download_images: { type: 'boolean', description: 'Download images locally when saving to output_dir (default: false)' },
        image_dir: { type: 'string', description: 'Subfolder name for images (default: images)' },
        allow_abstract: { type: 'boolean', description: 'Export abstract if full text is unavailable (default: false)' },
        filename_template: { type: 'string', description: 'Optional filename template' },
        front_matter_style: { type: 'string', enum: ['standard', 'obsidian'], description: 'YAML Front Matter preset' },
        custom_tags: { type: 'string', description: 'Optional comma-separated YAML tags' },
        append_bibtex: { type: 'boolean', description: 'Append a ## BibTeX citation block at the end of Markdown (default: false)' },
        overwrite: { type: 'boolean', description: 'Overwrite existing file if present (default: true)' },
      },
    },
  },
  {
    name: 'journal_convert_jats',
    description: 'Convert JATS XML (e.g. from Europe PMC / PMC / Frontiers) into clean Markdown offline using Journal-MD\'s native JATS parser and Markdown renderer (TeX equations, GFM tables, figure captions, references, YAML Front Matter). Works even without the browser extension connected. Optionally writes to output_dir.',
    inputSchema: {
      type: 'object',
      properties: {
        xml: { type: 'string', description: 'Raw JATS XML document string (<article>...</article>)' },
        pmcid: { type: 'string', description: 'Optional PMCID hint for resolving relative PMC figure/supplementary URLs (e.g. PMC7095418)' },
        url: { type: 'string', description: 'Optional source article URL for YAML Front Matter' },
        include_images: { type: 'boolean', description: 'Include figure image links in output (default: true)' },
        output_dir: { type: 'string', description: 'Optional local directory to save the converted Markdown file' },
        filename_template: { type: 'string', description: 'Optional filename template' },
        front_matter_style: { type: 'string', enum: ['standard', 'obsidian'], description: 'YAML Front Matter preset' },
        custom_tags: { type: 'string', description: 'Optional comma-separated YAML tags' },
        append_bibtex: { type: 'boolean', description: 'Append a ## BibTeX citation block at the end of Markdown (default: false)' },
        overwrite: { type: 'boolean', description: 'Overwrite existing file if present (default: true)' },
      },
      required: ['xml'],
    },
  },
  {
    name: 'journal_batch_save',
    description: 'Fetch and save multiple journal articles (URLs, PMCIDs, PMIDs, or OA DOIs) to output_dir with bounded concurrency and per-article error isolation.',
    inputSchema: {
      type: 'object',
      properties: {
        articles: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of journal article URLs, PMCIDs (PMC7095418), PMIDs (PMID:32284562), or OA DOIs (max 25 per call)',
        },
        output_dir: { type: 'string', description: 'Local directory where the .md files (and optional images) will be written' },
        concurrency: { type: 'integer', description: 'Parallel exports (1-4, default: 2)' },
        download_images: { type: 'boolean', description: 'Download figures into local images/ folder (default: false)' },
        image_dir: { type: 'string', description: 'Subfolder name for images (default: images)' },
        allow_abstract: { type: 'boolean', description: 'Save abstract-only Markdown if full text is unavailable (default: false)' },
        filename_template: { type: 'string', description: 'Optional filename template' },
        front_matter_style: { type: 'string', enum: ['standard', 'obsidian'], description: 'YAML Front Matter preset' },
        custom_tags: { type: 'string', description: 'Optional comma-separated YAML tags' },
        append_bibtex: { type: 'boolean', description: 'Append a ## BibTeX citation block at the end of Markdown (default: false)' },
        overwrite: { type: 'boolean', description: 'Overwrite existing files if present (default: true)' },
      },
      required: ['articles', 'output_dir'],
    },
  },
  {
    name: 'journal_bridge_status',
    description: 'Inspect the local Journal-MD browser extension bridge connection status, extension version, capabilities, and Direct Vault Save state.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

function extractBridgeOptions(args = {}) {
  const options = {};
  if (args.filename_template) options.filenameTemplate = args.filename_template;
  if (args.front_matter_style) options.frontMatterStyle = args.front_matter_style;
  if (args.custom_tags != null) options.customTags = args.custom_tags;
  if (args.append_bibtex != null) options.appendBibtex = Boolean(args.append_bibtex);
  return options;
}

/**
 * Create an MCP JSON-RPC request handler wired to a WebSocket bridge instance.
 */
export function createMcpServer({ bridge }) {
  async function executeTool(name, args = {}) {
    if (name === 'journal_save_article') {
      const exported = await bridge.call('export_url', {
        url: args.url,
        downloadImages: Boolean(args.download_images),
        allowAbstract: Boolean(args.allow_abstract),
        options: extractBridgeOptions(args),
      });
      const saved = await saveMarkdownToDisk({
        outputDir: args.output_dir,
        filename: exported.filename,
        content: exported.content,
        images: exported.images || [],
        imageDir: args.image_dir || exported.imageDir || 'images',
        overwrite: args.overwrite !== false,
      });
      const stats = estimateMarkdownStats(exported.content);
      const summary = {
        saved: true,
        markdown_path: saved.markdownPath,
        image_dir_path: saved.imageDirPath,
        saved_images: saved.savedImages.length,
        failed_images: exported.failedImages || 0,
        kept_images: exported.keptImages || 0,
        title: exported.title,
        authors: exported.authors || [],
        journal: exported.journal || '',
        year: exported.year || null,
        doi: exported.doi || '',
        pmcid: exported.pmcid || '',
        route: exported.route || '',
        url: exported.url,
        characters: exported.content.length,
        estimated_tokens: stats.estimatedTokens,
        reading_minutes: stats.readingMinutes,
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
      };
    }

    if (name === 'journal_read_article') {
      const exported = await bridge.call('export_url', {
        url: args.url,
        downloadImages: false,
        allowAbstract: Boolean(args.allow_abstract),
        options: extractBridgeOptions(args),
      });
      return {
        content: [{ type: 'text', text: exported.content }],
      };
    }

    if (name === 'journal_save_active_tab') {
      const wantSave = Boolean(args.output_dir);
      const exported = await bridge.call('export_active_tab', {
        downloadImages: wantSave && Boolean(args.download_images),
        allowAbstract: Boolean(args.allow_abstract),
        options: extractBridgeOptions(args),
      });
      if (wantSave) {
        const saved = await saveMarkdownToDisk({
          outputDir: args.output_dir,
          filename: exported.filename,
          content: exported.content,
          images: exported.images || [],
          imageDir: args.image_dir || exported.imageDir || 'images',
          overwrite: args.overwrite !== false,
        });
        const stats = estimateMarkdownStats(exported.content);
        const summary = {
          saved: true,
          markdown_path: saved.markdownPath,
          image_dir_path: saved.imageDirPath,
          saved_images: saved.savedImages.length,
          title: exported.title,
          authors: exported.authors || [],
          journal: exported.journal || '',
          year: exported.year || null,
          doi: exported.doi || '',
          pmcid: exported.pmcid || '',
          route: exported.route || '',
          url: exported.url,
          characters: exported.content.length,
          estimated_tokens: stats.estimatedTokens,
          reading_minutes: stats.readingMinutes,
        };
        return {
          content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
        };
      }
      return {
        content: [{ type: 'text', text: exported.content }],
      };
    }

    if (name === 'journal_convert_jats') {
      const converted = convertJatsXml({
        xml: args.xml,
        pmcid: args.pmcid,
        url: args.url,
        includeImages: args.include_images !== false,
        frontMatterStyle: args.front_matter_style,
        customTags: args.custom_tags,
        filenameTemplate: args.filename_template,
      });
      if (args.output_dir) {
        const saved = await saveMarkdownToDisk({
          outputDir: args.output_dir,
          filename: converted.filename,
          content: converted.content,
          overwrite: args.overwrite !== false,
        });
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              saved: true,
              markdown_path: saved.markdownPath,
              title: converted.title,
              authors: converted.authors,
              journal: converted.journal,
              year: converted.year,
              doi: converted.doi,
              pmcid: converted.pmcid,
              characters: converted.content.length,
              estimated_tokens: saved.estimatedTokens,
              reading_minutes: saved.readingMinutes,
            }, null, 2),
          }],
        };
      }
      return {
        content: [{ type: 'text', text: converted.content }],
      };
    }

    if (name === 'journal_batch_save') {
      const list = Array.isArray(args.articles) ? args.articles.filter(Boolean).slice(0, 25) : [];
      if (!list.length) throw new Error('articles must be a non-empty array of URLs, PMCIDs, PMIDs, or DOIs');
      if (!args.output_dir) throw new Error('output_dir is required');
      const concurrency = Math.max(1, Math.min(4, Number(args.concurrency) || 2));
      const bridgeOpts = extractBridgeOptions(args);
      const results = new Array(list.length);
      let cursor = 0;

      const worker = async () => {
        while (cursor < list.length) {
          const idx = cursor++;
          const article = String(list[idx]);
          try {
            const exported = await bridge.call('export_url', {
              url: article,
              downloadImages: Boolean(args.download_images),
              allowAbstract: Boolean(args.allow_abstract),
              options: bridgeOpts,
            });
            const saved = await saveMarkdownToDisk({
              outputDir: args.output_dir,
              filename: exported.filename,
              content: exported.content,
              images: exported.images || [],
              imageDir: args.image_dir || exported.imageDir || 'images',
              overwrite: args.overwrite !== false,
            });
            results[idx] = {
              article,
              ok: true,
              markdown_path: saved.markdownPath,
              saved_images: saved.savedImages.length,
              title: exported.title,
              doi: exported.doi || '',
              pmcid: exported.pmcid || '',
              route: exported.route || '',
              characters: exported.content.length,
              estimated_tokens: saved.estimatedTokens,
              reading_minutes: saved.readingMinutes,
            };
          } catch (err) {
            results[idx] = {
              article,
              ok: false,
              error: err?.message || String(err),
            };
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, worker));
      const succeeded = results.filter((r) => r.ok);
      const failed = results.filter((r) => !r.ok);
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            total: list.length,
            succeeded: succeeded.length,
            failed: failed.length,
            total_estimated_tokens: succeeded.reduce((acc, r) => acc + (r.estimated_tokens || 0), 0),
            results,
          }, null, 2),
        }],
      };
    }

    if (name === 'journal_bridge_status') {
      const status = typeof bridge.getStatus === 'function'
        ? bridge.getStatus()
        : {
          service: 'journal-md-mcp-bridge',
          connected: typeof bridge.isConnected === 'function' ? bridge.isConnected() : false,
          address: typeof bridge.getAddress === 'function' ? bridge.getAddress() : null,
          extension: typeof bridge.getExtensionInfo === 'function' ? bridge.getExtensionInfo() : null,
        };
      return {
        content: [{ type: 'text', text: JSON.stringify(status, null, 2) }],
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  }

  /**
   * Handle a single JSON-RPC 2.0 request object.
   * Returns a response object, or null for notifications.
   * @param {object} request
   * @returns {Promise<object|null>}
   */
  async function handleJsonRpc(request) {
    if (!request || typeof request !== 'object') {
      return {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid Request' },
      };
    }
    const { id, method, params } = request;
    const isNotification = id === undefined;

    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: MCP_SPEC_VERSION,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
          },
        };
      }

      if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
        return null;
      }

      if (method === 'ping') {
        return { jsonrpc: '2.0', id, result: {} };
      }

      if (method === 'tools/list') {
        return {
          jsonrpc: '2.0',
          id,
          result: { tools: MCP_TOOLS },
        };
      }

      if (method === 'tools/call') {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};
        try {
          const result = await executeTool(toolName, toolArgs);
          return { jsonrpc: '2.0', id, result };
        } catch (toolErr) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: toolErr?.message || String(toolErr) }],
            },
          };
        }
      }

      if (isNotification) return null;
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
    } catch (err) {
      if (isNotification) return null;
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err?.message || 'Internal error' },
      };
    }
  }

  /**
   * Attach newline-delimited JSON-RPC transport to readable/writable streams (stdio).
   */
  function attachStdio(input = process.stdin, output = process.stdout) {
    let buffer = '';
    const safeWrite = (obj) => {
      try {
        output.write(JSON.stringify(obj) + '\n');
      } catch { /* ignore broken pipe */ }
    };
    const processLine = (raw) => {
      const line = raw.trim();
      if (!line) return;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        safeWrite({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error' },
        });
        return;
      }
      handleJsonRpc(parsed)
        .then((response) => {
          if (response) safeWrite(response);
        })
        .catch(() => { /* never crash stdio loop */ });
    };
    input.setEncoding('utf8');
    input.on('data', (chunk) => {
      buffer += chunk;
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const raw = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        processLine(raw);
      }
    });
    input.on('end', () => {
      if (buffer.trim()) {
        const tail = buffer;
        buffer = '';
        processLine(tail);
      }
    });
  }

  return {
    handleJsonRpc,
    executeTool,
    attachStdio,
  };
}
