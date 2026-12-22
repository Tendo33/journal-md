import fs from 'fs';
import path from 'path';
import { exportArticle } from '@core/export/pipeline';
import { planAssets, restoreRemoteImages } from '@core/export/zip-plan';
import { collectArticleImages } from '@/content/article-images';
import { base64FromBytes, bytesFromBase64 } from '@/utils/base64';
import { downloadZip } from '@/background/download';
import { assetAllowed, fetchAsset } from '@/background/fetch-asset';

const html = (name) => new DOMParser().parseFromString(fs.readFileSync(path.join(__dirname, 'fixtures/html', name), 'utf8'), 'text/html');
const NOW = new Date(Date.UTC(2026, 9, 30, 2, 0));

describe('ZIP plan', () => {
  test('eLife export: image links point into images/, one entry per remote image', async () => {
    const r = await exportArticle({ doc: html('elife-09560.html'), url: 'https://elifesciences.org/articles/09560', fetchJats: async () => ({ ok: false }), settings: { preferJats: false }, now: NOW, format: 'zip' });
    expect(r.assets.length).toBe(4);
    expect(r.assets[0]).toEqual({ url: 'https://iiif.elifesciences.org/lax/09560%2Felife-09560-fig1-v1.tif/full/617,/0/default.jpg', path: 'images/01-elife-09560-fig1-v1.jpg', alts: [] });
    expect(r.markdown).toContain('![Figure 1 Dinaledi skeletal specimens.](images/01-elife-09560-fig1-v1.jpg)');
    expect(r.markdown).not.toContain('iiif.elifesciences.org');
    expect(new Set(r.assets.map((a) => a.path)).size).toBe(r.assets.length);
  });

  test('plain .md export keeps remote links and has no asset list', async () => {
    const r = await exportArticle({ doc: html('elife-09560.html'), url: 'https://elifesciences.org/articles/09560', fetchJats: async () => ({ ok: false }), settings: { preferJats: false }, now: NOW });
    expect(r.assets).toBeUndefined();
    expect(r.markdown).toContain('](https://iiif.elifesciences.org/');
  });

  test('includeImages=false → nothing to pack', async () => {
    const r = await exportArticle({ doc: html('elife-09560.html'), url: 'https://elifesciences.org/articles/09560', fetchJats: async () => ({ ok: false }), settings: { preferJats: false, includeImages: false }, now: NOW, format: 'zip' });
    expect(r.assets).toBeUndefined();
  });

  test('planAssets skips non-http sources; restoreRemoteImages puts failed images back', () => {
    const ir = { abstract: [], sections: [], figures: [{ src: 'https://x.org/a b(1).png', caption: [] }, { src: 'data:image/png;base64,AA', caption: [] }], tables: [], back: {} };
    const plan = planAssets(ir);
    expect([...plan.values()]).toEqual(['images/01-a-b-1.png']);
    expect(restoreRemoteImages('![F](images/01-a-b-1.png)', [{ url: 'https://x.org/a b(1).png', path: 'images/01-a-b-1.png' }])).toBe('![F](https://x.org/a%20b%281%29.png)');
  });
});

