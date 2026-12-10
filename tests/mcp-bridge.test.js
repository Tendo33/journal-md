/**
 * @jest-environment node
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_MCP_PORT,
  buildLoopbackWsUrl,
  buildMcpClientConfig,
  generateMcpToken,
  normalizeMcpPort,
  normalizeVaultSubdir,
} from '@utils/mcp-protocol';
import { estimateMarkdownStats, formatTokenCount } from '@core/export-options';
import { createMcpBridge, resolveJournalInputUrl } from '@/background/mcp-bridge';
import { FrameParser, OPCODE, encodeClientFrame, encodeServerFrame } from '../mcp/ws-frame.js';
import { createWsBridgeServer } from '../mcp/ws-bridge.js';
import { createMcpServer } from '../mcp/server.js';
import { saveMarkdownToDisk } from '../mcp/file-writer.js';
import { convertJatsXml } from '../mcp/jats-converter.js';
import manifest from '../src/manifest.json';

const SAMPLE_JATS = `<?xml version="1.0" encoding="UTF-8"?>
<article>
  <front>
    <journal-meta><journal-title-group><journal-title>Test Genetics Journal</journal-title></journal-title-group></journal-meta>
    <article-meta>
      <article-id pub-id-type="doi">10.1186/s12711-026-00099-1</article-id>
      <article-id pub-id-type="pmcid">PMC9990001</article-id>
      <title-group><article-title>Offline JATS Conversion Test</article-title></title-group>
      <contrib-group>
        <contrib contrib-type="author"><name><surname>Lin</surname><given-names>Wei</given-names></name></contrib>
      </contrib-group>
      <pub-date pub-type="epub"><year>2026</year></pub-date>
      <abstract><p>Heritability estimate <inline-formula><tex-math>$h^2 = 0.42$</tex-math></inline-formula>.</p></abstract>
    </article-meta>
  </front>
  <body>
    <sec><title>Methods</title><p>Linear mixed model analysis.</p></sec>
  </body>
</article>`;

describe('MCP protocol & zero-permission security guarantees', () => {
  test('validates ports, builds strictly loopback ws://127.0.0.1 URLs, and generates 32-hex tokens', () => {
    expect(DEFAULT_MCP_PORT).toBe(17391);
    expect(normalizeMcpPort('')).toEqual({ port: 17391, error: '' });
    expect(normalizeMcpPort('18001')).toEqual({ port: 18001, error: '' });
    expect(normalizeMcpPort('80').error).toBe('range');
    expect(normalizeMcpPort('abc').error).toBe('invalid');
    expect(buildLoopbackWsUrl(18001)).toBe('ws://127.0.0.1:18001');

    const token = generateMcpToken();
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    const cfg = JSON.parse(buildMcpClientConfig({ port: 18001, token }));
    expect(cfg.mcpServers['journal-md'].env).toEqual({
      JOURNAL_MD_PORT: '18001',
      JOURNAL_MD_TOKEN: token,
    });
  });

  test('manifest declares ZERO new browser permissions or loopback host_permissions', () => {
    expect(manifest.permissions).not.toContain('nativeMessaging');
    expect(manifest.permissions).not.toContain('tabs');
    for (const h of manifest.host_permissions) {
      expect(h).not.toMatch(/localhost|127\.0\.0\.1/);
    }
  });
});

describe('RFC 6455 WebSocket framing', () => {
  test('parses small, 16-bit, 64-bit, masked, and control frames', () => {
    const parser = new FrameParser();
    const small = 'hello journal';
    const medium = 'm'.repeat(512);
    const large = 'L'.repeat(70000);
    const combined = Buffer.concat([
      encodeClientFrame(OPCODE.TEXT, small),
      encodeClientFrame(OPCODE.TEXT, medium),
      encodeClientFrame(OPCODE.TEXT, large),
      encodeServerFrame(OPCODE.PING, 'hb'),
    ]);
    const frames = parser.push(combined);
    expect(frames).toHaveLength(4);
    expect(frames[0].payload.toString('utf8')).toBe(small);
    expect(frames[1].payload.toString('utf8')).toBe(medium);
    expect(frames[2].payload.toString('utf8')).toBe(large);
    expect(frames[3].opcode).toBe(OPCODE.PING);
  });
});

describe('Offline JATS XML converter', () => {
  test('converts JATS XML to Obsidian Markdown using native parser & renderer', () => {
    const converted = convertJatsXml({
      xml: SAMPLE_JATS,
      pmcid: 'PMC9990001',
      url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9990001/',
      frontMatterStyle: 'obsidian',
      customTags: 'mcp-test',
      filenameTemplate: '{year}-{author}-{title}',
    });
    expect(converted.title).toBe('Offline JATS Conversion Test');
    expect(converted.doi).toBe('10.1186/s12711-026-00099-1');
    expect(converted.filename).toBe('2026-Wei Lin-Offline JATS Conversion Test.md');
    expect(converted.content).toContain('source: "journal"');
    expect(converted.content).toContain('  - "mcp-test"');
    expect(converted.content).toContain('$h^2 = 0.42$');
    expect(converted.content).toContain('## Methods\n\nLinear mixed model analysis.');
  });
});

describe('Safe local file writer & End-to-End loopback MCP Bridge', () => {
  let tmpDir;
  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'journal-md-mcp-test-'));
  });
  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  test('writes Markdown + uncompressed images safely without path traversal', async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const saved1 = await saveMarkdownToDisk({
      outputDir: tmpDir,
      filename: '../../escape_attempt.md',
      content: '# Paper\n\n![fig](images/fig1.png)\n',
      images: [{ filename: '../fig1.png', base64: pngBytes.toString('base64') }],
      imageDir: 'images',
      overwrite: true,
    });
    expect(path.dirname(saved1.markdownPath)).toBe(tmpDir);
    expect(path.basename(saved1.markdownPath)).toBe('escape_attempt.md');
    expect(saved1.savedImages).toHaveLength(1);
    expect(path.dirname(saved1.savedImages[0])).toBe(path.join(tmpDir, 'images'));
    expect(await fs.readFile(saved1.savedImages[0])).toEqual(pngBytes);

    const saved2 = await saveMarkdownToDisk({
      outputDir: tmpDir,
      filename: 'escape_attempt.md',
      content: '# Second\n',
      overwrite: false,
    });
    expect(path.basename(saved2.markdownPath)).toBe('escape_attempt_1.md');
  });

  test('end-to-end: MCP JSON-RPC Server <-> Loopback WS Bridge <-> Extension Bridge', async () => {
    const token = generateMcpToken();
    const wsServer = createWsBridgeServer({ port: 0, token, requestTimeoutMs: 5000 });
    const addr = await wsServer.start();
    expect(addr.host).toBe('127.0.0.1');

    const openedTabs = [];
    const closedTabs = [];
    const pngBase64 = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');

    const fakeTabs = {
      query: async (q) => {
        if (q.active) {
          return [{ id: 101, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/', title: 'Active PMC Paper' }];
        }
        return [];
      },
      sendMessage: async (_tabId, msg) => {
        if (msg.type === 'JMD_EXPORT') {
          return {
            ok: true,
            filename: 'PMC_Test_Paper (2026).md',
            route: 'jats-europepmc',
            abstractOnly: false,
            notices: [],
            meta: {
              title: 'PMC Test Paper',
              authors: [{ name: 'Wei Lin' }],
              journal: 'Nature Genetics',
              year: 2026,
              doi: '10.1038/s41588-026-00001-1',
              pmcid: 'PMC7095418',
            },
            markdown: '---\ntitle: PMC Test Paper\n---\n\n# PMC Test Paper\n\n![Fig 1](images/fig1.png)\n',
            images: msg.downloadImages ? [{ filename: 'fig1.png', base64: pngBase64 }] : [],
            keptImages: msg.downloadImages ? 1 : 0,
            failedImages: 0,
          };
        }
        return { ok: false };
      },
      remove: async (id) => { closedTabs.push(id); },
    };

    const extBridge = createMcpBridge({
      logger: { warn() {} },
      tabs: fakeTabs,
      storage: { local: { get: async () => ({ mcpEnabled: true, mcpPort: addr.port, mcpToken: token }) } },
      runtime: { getManifest: () => ({ version: '1.3.2' }) },
      openAndWaitFn: async (props) => { openedTabs.push(props); return { id: 202, timedOut: false }; },
      WebSocketImpl: globalThis.WebSocket,
      heartbeatMs: 60000,
    });

    try {
      await extBridge.start();

      const deadline = Date.now() + 3000;
      while ((!wsServer.isConnected() || extBridge.getStatus().state !== 'connected') && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 20));
      }
      expect(wsServer.isConnected()).toBe(true);
      expect(extBridge.getStatus().state).toBe('connected');

      const mcp = createMcpServer({ bridge: wsServer });

      // initialize & tools/list
      const initRes = await mcp.handleJsonRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
      expect(initRes.result.serverInfo.name).toBe('journal-md-mcp');

      const listRes = await mcp.handleJsonRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
      expect(listRes.result.tools.map((t) => t.name)).toEqual([
        'journal_save_article',
        'journal_read_article',
        'journal_save_active_tab',
        'journal_convert_jats',
        'journal_batch_save',
        'journal_bridge_status',
      ]);

      const statusRes = await mcp.handleJsonRpc({
        jsonrpc: '2.0',
        id: 21,
        method: 'tools/call',
        params: { name: 'journal_bridge_status', arguments: {} },
      });
      const stJson = JSON.parse(statusRes.result.content[0].text);
      expect(stJson.connected).toBe(true);
      expect(stJson.service).toBe('journal-md-mcp-bridge');

      // journal_save_article (opens temp tab, writes .md + uncompressed image, closes temp tab)
      const saveRes = await mcp.handleJsonRpc({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'journal_save_article',
          arguments: {
            url: 'https://www.nature.com/articles/s41588-026-00001-1',
            output_dir: path.join(tmpDir, 'papers'),
            download_images: true,
          },
        },
      });
      expect(saveRes.result.isError).toBeUndefined();
      const summary = JSON.parse(saveRes.result.content[0].text);
      expect(summary.saved).toBe(true);
      expect(summary.saved_images).toBe(1);
      expect(openedTabs).toHaveLength(1);
      expect(closedTabs).toEqual([202]);
      expect(await fs.readFile(summary.markdown_path, 'utf8')).toContain('# PMC Test Paper');

      // journal_read_article (returns Markdown directly)
      const readRes = await mcp.handleJsonRpc({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'journal_read_article',
          arguments: { url: 'https://www.nature.com/articles/s41588-026-00001-1' },
        },
      });
      expect(readRes.result.isError).toBeUndefined();
      expect(readRes.result.content[0].text).toContain('# PMC Test Paper');

      // journal_save_active_tab (read-only mode)
      const activeRes = await mcp.handleJsonRpc({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'journal_save_active_tab', arguments: {} },
      });
      expect(activeRes.result.isError).toBeUndefined();
      expect(activeRes.result.content[0].text).toContain('PMC Test Paper');

      // journal_convert_jats (offline + write to disk)
      const jatsRes = await mcp.handleJsonRpc({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: {
          name: 'journal_convert_jats',
          arguments: {
            xml: SAMPLE_JATS,
            output_dir: path.join(tmpDir, 'jats-out'),
            front_matter_style: 'obsidian',
          },
        },
      });
      expect(jatsRes.result.isError).toBeUndefined();
      const jatsSummary = JSON.parse(jatsRes.result.content[0].text);
      expect(jatsSummary.saved).toBe(true);
      expect(await fs.readFile(jatsSummary.markdown_path, 'utf8')).toContain('source: "journal"');

      // journal_batch_save (bounded concurrency + per-item error isolation)
      const batchRes = await mcp.handleJsonRpc({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: {
          name: 'journal_batch_save',
          arguments: {
            articles: ['https://www.nature.com/articles/s41588-026-00001-1', 'https://example.com/nope'],
            output_dir: path.join(tmpDir, 'batch'),
          },
        },
      });
      const batchSummary = JSON.parse(batchRes.result.content[0].text);
      expect(batchSummary.total).toBe(2);
      expect(batchSummary.succeeded).toBe(1);
      expect(batchSummary.failed).toBe(1);
      expect(batchSummary.total_estimated_tokens).toBeGreaterThan(0);
    } finally {
      extBridge.stop();
      await wsServer.stop();
    }
  });

  test('Direct Vault Save via WS bridge writes Markdown + images and blocks path traversal', async () => {
    const token = generateMcpToken();
    const vaultRoot = path.join(tmpDir, 'MyObsidianVault');
    const wsServer = createWsBridgeServer({ port: 0, token, vaultDir: vaultRoot, requestTimeoutMs: 5000 });
    const addr = await wsServer.start();
    const pngBase64 = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');

    const extBridge = createMcpBridge({
      logger: { warn() {} },
      storage: { local: { get: async () => ({ mcpEnabled: true, mcpPort: addr.port, mcpToken: token }) } },
      runtime: { getManifest: () => ({ version: '1.3.2' }) },
      WebSocketImpl: globalThis.WebSocket,
      heartbeatMs: 60000,
    });

    try {
      await extBridge.start();
      const deadline = Date.now() + 3000;
      while ((!wsServer.isConnected() || extBridge.getStatus().state !== 'connected') && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 20));
      }
      expect(extBridge.getStatus().vaultEnabled).toBe(true);
      expect(extBridge.getStatus().vaultDirName).toBe('MyObsidianVault');

      const saved = await extBridge.saveToVault({
        filename: '2026-Lin-Genetics.md',
        content: '# Genetics Paper\n\n![Fig](images/fig1.png)\n',
        images: [{ filename: 'fig1.png', base64: pngBase64 }],
        subdir: '../../Papers/Nature',
      });
      expect(saved.vaultDirName).toBe('MyObsidianVault');
      expect(saved.savedImages).toBe(1);
      expect(saved.markdownPath.startsWith(vaultRoot + path.sep)).toBe(true);
      expect(saved.relativePath).toBe(path.join('Papers', 'Nature', '2026-Lin-Genetics.md'));
      expect(await fs.readFile(saved.markdownPath, 'utf8')).toContain('# Genetics Paper');
      expect(await fs.readFile(path.join(path.dirname(saved.markdownPath), 'images', 'fig1.png'))).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    } finally {
      extBridge.stop();
      await wsServer.stop();
    }
  });

  test('resolves bare PMCID / PMID / OA DOI inputs, validates vault subdir, and estimates tokens', async () => {
    expect(await resolveJournalInputUrl('PMC7095418')).toBe('https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/');
    expect(await resolveJournalInputUrl('PMID:32284562')).toBe('https://pubmed.ncbi.nlm.nih.gov/32284562/');
    expect(await resolveJournalInputUrl('10.1038/s41586-020-2649-2', async () => ({ ok: true, pmcid: 'PMC7095418' })))
      .toBe('https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/');
    expect(normalizeVaultSubdir('Papers/Journal')).toEqual({ subdir: 'Papers/Journal', error: '' });
    expect(normalizeVaultSubdir('../oops').error).toBe('traversal');
    expect(formatTokenCount(estimateMarkdownStats('CRISPR gene editing 论文正文').estimatedTokens)).toMatch(/^~\d+ tokens$/);

    let listenerCount = 0;
    const dedupBridge = createMcpBridge({
      logger: { warn() {} },
      storage: {
        local: { get: async () => ({ mcpEnabled: false }) },
        onChanged: { addListener: () => { listenerCount += 1; } },
      },
    });
    await dedupBridge.start();
    await dedupBridge.start();
    expect(listenerCount).toBe(1);
    dedupBridge.stop();
  });
});
