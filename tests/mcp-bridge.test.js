/**
 * @jest-environment node
 */
import {
  DEFAULT_MCP_PORT,
  buildLoopbackWsUrl,
  generateMcpToken,
  normalizeMcpPort,
  normalizeVaultSubdir,
} from '@utils/mcp-protocol';
import { estimateMarkdownStats, formatTokenCount } from '@core/export-options';
import { createMcpBridge, resolveJournalInputUrl } from '@/background/mcp-bridge';
import manifest from '../src/manifest.json';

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
  });

  test('manifest declares ZERO new browser permissions or loopback host_permissions', () => {
    expect(manifest.permissions).not.toContain('nativeMessaging');
    expect(manifest.permissions).not.toContain('tabs');
    for (const h of manifest.host_permissions) {
      expect(h).not.toMatch(/localhost|127\.0\.0\.1/);
    }
  });
});

describe('Extension-side bridge requests', () => {
  test('exports the active tab in place, and a URL through a background tab that is closed afterwards', async () => {
    const opened = [];
    const closed = [];
    const sent = [];
    const { handleRpc } = createMcpBridge({
      tabs: {
        query: async (q) => (q.active ? [{ id: 101, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7095418/', title: 'Active' }] : []),
        sendMessage: async (tabId, msg) => {
          sent.push([tabId, msg.type, msg.downloadImages]);
          return {
            ok: true, filename: 'Paper (2026).md', route: 'jats-europepmc', markdown: '# Paper', images: [{ filename: 'fig1.png', base64: 'AA==' }], keptImages: 1,
            meta: { title: 'Paper', authors: [{ name: 'Wei Lin' }], journal: 'Nature Genetics', year: 2026, pmcid: 'PMC7095418' },
          };
        },
        remove: async (id) => { closed.push(id); },
      },
      openAndWaitFn: async (props) => { opened.push(props.url); return { id: 202, timedOut: false }; },
    });

    expect(await handleRpc('export_active_tab', {})).toMatchObject({ filename: 'Paper (2026).md', authors: ['Wei Lin'], content: '# Paper', imageDir: 'images' });
    expect([opened, closed]).toEqual([[], []]);
    const saved = await handleRpc('export_url', { url: 'https://www.nature.com/articles/s41588-026-00001-1', downloadImages: true });
    expect(saved.images).toHaveLength(1);
    expect(sent).toEqual([[101, 'JMD_EXPORT', false], [202, 'JMD_EXPORT', true]]);
    expect([opened, closed]).toEqual([['https://www.nature.com/articles/s41588-026-00001-1'], [202]]);
    await expect(handleRpc('export_url', { url: 'https://example.com/nope' })).rejects.toMatchObject({ reason: 'unsupported' });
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