describe('collectArticleImages', () => {
  const result = {
    markdown: '# T\n\n![A](images/01-a.jpg)\n\n![B](images/02-b.jpg)\n',
    assets: [{ url: 'https://cors.example/a.jpg', path: 'images/01-a.jpg' }, { url: 'https://media.springernature.com/b.jpg', path: 'images/02-b.jpg' }],
  };

  test('in-page fetch, background fallback, and failures keep their web link', async () => {
    const fetchInPage = jest.fn(async (url) => (url.includes('cors.example') ? new Uint8Array([1, 2, 3]) : null));
    const sendMessage = jest.fn(async () => ({ ok: false, error: 'not_allowed' }));
    const z = await collectArticleImages(result, { fetchInPage, sendMessage });
    expect(z).toMatchObject({ packed: 1, total: 2 });
    expect(sendMessage).toHaveBeenCalledWith({ type: 'JMD_FETCH_ASSET', url: 'https://media.springernature.com/b.jpg' });
    expect(z.collected.map((f) => f.path)).toEqual(['images/01-a.jpg']);
    const md = z.markdown;
    expect(md).toContain('![A](images/01-a.jpg)');
    expect(md).toContain('![B](https://media.springernature.com/b.jpg)');
  });

  test('background copy is used when the page fetch is blocked by CORS', async () => {
    const z = await collectArticleImages(result, { fetchInPage: async () => null, sendMessage: async () => ({ ok: true, base64: base64FromBytes(new Uint8Array([9])) }) });
    expect(z).toMatchObject({ packed: 2, total: 2 });
    expect(Array.from(z.collected[1].bytes)).toEqual([9]);
  });

  test('base64 round trip', () => {
    expect(Array.from(bytesFromBase64(base64FromBytes(new Uint8Array([0, 255, 7]))))).toEqual([0, 255, 7]);
  });

  test('deduplicates identical image URLs during ZIP collection', async () => {
    const dupResult = {
      markdown: '![A](images/01-a.jpg)\n![B](images/02-a.jpg)',
      assets: [
        { url: 'https://cors.example/same.jpg', path: 'images/01-a.jpg' },
        { url: 'https://cors.example/same.jpg', path: 'images/02-a.jpg' },
      ],
    };
    const fetchInPage = jest.fn(async () => new Uint8Array([7, 8, 9]));
    const z = await collectArticleImages(dupResult, { fetchInPage, sendMessage: jest.fn() });
    expect(z).toMatchObject({ packed: 2, total: 2 });
    expect(fetchInPage).toHaveBeenCalledTimes(1);
  });
});

describe('background: ZIP download and asset proxy', () => {
  test('downloadZip uses a data URL in the Chrome SW and keeps the .zip name', async () => {
    const downloads = { download: jest.fn((opts, cb) => cb(3)) };
    await expect(downloadZip({ base64: 'UEsFBg==', filename: '鸡 (2025).zip' }, { downloads, env: {}, runtime: {} })).resolves.toEqual({ ok: true, id: 3 });
    expect(downloads.download.mock.calls[0][0]).toMatchObject({ url: 'data:application/zip;base64,UEsFBg==', filename: '鸡 (2025).zip' });
    await expect(downloadZip({ base64: 'not base64!', filename: 'a.zip' }, { downloads, env: {}, runtime: {} })).resolves.toEqual({ ok: false, error: 'empty' });
  });

  test('asset proxy only for https images on supported hosts', async () => {
    expect(assetAllowed('https://www.frontiersin.org/files/a.jpg')).toBe(true);
    // 可选权限的两个图片主机（授予后才真正取得到）
    expect(assetAllowed('https://media.springernature.com/a.jpg')).toBe(true);
    expect(assetAllowed('https://corpus-prod.f505aadad1e46610c8f8563037eb3c4b.r2.cloudflarestorage.com/x.PNG_L')).toBe(true);
    expect(assetAllowed('https://other-bucket.r2.cloudflarestorage.com/x.png')).toBe(false);
    expect(assetAllowed('https://oup.silverchair-cdn.com/oup/backfile/x.jpeg')).toBe(true);
    expect(assetAllowed('https://static-content.springer.com/a.jpg')).toBe(false);
    expect(assetAllowed('http://www.frontiersin.org/a.jpg')).toBe(false);
    expect(assetAllowed('https://user:pw@www.frontiersin.org/a.jpg')).toBe(false);
    const fetchImpl = jest.fn(async () => ({ ok: true, headers: { get: () => 'text/html' }, arrayBuffer: async () => new ArrayBuffer(4) }));
    await expect(fetchAsset('https://pmc.ncbi.nlm.nih.gov/articles/instance/1/bin/a.jpg', { fetchImpl })).resolves.toEqual({ ok: false, error: 'not_image' });
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ credentials: 'omit' });
    const img = jest.fn(async () => ({ ok: true, headers: { get: () => 'image/png' }, arrayBuffer: async () => new Uint8Array([1, 2]).buffer }));
    await expect(fetchAsset('https://www.frontiersin.org/a.png', { fetchImpl: img })).resolves.toEqual({ ok: true, base64: 'AQI=', type: 'image/png' });
    await expect(fetchAsset('https://evil.example/a.png', { fetchImpl: img })).resolves.toEqual({ ok: false, error: 'not_allowed' });
  });
});

