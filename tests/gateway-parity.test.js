/** @jest-environment jsdom */
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { exportArticle } from '@core/export/pipeline';

// The baseline is what to-md-mcp produces offline with its own XML parser; skipped when that repository is not
// checked out next to this one.
const GATEWAY = path.resolve(__dirname, '../../to-md-mcp/tests/fixtures/papers');
const suite = fs.existsSync(GATEWAY) ? describe : describe.skip;

suite('same Markdown as the to-md-mcp offline gateway', () => {
  test.each(['PMC4302049', 'PMC7095418', 'PMC8371605'])('%s', async (pmcid) => {
    const xml = gunzipSync(fs.readFileSync(path.join(GATEWAY, `${pmcid}.xml.gz`))).toString('utf8');
    const { markdown } = await exportArticle({
      doc: new DOMParser().parseFromString('<main><h1>Article</h1></main>', 'text/html'),
      url: `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`,
      settings: {},
      fetchJats: async () => ({ ok: true, xml }),
    });
    expect(markdown.replace(/^exported: .*$/m, 'exported:')).toBe(fs.readFileSync(path.join(GATEWAY, `${pmcid}.md`), 'utf8'));
  });
});