describe('QA JM-M2-01: images on publisher pages come from the publisher, PMC as fallback', () => {
  const XML = fs.readFileSync(path.join(__dirname, 'fixtures/jats/europepmc-PMC4559886-trimmed.xml'), 'utf8');
  const exportElife = (format) => exportArticle({
    doc: html('elife-09560.html'), url: 'https://elifesciences.org/articles/09560', now: NOW, format,
    fetchJats: async () => ({ ok: true, xml: XML }),
    services: { lookupDoi: async () => ({ ok: true, pmcid: 'PMC4559886' }) },
  });

  test('Europe PMC JATS on eLife: figure links use iiif.elifesciences.org, PMC instance URL kept as alternate', async () => {
    const r = await exportElife('zip');
    expect(r.route).toBe('jats-europepmc');
    const fig1 = r.assets.find((a) => /fig1-v1/.test(a.url));
    expect(fig1).toEqual({ url: 'https://iiif.elifesciences.org/lax/09560%2Felife-09560-fig1-v1.tif/full/617,/0/default.jpg', path: expect.stringMatching(/^images\/\d\d-elife-09560-fig1-v1\.jpg$/), alts: ['https://pmc.ncbi.nlm.nih.gov/articles/instance/4559886/bin/elife09560f001.jpg'] });
    // 裁剪后的页面 fixture 里还剩 4 张图，这 4 张都换成了 iiif
    expect(r.assets.filter((a) => a.url.startsWith('https://iiif.elifesciences.org/')).length).toBe(4);
    const md = await exportElife('md');
    expect(md.markdown).toContain('![Figure 1. Dinaledi skeletal specimens.](https://iiif.elifesciences.org/lax/09560%2Felife-09560-fig1-v1.tif/full/617,/0/default.jpg)');
  });

  test('QA sample: PMC instance URLs fail (CORS / PoW page) but iiif works → images are packed', async () => {
    const r = await exportElife('zip');
    const fetchInPage = async (u) => (u.startsWith('https://iiif.elifesciences.org/') ? new Uint8Array([1]) : null);
    const z = await collectArticleImages(r, { fetchInPage, sendMessage: async () => ({ ok: false, error: 'not_image' }) });
    const onIiif = r.assets.filter((a) => a.url.startsWith('https://iiif.')).length;
    expect(z.packed).toBe(onIiif);
    expect(z.failedHosts).toEqual(z.packed === z.total ? [] : ['pmc.ncbi.nlm.nih.gov']);
  });

  test('alternate URL is tried when the first one fails', async () => {
    const result = { markdown: '![A](images/01-a.jpg)', assets: [{ url: 'https://media.springernature.com/a.jpg', path: 'images/01-a.jpg', alts: ['https://pmc.ncbi.nlm.nih.gov/articles/PMC1/bin/a.jpg'] }] };
    const z = await collectArticleImages(result, { fetchInPage: async (u) => (u.includes('pmc') ? new Uint8Array([7]) : null), sendMessage: async () => null });
    expect(z).toMatchObject({ packed: 1, total: 1, failedHosts: [] });
  });

  test('background proxy also accepts the PMC image CDN (it sends CORS *)', () => {
    expect(assetAllowed('https://cdn.ncbi.nlm.nih.gov/pmc/blobs/c7c2/4559886/18e9f983c26c/elife09560f001.jpg')).toBe(true);
  });
});
