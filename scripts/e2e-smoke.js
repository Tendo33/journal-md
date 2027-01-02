#!/usr/bin/env node
/* global document, window */
// 扩展冒烟（有界面的 Chromium，加载 dist/）：所有网络请求都被 route 到 tests/fixtures 或直接中止，不访问真实站点。
// 覆盖：content script 注入、popup（支持 / 不支持页面）、JATS 探测、导出下载、复制、options 即时保存、控制台无报错；
// 1.0.0 新增：出版商页面（Nature、eLife 真实页面 fixture）、页内悬浮按钮（键盘、深色）、ZIP 内容、PDF 解析的 OA 确认（不访问真实后端）。
// 本仓库不依赖 playwright：和 arxiv-md 一样装到仓库外，经 E2E_PLAYWRIGHT_DIR 传进来；CHROME_PATH 可指定浏览器。
//   E2E_PLAYWRIGHT_DIR=/tmp/e2e node scripts/e2e-smoke.js
const path = require('path');
const fs = require('fs');
const os = require('os');

const pwDir = process.env.E2E_PLAYWRIGHT_DIR;
const { chromium } = require(pwDir ? path.join(pwDir, 'node_modules', 'playwright') : 'playwright');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const fixture = (p) => fs.readFileSync(path.join(root, 'tests/fixtures', p), 'utf8');

const PMC_URL = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11000001/';
const PUBMED_URL = 'https://pubmed.ncbi.nlm.nih.gov/31768545/';
const PUBMED_FULL_URL = 'https://pubmed.ncbi.nlm.nih.gov/40000001/';
const NATURE_URL = 'https://www.nature.com/articles/s41586-021-03819-2';
const ELIFE_URL = 'https://elifesciences.org/articles/09560';
// 同一篇 Nature 文章去掉 CC 许可：当作非开放获取（PDF 解析要先确认）
const NATURE_CLOSED_URL = `${NATURE_URL}?e2e=closed`;
// 同一篇文章加一个还没画出来的公式和一张内容在单独网页上的表格：Europe PMC 没有结果时也要存全
const NATURE_TABLE_URL = `${NATURE_URL}?e2e=table`;
const FORMULA_AND_TABLE = `<p>With <span class="mathjax-tex">\\(\\varvec{\\tau }=1\\)</span>.</p><div class="c-article-table" id="table-1"><figure>
  <figcaption class="c-article-table__figcaption"><b>Table 1 Errors</b></figcaption><a data-test="table-link" href="/articles/s41586-021-03819-2/tables/1">Full size table</a></figure></div>`;
// 同一篇文章当成已撤稿；网站说没有的地址
const RETRACTED_URL = `${NATURE_URL}?e2e=retracted`;
const MISSING_URL = 'https://www.nature.com/articles/s41586-021-00009-9';
const TABLE_PAGE = '<main><div class="c-article-table-container"><table><thead><tr><th>Method</th><th>Error</th></tr></thead><tbody><tr><td>PINN</td><td>0.51</td></tr></tbody></table></div></main>';
// PLOS：页面上的公式只有图片，正文用它自己的 XML（后台去取，页面里会被 CORS 拦）
const PLOS_URL = 'https://journals.plos.org/plosmedicine/article?id=10.1371/journal.pmed.0020124';
const PLOS_XML_URL = 'https://journals.plos.org/plosmedicine/article/file?id=10.1371/journal.pmed.0020124&type=manuscript';
const PLOS_XML = `<article xmlns:mml="http://www.w3.org/1998/Math/MathML"><front><article-meta><article-id pub-id-type="doi">10.1371/journal.pmed.0020124</article-id><title-group><article-title>Why Most Published Research Findings Are False</article-title></title-group></article-meta></front>
  <body><sec><title>Modeling</title><p>Let <inline-formula><mml:math><mml:mi>R</mml:mi></mml:math></inline-formula> be the ratio.</p></sec></body></article>`;
// 网站拦下来的人机验证页：地址还是文章的
const CHECK_URL = `${NATURE_URL}?e2e=check`;
// 只有题目和 PDF 的文章：提问时在页面里读 PDF
const PDF_ONLY_URL = `${NATURE_URL}?e2e=pdf-only`;
const PDF_ONLY = `<html><head><title>A letter</title><meta name="citation_title" content="A letter kept as a PDF"><meta name="citation_doi" content="10.1038/e2e-letter"><meta name="citation_journal_title" content="Nature"><meta name="citation_pdf_url" content="${NATURE_URL}.pdf"></head><body><h1>A letter kept as a PDF</h1></body></html>`;
// 摘要页，免费版本是另一家受支持的出版商的 PDF：页面里会被 CORS 拦下，由后台取
const PUBMED_FREE_URL = 'https://pubmed.ncbi.nlm.nih.gov/40000009/';
// 付费页：没有正文，给了机构登录
const LOCKED_URL = 'https://www.nature.com/articles/s41586-021-00001-1';
const SIGN_IN = 'https://wayf.springernature.com/?redirect_uri=e2e';
const LOCKED = `<html><head><title>Paid</title><meta name="access" content="No"><meta name="citation_title" content="A paid article"><meta name="citation_doi" content="10.1038/s41586-021-00001-1"><meta name="citation_pdf_url" content="${LOCKED_URL}.pdf"></head><body><main><h1>A paid article</h1><a href="${SIGN_IN}">Access through your institution</a></main></body></html>`;
// 摘要页，同一篇在 Nature 的标签页里有全文
const PUBMED_NEAR_URL = 'https://pubmed.ncbi.nlm.nih.gov/40000010/';
const FREE_DOI = '10.1038/e2e-free';
const FREE_COPY = JSON.stringify({ is_oa: true, oa_locations: [{ url: `${NATURE_URL}.pdf`, url_for_pdf: `${NATURE_URL}.pdf`, url_for_landing_page: NATURE_URL, host_type: 'publisher', version: 'publishedVersion' }] });
const ELIFE_FULL = fixture('html/elife-09560.html').replace(/…\s*<button class="caption-text__toggle[^>]*>see more<\/button>/g, 'and the caption goes on.');
const ELIFE_FIGURES = `<main><div id="fig1s1" class="asset-viewer-inline asset-viewer-inline--supplement" data-parent-asset-id="fig1"><span class="asset-viewer-inline__header_text__prominent">Figure 1—figure supplement 1</span>
  <figure><img src="https://iiif.elifesciences.org/lax/09560%2Felife-09560-fig1-figsupp1-v1.tif/full/617,/0/default.jpg"><figcaption><p>An extra view.</p></figcaption></figure></div></main>`;
// 网站拦下重新取页面的请求（回一张验证页），但页面上的「see more」点得开
const ELIFE_GUARDED_URL = 'https://elifesciences.org/articles/09561';
const ELIFE_GUARDED = fixture('html/elife-09560.html').replace('</body>', `<script>document.addEventListener('click', ({ target }) => {
  const box = target.closest('.caption-text__toggle') && target.closest('.caption-text__body');
  if (!box) return;
  if (target.matches('.caption-text__toggle--see-more')) { box.short = box.innerHTML; box.innerHTML = '<p>All of it, opened on the page.</p> <button class="caption-text__toggle caption-text__toggle--see-less">see less</button>'; } else box.innerHTML = box.short;
});</script></body>`);
const ROUTES = {
  [PLOS_URL]: { type: 'text/html', body: fixture('html/plos-pmed-0020124.html').replace('</body>', '<a id="downloadXml" href="/plosmedicine/article/file?id=10.1371/journal.pmed.0020124&amp;type=manuscript">XML</a></body>') },
  [PLOS_XML_URL]: { type: 'application/xml', body: PLOS_XML },
  [LOCKED_URL]: { type: 'text/html', body: LOCKED },
  [PUBMED_NEAR_URL]: { type: 'text/html', body: fixture('html/pubmed-abstract-only.html').replace(/31768545/g, '40000010').replaceAll('10.1093/jas/skz370', '10.1038/s41586-021-03819-2') },
  [PDF_ONLY_URL]: { type: 'text/html', body: PDF_ONLY },
  [PUBMED_FREE_URL]: { type: 'text/html', body: fixture('html/pubmed-abstract-only.html').replace(/31768545/g, '40000009').replaceAll('10.1093/jas/skz370', FREE_DOI) },
  [CHECK_URL]: { type: 'text/html', body: '<html><head><title>Just a moment...</title></head><body><h1>Verifying you are human</h1></body></html>' },
  [NATURE_TABLE_URL]: { type: 'text/html', body: fixture('html/nature-alphafold.html').replace('<div class="main-content">', (m) => m + FORMULA_AND_TABLE) },
  [RETRACTED_URL]: { type: 'text/html', body: fixture('html/nature-alphafold.html').replace('<div class="main-content">', (m) => `<p>This article has been <a href="https://doi.org/10.1038/e2e-notice">retracted</a></p>${m}`) },
  [MISSING_URL]: { type: 'text/html', body: '<html><head><title>Page not found</title></head><body><main><h1>Page not found</h1></main></body></html>' },
  [`${NATURE_URL}/tables/1`]: { type: 'text/html', body: TABLE_PAGE },
  [PMC_URL]: { type: 'text/html', body: fixture('html/pmc-article.html') },
  // 摘要页，全文在 Europe PMC：什么都没少，只是来源不同（fixture 里图片公式去掉，否则确实少了东西）
  [PUBMED_FULL_URL]: { type: 'text/html', body: fixture('html/pubmed-with-pmcid.html').replace(/PMC11000001/g, 'PMC11000002') },
  'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11000002/fullTextXML': { type: 'application/xml', body: fixture('jats/europepmc-full.xml').replace(/PMC11000001/g, 'PMC11000002').replace(/<(disp|inline)-formula[^>]*>(?:(?!<\/\1-formula>)[\s\S])*?<\/\1-formula>/g, (m) => (/<mml:math|<tex-math/.test(m) ? m : '')) },
  [PUBMED_URL]: { type: 'text/html', body: fixture('html/pubmed-abstract-only.html') },
  [NATURE_URL]: { type: 'text/html', body: fixture('html/nature-alphafold.html') },
  [ELIFE_URL]: { type: 'text/html', body: fixture('html/elife-09560.html') },
  [ELIFE_GUARDED_URL]: { type: 'text/html', body: ELIFE_GUARDED },
  // 页面脚本截短的长图注和收在主图后面的附图：网站给的 HTML 里图注是全的，附图在 …/figures
  [`${ELIFE_URL}/figures`]: { type: 'text/html', body: ELIFE_FIGURES },
  [NATURE_CLOSED_URL]: { type: 'text/html', body: fixture('html/nature-alphafold.html').replace(/creativecommons\.org/g, 'example.org').replace(/<meta name="dc\.rights"[^>]*>/g, '') },
  'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11000001/fullTextXML': { type: 'application/xml', body: fixture('jats/europepmc-full.xml') },
};
// 1×1 PNG：eLife 的 iiif 图片（真实服务器带 Access-Control-Allow-Origin: *）
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const NO_HITS = JSON.stringify({ hitCount: 0, resultList: { result: [] } });

/** 读 store-only ZIP 里的文件名和内容 */
function unzip(buf) {
  const files = {};
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const size = buf.readUInt32LE(p + 18);
    const nameLen = buf.readUInt16LE(p + 26);
    const name = buf.toString('utf8', p + 30, p + 30 + nameLen);
    files[name] = buf.subarray(p + 30 + nameLen, p + 30 + nameLen + size);
    p += 30 + nameLen + size;
  }
  return files;
}

/** 真的有文字层的 PDF：pages 页，每页 40 行 */
function textPdf(pages) {
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  const kids = [];
  for (let p = 1; p <= pages; p += 1) {
    const lines = Array.from({ length: 40 }, (_, l) => `(Page ${p} line ${l + 1} says that folded paper keeps its shape) Tj T*`).join('\n');
    const text = `BT /F1 10 Tf 72 740 Td 14 TL\n${lines}\nET`;
    objs.push(`<</Length ${text.length}>>stream\n${text}\nendstream`);
    objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents ${objs.length} 0 R>>`);
    kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<</Type/Pages/Count ${pages}/Kids[${kids.join(' ')}]>>`;
  let out = '%PDF-1.4\n';
  const at = objs.map((body, i) => { const start = out.length; out += `${i + 1} 0 obj${body}endobj\n`; return start; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

let failures = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${!cond && detail ? ` — ${detail}` : ''}`);
  if (!cond) failures += 1;
}

async function main() {
  if (!fs.existsSync(path.join(dist, 'manifest.json'))) throw new Error('dist/ missing: run npm run build first');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jmd-e2e-'));
  const downloadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jmd-dl-'));
  const ctx = await chromium.launchPersistentContext(userDir, {
    headless: false,
    executablePath: process.env.CHROME_PATH || undefined,
    acceptDownloads: true,
    downloadsPath: downloadsDir,
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--no-first-run'],
  });
  const consoleErrors = [];
  const external = [];
  const jatsHits = [];
  const searchHits = [];
  const pdfBackendHits = [];
  let imagesHang = false;
  let pdfHangs = false;
  let articlePdf = Buffer.from('%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  await ctx.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('chrome-extension://') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    const hit = url.startsWith(ELIFE_GUARDED_URL) && route.request().resourceType() !== 'document' ? { type: 'text/html', body: '<title>Client Challenge</title>' } : url === ELIFE_URL && route.request().resourceType() !== 'document' ? { type: 'text/html', body: ELIFE_FULL } : ROUTES[url];
    if (url.includes('/fullTextXML')) jatsHits.push(url);
    if (/paddleocr\.aistudio-app\.com|bcebos\.com|mineru\.net|openxlab\.org\.cn/.test(url)) {
      pdfBackendHits.push(url);
      // 模拟的后端（从不访问真实 PaddleOCR / MinerU）：一律回 401，任务以「Token 无效」结束
      return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ code: 401, msg: 'e2e mock: unauthorized' }) });
    }
    if (hit) return route.fulfill({ status: 200, contentType: hit.type, body: hit.body });
    if (url.startsWith('https://www.ebi.ac.uk/europepmc/webservices/rest/search?')) {
      searchHits.push(url);
      return route.fulfill({ status: 200, contentType: 'application/json', body: NO_HITS });
    }
    // 只有摘要时会查免费版本。这里回「没有」，避免打到 Unpaywall / bioRxiv / Elsevier。
    if (url.startsWith('https://api.unpaywall.org/') && decodeURIComponent(url).includes(FREE_DOI)) return route.fulfill({ status: 200, contentType: 'application/json', body: FREE_COPY });
    if (url.startsWith('https://api.unpaywall.org/')) {
      return route.fulfill({ status: 404, contentType: 'application/json', body: '{"HTTP_status_code":404,"error":"e2e mock: not found"}' });
    }
    if (url.startsWith('https://api.biorxiv.org/')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"messages":[{"status":"ok"}],"collection":[]}' });
    }
    if (url.startsWith('https://api.elsevier.com/')) {
      return route.fulfill({ status: 401, contentType: 'application/json', body: '{"service-error":{"status":{"statusCode":"AUTHENTICATION_ERROR"}}}' });
    }
    // PaddleOCR 会先在浏览器里下载文章 PDF。fixture 的 Nature PDF 用一段最小 PDF 顶上。
    if (url.startsWith('https://www.nature.com/articles/') && /\.pdf(?:$|\?)/i.test(url)) {
      if (pdfHangs) return undefined;
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: articlePdf });
    }
    if (url.startsWith('https://iiif.elifesciences.org/') && ['fetch', 'xhr'].includes(route.request().resourceType())) {
      if (imagesHang) return undefined;
      return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG });
    }
    // media.springernature.com 现在是安装时授予的主机权限，后台本可以取到；这里让它以网络错误失败，
    // 验证「图片取不到时照样出 ZIP、保留原网址、给出提示」这条路（e2e 不访问真实 CDN）
    if (url.startsWith('https://media.springernature.com/') && ['fetch', 'xhr'].includes(route.request().resourceType())) {
      return route.abort('failed');
    }
    // 页面自己的图片等资源直接中止；扩展发出的 fetch/xhr 必须全部命中 fixture
    if (['fetch', 'xhr'].includes(route.request().resourceType())) external.push(url);
    return route.abort();
  });

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 10000 });
  const extId = new URL(sw.url()).host;
  check('service worker started', !!extId);

  // 安装后打开引导页
  await new Promise((r) => setTimeout(r, 1000));
  const welcome = ctx.pages().find((p) => p.url().includes('welcome.html'));
  check('welcome page opened on install', welcome);

  const page = await ctx.newPage();
  // fixture 页里的图片被故意中止，忽略「Failed to load resource」
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) consoleErrors.push(`page: ${m.text()}`); });
  await page.goto(PMC_URL);
  await page.waitForTimeout(800);
  const tabId = await sw.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, PMC_URL);

  // popup：把 chrome.tabs.query 指到 fixture 标签页（独立打开的 popup 自己才是活动标签页）
  const popup = await ctx.newPage();
  popup.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`popup: ${m.text()}`); });
  await popup.addInitScript(({ id, url }) => {
    const orig = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = async (q) => (q && q.active ? [{ id, url }] : orig(q));
  }, { id: tabId, url: PMC_URL });
  await popup.setViewportSize({ width: 360, height: 600 });
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.waitForSelector('#save', { timeout: 5000 });
  await popup.waitForTimeout(1000);
  check('popup shows the journal platform', (await popup.textContent('#masthead')).trim() === 'PubMed Central', await popup.textContent('#masthead'));
  check('popup shows PMCID', (await popup.textContent('#facts')).includes('PMC11000001'), await popup.textContent('#facts'));
  check('shortcut hint shows Alt+Shift+J', /Alt\+Shift\+J|⌥⇧J/.test(await popup.textContent('#save')), await popup.textContent('#save'));
  check('M-1: opening the popup sends no request', jatsHits.length === 0 && external.length === 0, jatsHits.concat(external).join(', '));
  const rowBefore = await popup.locator('#save').boundingBox();
  await popup.click('#save');
  await popup.waitForSelector('#outcome.is-good', { timeout: 8000 }).catch(() => {});
  await popup.waitForTimeout(300);
  const status = await popup.textContent('#outcome');
  check('export button saves .md', /(Saved|已保存).*\(2025\)\.md/s.test(status), status);
  check('nothing was lost: the button offers another copy, not another try', /^(再存一份（不覆盖）|Save another copy)$/.test(await popup.textContent('#again')), await popup.textContent('#again'));
  check('the Obsidian option says where the tags go', /开头加 Obsidian 标签|Obsidian tags at top/.test(await popup.textContent('#options')), await popup.textContent('#options'));
  check('MF3: no stale "Converting…" line after export', !/Converting|正在转换/.test(status), status);
  check('M-1: export sends exactly one Europe PMC request', jatsHits.length === 1, jatsHits.join(', '));
  const rowAfter = await popup.locator('#outcome').boundingBox();
  check('the result appears where the button was', rowAfter.y <= rowBefore.y + 1 && rowAfter.y + rowAfter.height >= rowBefore.y + rowBefore.height, JSON.stringify([rowBefore, rowAfter])); // 装不下时上面会让位，结果仍盖住刚点的地方
  const dl = await sw.evaluate(() => new Promise((r) => setTimeout(() => chrome.downloads.search({}).then(r), 1000)));
  // Playwright 接管下载时会把文件改名成 GUID，所以检查内容而不是文件名
  const done = dl.filter((d) => d.state === 'complete');
  const body = done.length ? fs.readFileSync(done[0].filename, 'utf8') : '';
  check('download completed with Markdown content', /^---\ntitle: /.test(body) && body.includes('source_route: jats-europepmc'), JSON.stringify(dl.map((d) => [d.filename, d.state, d.error])));
  const noHScroll = await popup.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  check('R08: popup has no horizontal scroll', noHScroll);
  const selects = await popup.locator('select').count();
  check('R01: no native select in popup', selects === 0);

  // content script → 导出（后台缓存命中，不再请求）
  const res = await sw.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'JMD_EXPORT', action: 'none' }), tabId);
  check('export via JATS route', res && res.ok && res.route === 'jats-europepmc', JSON.stringify(res && { ok: res.ok, route: res.route, error: res.error }));
  check('markdown has front matter and footnotes', res && /^---\ntitle:/.test(res.markdown) && res.markdown.includes('[^1]:'));

  // 不支持的页面：popup 直接给出原因；按钮同 arxiv-md / zhihu-md 留在原位置灰（系列统一），不能被 Tab 聚焦（MF1 / JM-04）
  const p2 = await ctx.newPage();
  // ScienceDirect 已支持。仍计划中的站点用 bioRxiv，弹窗应直接说明，而不是去读一个不存在的标签页。
  await p2.addInitScript(() => { chrome.tabs.query = async () => [{ id: -1, url: 'https://www.biorxiv.org/content/10.1101/2020.01.01.123456v1' }]; });
  await p2.goto(`chrome-extension://${extId}/popup.html`);
  await p2.waitForSelector('#note');
  check('popup explains planned site', (await p2.textContent('body')).includes('bioRxiv'), await p2.textContent('#note'));
  check('unsupported page offers nothing that cannot work', !(await p2.isVisible('#save')) && !(await p2.isVisible('#copy')));

  // PubMed 无 PMCID：仅摘要
  const pub = await ctx.newPage();
  await pub.goto(PUBMED_URL);
  await pub.waitForTimeout(500);
  const pubTab = await sw.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, PUBMED_URL);
  const pr = await sw.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'JMD_EXPORT', action: 'none' }), pubTab);
  check('PubMed abstract-only export asks before saving', pr && pr.ok === false && pr.error === 'abstract_only', JSON.stringify(pr && { ok: pr.ok, error: pr.error }));
  const prAbs = await sw.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'JMD_EXPORT', action: 'none', allowAbstract: true }), pubTab);
  check('PubMed abstract-only export still saves when asked', prAbs && prAbs.ok && prAbs.abstractOnly && prAbs.markdown.includes('Abstract only / 仅摘要'), JSON.stringify(prAbs && { ok: prAbs.ok, abstractOnly: prAbs.abstractOnly, error: prAbs.error }));

  const prLast = await sw.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'JMD_EXPORT', action: 'none', allowAbstract: 'last' }), pubTab);
  check('PubMed: with others or for an AI, the full text is looked for before the abstract is used', prLast && prLast.ok && prLast.abstractOnly && prLast.notices.some((n) => n.code === 'abstract_only' && n.looked === 'yes'), JSON.stringify(prLast && { ok: prLast.ok, notices: prLast.notices, error: prLast.error }));

  // 弹窗最多 600px 高：能点的都不用滚动就看得到
  const outOfReach = (p) => p.evaluate(() => { const end = document.querySelector('main').getBoundingClientRect().bottom + 1; return [...document.querySelectorAll('main :is(button, a, input)')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().bottom > end).map((e) => e.id || e.textContent.trim()).join(); });
  // 弹窗在点之前就说本页只有摘要；「先找找看」没找到时给别的办法
  const lack = await ctx.newPage();
  await lack.addInitScript(({ id, url }) => { chrome.tabs.query = async () => [{ id, url, title: 'x', status: 'complete' }]; }, { id: pubTab, url: PUBMED_URL });
  await lack.goto(`chrome-extension://${extId}/popup.html`);
  await lack.waitForSelector('#notice.is-warn #look');
  check('popup says up front that the page has no full text', await lack.isVisible('#notice') && await lack.isVisible('#save'), await lack.textContent('#note'));
  check('the notice leaves the questions in view', await lack.evaluate(() => { const box = document.querySelector('#ask .field, .ask .field').getBoundingClientRect(); return box.bottom <= document.querySelector('.foot').getBoundingClientRect().top; }));
  check('nothing in the popup is out of reach when the page has no full text', !(await outOfReach(lack)) && await lack.isVisible('#bibtex'), await outOfReach(lack));
  await lack.click('#look');
  await lack.waitForSelector('#problem:not([hidden])', { timeout: 30000 });
  check('looking for the full text ends in other ways, not in an error', await lack.isVisible('#problem.is-warn') && await lack.isVisible('#way-abstract'), await lack.textContent('#problem'));
  // 提问时取不到全文：问题留着，只拿摘要也能问出去（不真的打开 AI 网站）
  await lack.evaluate(() => { window.__opened = []; window.close = () => {}; chrome.tabs.create = async ({ url }) => { window.__opened.push(url); return { id: 99 }; }; });
  await lack.click('#back');
  // 进行中：不能点的都一样暗，并说明关掉这个小窗会怎样
  const during = await lack.evaluate(async () => {
    document.querySelector('[data-ask="method"]').click();
    await new Promise((resolve) => { window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)); });
    const dim = (e) => { let all = 1; for (let x = e; x; x = x.parentElement) all *= Number(window.getComputedStyle(x).opacity); return all.toFixed(2); };
    return { said: document.querySelector('.ask-hint').textContent, dims: [...new Set(['#save', '#copy', '#preview', '[data-ask="trust"]', '#settings'].map((x) => dim(document.querySelector(x))))].join(), cancel: dim(document.querySelector('#ask-cancel')) };
  });
  check('while asking: what closing does is said, and all that waits is equally dim', /关掉这个小窗会停下|Closing this stops it/.test(during.said) && during.dims === '0.45' && during.cancel === '1.00', JSON.stringify(during));
  await lack.waitForSelector('#problem:not([hidden])', { timeout: 30000 });
  const waitingAsk = await lack.textContent('#problem');
  check('a question without full text is kept, and the search is named', /还没问出去|has not been asked yet/.test(waitingAsk) && /没找到|found none/.test(waitingAsk) && !(await lack.isVisible('#try-again')), waitingAsk);
  await lack.click('#save');
  await lack.waitForFunction(() => window.__opened.length, null, { timeout: 20000 }).catch(() => {});
  const abstractAsk = await lack.evaluate(() => window.__opened.join());
  const guide = welcome && { step: await welcome.evaluate(() => document.querySelector('#step-2').classList.contains('is-done')), said: await welcome.textContent('#asked') };
  check('the welcome page ticks off asking an AI once it was done in the popup', guide && guide.step && /已复制|are copied/.test(guide.said), JSON.stringify(guide));
  check('asking with the abstract opens the AI site, and only that', /^https:\/\/[^,]+$/.test(abstractAsk) && !/pubmed|doi\.org/.test(abstractAsk), abstractAsk);
  // 没取到全文就关了弹窗：回来时问题还在，点一下接着问；问出去以后不再提
  await lack.reload();
  await lack.waitForSelector('#save', { state: 'visible', timeout: 15000 });
  check('once asked, the question is not brought up again', (await lack.locator('.is-asked').count()) === 0);
  await lack.click('[data-ask="method"]');
  await lack.waitForSelector('#problem:not([hidden])', { timeout: 30000 });
  await lack.reload();
  await lack.waitForSelector('.is-asked', { timeout: 15000 }).catch(() => {});
  check('a question without full text is still there after closing the popup', /怎么做的|How it was done|method/i.test(await lack.evaluate(() => document.querySelector('.is-asked')?.dataset.ask || '')) && /接着问|ask again/i.test(await lack.textContent('.ask-hint')), await lack.textContent('.ask-hint'));
  await lack.click('.is-asked');
  await lack.waitForSelector('#problem:not([hidden])', { timeout: 30000 }).catch(() => {});
  check('one click goes on with it', /还没问出去|has not been asked yet/.test(await lack.textContent('#problem')), await lack.textContent('#problem'));
  await lack.click('#back');
  await lack.close();

  // options：语言切换即时生效，设置写入 storage
  const opt = await ctx.newPage();
  opt.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`options: ${m.text()}`); });
  await opt.goto(`chrome-extension://${extId}/options.html`);
  await opt.click('#tab-page');
  await opt.click('label:has(> input[name="language"][value="zh"])');
  await opt.waitForFunction(() => document.documentElement.lang.startsWith('zh') && document.querySelector('#tab-save').textContent.includes('保存'));
  check('options switches to Chinese immediately', true);
  await opt.click('#tab-save');
  await opt.click('#saveImages');
  await opt.waitForTimeout(300);
  const stored = await sw.evaluate(() => chrome.storage.sync.get('settings'));
  check('options instant-save', stored.settings && stored.settings.language === 'zh' && stored.settings.saveImages === true, JSON.stringify(stored));
  // 后面的检查用英文界面
  await sw.evaluate(() => chrome.storage.sync.get('settings').then(({ settings }) => chrome.storage.sync.set({ settings: { ...settings, saveImages: null } })));
  check('options has no native select', (await opt.locator('select').count()) === 0);
  const tabs = await opt.locator('[data-tab]').evaluateAll((all) => all.map((x) => x.dataset.tab));
  for (const lang of ['zh', 'en']) {
    await opt.click('#tab-page');
    await opt.click(`label:has(> input[name="language"][value="${lang}"])`);
    await opt.waitForTimeout(300);
    for (const width of [1440, 390, 320]) {
      await opt.setViewportSize({ width, height: 800 });
      for (const tab of tabs) {
        await opt.click(`#tab-${tab}`);
        check(`options: no horizontal scroll (${lang} ${width} ${tab})`, await opt.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      }
    }
  }
  await opt.setViewportSize({ width: 1280, height: 800 });
  await opt.click('#tab-pdf');
  const keyLink = await opt.locator('#row-pdfToken a').first().boundingBox();
  check('options: the "get a key" link is at least 24px high (WCAG 2.5.8)', !!keyLink && keyLink.height >= 24 && keyLink.width >= 24, JSON.stringify(keyLink));
  check('options: PaddleOCR preselected', await opt.isChecked('input[name="pdfProvider"][value="paddleocr"]'));

  // 弹窗：一个主按钮，次要操作在它下面，整个不超过 600px
  const boxes = await popup.evaluate(() => ['copy', 'preview', 'bibtex'].map((id) => document.getElementById(id).getBoundingClientRect().height > 0));
  check('popup: copy, preview and BibTeX are one click away', boxes.every(Boolean), JSON.stringify(boxes));
  check('popup: at most 600px high', await popup.evaluate(() => document.body.getBoundingClientRect().height <= 600));

  // 页面按钮：语言跟设置走；悬停、键盘都能拿到复制和隐藏
  const ball = page.locator('#journal-md-page-button .ball');
  check('page button shown on an article page', await ball.isVisible());
  const prevSettings = (await sw.evaluate(() => chrome.storage.sync.get('settings'))).settings || {};
  const actions = () => page.evaluate(() => [...document.getElementById('journal-md-page-button').shadowRoot.querySelectorAll('.more button')].map((b) => b.dataset.act).join('|'));
  check('page button: save, copy, ask and hide', (await actions()) === 'save|copy|ask|hide', await actions());
  for (const [language, label] of [['zh', '保存 Markdown'], ['en', 'Save Markdown']]) {
    await sw.evaluate((st) => chrome.storage.sync.set({ settings: st }), { ...prevSettings, language });
    await page.waitForTimeout(600);
    check(`page button follows the settings language live (${language})`, (await ball.getAttribute('aria-label')) === label, await ball.getAttribute('aria-label'));
  }
  await page.bringToFront();
  await ball.focus();
  await page.waitForTimeout(200); // the actions fade in once the button has focus
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  check('page button: the keyboard reaches Copy', await page.evaluate(() => document.getElementById('journal-md-page-button').shadowRoot.activeElement?.dataset.act === 'copy'));
  const dlCount = async () => (await sw.evaluate(() => chrome.downloads.search({}))).filter((d) => d.state === 'complete').length;
  const before = await dlCount();
  await ball.click();
  await page.locator('#journal-md-page-button .card[data-tone="good"]').waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  check('page button: one click saves a file and says so', (await dlCount()) === before + 1 && await page.locator('#journal-md-page-button .card').isVisible());
  await page.locator('#journal-md-page-button .close').click();

  // 不开弹窗，在页面上问：指一下按钮就列出问题，点一个就复制好并打开选好的网站
  await sw.evaluate(() => chrome.storage.local.set({ askSite: 'claude' }));
  await sw.evaluate(() => { globalThis.realCreate = chrome.tabs.create; globalThis.opened = []; chrome.tabs.create = async (tab) => { globalThis.opened.push(tab.url); return {}; }; }); // 只记下要打开哪里，不真的访问
  await page.mouse.move(5, 5);
  await ball.hover();
  await page.locator('#journal-md-page-button [data-act="ask"]').hover();
  await page.locator('#journal-md-page-button [data-ask="method"]').waitFor({ state: 'visible', timeout: 5000 });
  await page.evaluate(() => {
    const card = document.querySelector('#journal-md-page-button').shadowRoot?.querySelector('.card');
    window.__cardSaid = [];
    if (card) new window.MutationObserver(() => window.__cardSaid.push(card.textContent)).observe(card, { childList: true, subtree: true, characterData: true, attributes: true });
  });
  await page.locator('#journal-md-page-button [data-ask="method"]').click();
  await page.waitForFunction(() => window.__cardSaid.some((x) => /「怎么做的」|“Method”/.test(x)), null, { timeout: 5000 }).catch(() => {});
  check('page button: the card names the question it is preparing', await page.evaluate(() => window.__cardSaid.some((x) => /「怎么做的」|“Method”/.test(x))));
  await page.locator('#journal-md-page-button .card:not([data-tone="working"])').waitFor({ timeout: 20000 }).catch(() => {});
  const askedTone = await page.locator('#journal-md-page-button .card').getAttribute('data-tone');
  // 这篇有公式只是图片，AI 只看文字会漏掉：先说清楚，点了按钮才打开；有 PDF 就连 PDF 一起
  const askedFirst = await sw.evaluate(() => [...globalThis.opened]);
  await page.locator('#journal-md-page-button .card .does .main').click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  const askedSites = await sw.evaluate(() => globalThis.opened);
  check('page button: asking on the page copies the text, says what an AI cannot read, and opens the chosen site', askedTone === 'warn' && !askedFirst.length && askedSites.at(-1) === 'https://claude.ai/new' && askedSites.slice(0, -1).every((url) => /pdf/i.test(url)), `${askedTone} ${askedSites} ${await page.locator('#journal-md-page-button .card').textContent()}`);

  // 选中一段再问：只带这段和它所在的部分
  await page.keyboard.press('Escape');
  await page.evaluate((where) => { const p = [...document.querySelectorAll(where)].find((x) => x.textContent.trim().length > 20); const range = document.createRange(); range.selectNodeContents(p); window.getSelection().removeAllRanges(); window.getSelection().addRange(range); }, 'p');
  await sw.evaluate(async () => { const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); await chrome.tabs.sendMessage(tab.id, { type: 'JMD_ASK_SELECTION' }); });
  await page.locator('#journal-md-page-button #ask-quote').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  check('page button: a selection is what gets asked about', (await page.locator('#journal-md-page-button #ask-quote').textContent()).length > 15 && await page.locator('#journal-md-page-button [data-ask="clear"]').isVisible());
  const openedBefore = await sw.evaluate(() => globalThis.opened.length);
  await page.locator('#journal-md-page-button [data-ask="clear"]').click();
  await page.locator('#journal-md-page-button .card[data-tone="good"]').waitFor({ timeout: 20000 }).catch(() => {});
  check('page button: asking about a selection opens the chosen site', (await sw.evaluate(() => globalThis.opened)).length === openedBefore + 1, await page.locator('#journal-md-page-button .card').textContent());
  await page.evaluate(() => window.getSelection().removeAllRanges());
  await sw.evaluate(() => { chrome.tabs.create = globalThis.realCreate; });
  await sw.evaluate(() => chrome.storage.local.remove('askSite'));
  await page.bringToFront();
  await page.locator('#journal-md-page-button .close').click();

  // 出版商页面（Nature 真实页面 fixture）：按 DOI 查 Europe PMC（无结果）→ 页面 DOM
  const nat = await ctx.newPage();
  await nat.goto(NATURE_URL);
  await nat.waitForTimeout(800);
  const natTab = await sw.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, NATURE_URL);
  check('publisher page: no request on load', searchHits.length === 0, searchHits.join(', '));
  const nr = await sw.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'JMD_EXPORT', action: 'none' }), natTab);
  check('Nature export: DOI looked up once, page DOM used', nr && nr.ok && nr.route === 'dom-nature' && searchHits.length === 1 && /doi%3A%2210.1038%2Fs41586-021-03819-2/i.test(searchHits[0]), JSON.stringify(nr && { ok: nr.ok, route: nr.route, error: nr.error }));
  check('Nature export: figures and footnotes', nr && nr.markdown.includes('> **Fig. 1** **AlphaFold produces highly accurate structures**') && (nr.markdown.match(/^\[\^\d+\]: /gm) || []).length === 84);
  check('page button shown on the publisher page', await nat.locator('#journal-md-page-button .ball').isVisible());

  // 公式还是原文、表格在另一页：都要进正文
  const full = await ctx.newPage();
  await full.goto(NATURE_TABLE_URL);
  await full.waitForTimeout(500);
  const fullTab = await sw.evaluate(async (url) => (await chrome.tabs.query({})).find((x) => x.url === url).id, NATURE_TABLE_URL);
  const fr = await sw.evaluate((id) => chrome.tabs.sendMessage(id, { type: 'JMD_EXPORT', action: 'none' }), fullTab);
  check('Nature export: undrawn formulas and separate table pages are in the note', fr && fr.ok && fr.markdown.includes('With $\\boldsymbol{\\tau }=1$.') && fr.markdown.includes('| PINN | 0.51 |')
    && !fr.notices.some((n) => /missing/.test(n.code)), JSON.stringify(fr && { ok: fr.ok, notices: fr.notices, error: fr.error }));
  await full.close();

  const runOn = async (url, message) => {
    const p = await ctx.newPage();
    await p.goto(url);
    await p.waitForTimeout(500);
    const id = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((x) => x.url === u).id, url);
    const got = await sw.evaluate(([tab, m]) => chrome.tabs.sendMessage(tab, m), [id, message]);
    await p.close();
    return got;
  };
  const plosSearches = searchHits.length;
  const plos = await runOn(PLOS_URL, { type: 'JMD_EXPORT', action: 'none' });
  check('PLOS export: its own XML through the background, Europe PMC not asked', plos && plos.ok && plos.route === 'jats-plos' && plos.markdown.includes('Let $R$ be the ratio.') && searchHits.length === plosSearches, JSON.stringify(plos && { ok: plos.ok, route: plos.route, notices: plos.notices, error: plos.error }));
  const gone = await runOn(RETRACTED_URL, { type: 'JMD_EXPORT', action: 'none' });
  check('a retracted article: the note says so and links the notice', gone && gone.ok && /\nstatus: retracted\n/.test(gone.markdown) && gone.markdown.includes('Retraction notice: <https://doi.org/10.1038/e2e-notice>'), JSON.stringify(gone && { ok: gone.ok, error: gone.error, head: (gone.markdown || '').slice(0, 900) }));
  const nowhere = await runOn(MISSING_URL, { type: 'JMD_INSPECT' });
  check('a page the site does not have is named', nowhere && !nowhere.ok && nowhere.error === 'page_missing', JSON.stringify(nowhere));
  const blocked = await runOn(CHECK_URL, { type: 'JMD_INSPECT' });
  check('a human check page is named', blocked && !blocked.ok && blocked.error === 'verification', JSON.stringify(blocked));

  const guarded = await runOn(ELIFE_GUARDED_URL, { type: 'JMD_EXPORT', action: 'none' });
  check('eLife: cut captions are opened on the page when the site will not give it again', guarded && guarded.ok && guarded.markdown.split('All of it, opened on the page.').length === 3 && !/see (more|less)/.test(guarded.markdown), JSON.stringify(guarded && { ok: guarded.ok, error: guarded.error, notices: guarded.notices }));

  // eLife：弹窗勾上「导出时下载图片」后导出 → ZIP（笔记 + images/）
  const eli = await ctx.newPage();
  await eli.goto(ELIFE_URL);
  await eli.waitForTimeout(800);
  const eliTab = await sw.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, ELIFE_URL);
  /** @param {number[]} [others] 只当这几个标签页开着：前面的检查留下了很多 */
  const openPopup = async (id, url, others = null) => {
    const pp = await ctx.newPage();
    pp.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`popup: ${m.text()}`); });
    await pp.addInitScript(({ tid, turl, only }) => {
      const orig = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = async (q) => (q && q.active ? [{ id: tid, url: turl, index: 0 }] : (await orig(q)).filter((x) => !only || x.id === tid || only.includes(x.id)));
      // fix2c：使用时不应申请任何权限。万一有调用就记下来（并按「拒绝」返回），检查里要求一次都没有
      window.__permCalls = [];
      chrome.permissions.request = (q) => { window.__permCalls.push(q); return Promise.resolve(false); };
    }, { tid: id, turl: url, only: others });
    await pp.setViewportSize({ width: 360, height: 640 });
    await pp.goto(`chrome-extension://${extId}/popup.html`);
    // 不等 #save：刚保存过这一篇时，它的位置上是「已保存」
    await pp.waitForSelector('#stage', { timeout: 5000 });
    return pp;
  };
  const ep = await openPopup(eliTab, ELIFE_URL);
  check('eLife popup: platform', (await ep.textContent('#masthead')).trim() === 'eLife');
  await ep.locator('#images').check();
  await ep.waitForTimeout(300);
  await ep.click('#save');
  await ep.waitForSelector('#outcome:not([hidden]), #problem:not([hidden])', { timeout: 15000 }).catch(() => {});
  await ep.waitForTimeout(500);
  const zipStatus = await ep.textContent('body');
  check('ZIP: saved with all images packed', /\.zip/.test(zipStatus) && !/online links|在线链接/.test(zipStatus), zipStatus);
  const zipItem = (await sw.evaluate(() => chrome.downloads.search({}))).filter((d) => d.state === 'complete' && /application\/zip/.test(d.mime || d.url || '')).pop();
  const zfiles = zipItem ? unzip(fs.readFileSync(zipItem.filename)) : {};
  const zname = Object.keys(zfiles).find((name) => name.endsWith('.md'));
  const zmd = zname ? zfiles[zname].toString('utf8') : '';
  check('fix2c: eLife ZIP — nothing called permissions.request', (await ep.evaluate(() => window.__permCalls.length)) === 0);
  check('eLife: cut captions are completed and extra figures are added', zmd.includes('and the caption goes on.') && zmd.includes('**Figure 1—figure supplement 1** An extra view.'));
  check('ZIP contains the note with local image links and the images', zmd.includes('](images/01-elife-09560-fig1-v1.jpg)') && !!zfiles['images/01-elife-09560-fig1-v1.jpg'] && !zmd.includes('iiif.elifesciences.org'), Object.keys(zfiles).slice(0, 4).join(','));

  // 图片一直下不完：在页面上取消，马上停，不留下文件；接着再存一次照样能存
  await sw.evaluate(async () => { const { settings = {} } = await chrome.storage.sync.get('settings'); await chrome.storage.sync.set({ settings: { ...settings, saveImages: true } }); });
  await eli.bringToFront();
  const eliCard = (q = '') => eli.locator(`#journal-md-page-button .card${q}`);
  const savedBefore = await dlCount();
  imagesHang = true;
  await eli.locator('#journal-md-page-button .ball').click();
  await eli.waitForTimeout(2000);
  await eliCard(' .cancel').click({ timeout: 5000 }).catch(() => {});
  await eliCard(':not([data-tone="working"])').waitFor({ timeout: 3000 }).catch(() => {});
  const canceledText = await eliCard().textContent();
  imagesHang = false;
  await eli.waitForTimeout(1500);
  check('cancel: stops at once, says so, and saves nothing', /Canceled, nothing was saved|已取消，没有保存/.test(canceledText) && await dlCount() === savedBefore, canceledText);
  await eliCard(' .close').click({ timeout: 3000 }).catch(() => {});
  await eli.locator('#journal-md-page-button .ball').click();
  await eliCard(':is([data-tone="good"], [data-tone="warn"])').waitFor({ timeout: 15000 }).catch(() => {});
  await eli.waitForTimeout(500);
  check('cancel: the next save works', await dlCount() === savedBefore + 1, await eliCard().textContent());

  // PubMed 摘要页，全文从 Europe PMC 取来：什么都没少，直接打开 AI 网站，不说「不完整」
  const pubFull = await ctx.newPage();
  await pubFull.goto(PUBMED_FULL_URL);
  await pubFull.waitForTimeout(500);
  const pubFullTab = await sw.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, PUBMED_FULL_URL);
  await sw.evaluate(() => chrome.storage.local.set({ askSite: 'claude' }));
  const fp = await openPopup(pubFullTab, PUBMED_FULL_URL);
  await fp.evaluate(() => { window.__opened = []; window.close = () => {}; chrome.tabs.create = async ({ url }) => { window.__opened.push(url); return { id: 99 }; }; });
  await fp.click('[data-ask="method"]');
  await fp.waitForFunction(() => window.__opened.length || !document.querySelector('#problem').hidden, null, { timeout: 20000 }).catch(() => {});
  const fullAsk = await fp.evaluate(() => ({ opened: window.__opened.join(), problem: document.querySelector('#problem').hidden ? '' : document.querySelector('#problem').textContent }));
  check('popup: full text from another source opens the AI site without "incomplete"', fullAsk.opened === 'https://claude.ai/new' && !fullAsk.problem, JSON.stringify(fullAsk));
  await fp.close();
  await pubFull.close();
  await sw.evaluate(() => chrome.storage.local.remove('askSite'));

  // 文章里选中一段再打开弹窗：只问这段，只复制时说在被点的问题上
  const select = (on) => sw.evaluate(([id, wanted]) => chrome.scripting.executeScript({ target: { tabId: id }, args: [wanted], func: (yes) => { const selection = window.getSelection(); selection.removeAllRanges(); if (!yes) return; const p = [...document.querySelectorAll('p')].find((x) => x.textContent.trim().length > 20); const range = document.createRange(); range.selectNodeContents(p); selection.addRange(range); } }), [eliTab, on]);
  await select(true);
  const sp = await openPopup(eliTab, ELIFE_URL);
  await sp.locator('#ask-quote').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  await sp.click('#ask-site');
  await sp.click('[data-site="none"]');
  await sp.click('[data-ask="clear"]');
  await sp.waitForFunction(() => /选中的这段已复制|selection copied/.test(document.querySelector('.ask-hint').textContent), null, { timeout: 20000 }).catch(() => {});
  check('popup: a selection on the page is what gets asked about', /选中的这段已复制|selection copied/.test(await sp.textContent('.ask-hint')) && (await sp.textContent('#ask-quote')).length > 15, await sp.textContent('.ask-hint'));
  await sp.close();
  await select(false);

  // 弹窗里点一个问题：只复制时留在弹窗里说一声；选了网站就打开它，网址里没有内容
  await ep.click('#ask-site');
  await ep.click('[data-site="none"]');
  await ep.click('[data-ask="method"]');
  await ep.waitForFunction(() => /去 AI 里粘贴|Paste it into your AI chat/.test(document.querySelector('.ask-hint').textContent), null, { timeout: 20000 }).catch(() => {});
  check('popup: a question is copied for an AI', /去 AI 里粘贴|Paste it into your AI chat/.test(await ep.textContent('.ask-hint')), await ep.textContent('.ask-hint'));
  const row = await ep.evaluate(() => { const box = (q) => document.querySelector(q).getBoundingClientRect(); return { said: document.querySelector('.asks .is-asked')?.textContent || '', asks: box('#ask').top, options: box('#options').bottom }; });
  check('popup: the result is said on the question that was clicked, and the export options stay with the export', /去 AI 里粘贴|Paste it into your AI chat/.test(row.said) && row.options < row.asks, JSON.stringify(row));
  // 进度条：真浏览器里确实按比例画出来（只看画法，进度由别的用例走）
  const bar = await ep.evaluate(() => {
    const box = document.querySelector('#ask');
    box.classList.add('is-counted');
    box.style.setProperty('--done', '0.5');
    const button = document.querySelector('.asks .is-asked') || document.querySelector('.asks button');
    const had = button.classList.contains('is-asked');
    button.classList.add('is-asked');
    const { content, scale, transitionDuration } = window.getComputedStyle(button, '::before');
    box.classList.remove('is-counted');
    box.style.removeProperty('--done');
    if (!had) button.classList.remove('is-asked');
    return { content, scale, moves: transitionDuration };
  });
  check('popup: the progress bar is drawn behind the question', bar.content === '""' && /^0(\.\d+)? 1$|^0\.5 1$/.test(bar.scale), JSON.stringify(bar));
  // 连同打开的另一篇一起问：只留 PMC 那一篇，合成一份、编好号
  await ep.evaluate(() => { for (const name of ['write', 'writeText']) { const real = window.navigator.clipboard[name].bind(window.navigator.clipboard); window.navigator.clipboard[name] = async (what) => { const text = typeof what === 'string' ? what : await (await what[0].getType('text/plain')).text(); window.__copied = text; return real(what); }; } });
  await ep.waitForSelector('#together', { state: 'visible', timeout: 5000 });
  await ep.check('#together');
  if (await ep.isVisible('#ask-pick')) {
    await ep.click('#ask-pick');
    const others = ep.locator('#ask-with label');
    const pmcTitle = await sw.evaluate(async (id) => (await chrome.tabs.get(id)).title, tabId);
    for (let i = 0; i < await others.count(); i += 1) await others.nth(i).locator('input').setChecked(pmcTitle.startsWith(await others.nth(i).getAttribute('title')));
    await ep.click('#ask-pick');
  }
  await ep.evaluate(() => { window.__copied = ''; });
  await ep.click('[data-ask="compare"]');
  await ep.waitForFunction(() => window.__copied, null, { timeout: 30000 }).catch(() => {});
  const both = (await ep.evaluate(() => window.__copied)).match(/^===== .*$/gm) || [];
  check('popup: two open articles are copied as one text, numbered', both.length === 2 && /^===== (?:Text 1 of 2|第 1 篇，共 2 篇)/.test(both[0]) && /^===== (?:Text 2 of 2|第 2 篇，共 2 篇)/.test(both[1]), both.join(' | ') || await ep.textContent('body'));
  await ep.waitForTimeout(300);
  await ep.uncheck('#together');
  await ep.evaluate(() => { window.close = () => {}; const create = chrome.tabs.create.bind(chrome.tabs); window.__opened = []; chrome.tabs.create = (tab) => { window.__opened.push(tab.url); return create(tab); }; }); // 这里的弹窗是个普通标签页，后面还要用
  await ep.click('#ask-site');
  await ep.click('[data-site="claude"]');
  const tabsBefore = new Set((await sw.evaluate(() => chrome.tabs.query({}))).map((tab) => tab.id));
  await ep.click('[data-ask="method"]');
  let aiTab;
  for (let i = 0; i < 50 && !aiTab; i += 1) {
    await ep.waitForTimeout(200);
    aiTab = (await sw.evaluate(() => chrome.tabs.query({}))).find((tab) => !tabsBefore.has(tab.id));
  }
  const opened = await ep.evaluate(() => window.__opened);
  check('popup: then the chosen AI site opens, with nothing of the note in its address', !!aiTab && opened.join() === 'https://claude.ai/new', opened.join());
  if (aiTab) await sw.evaluate((id) => chrome.tabs.remove(id), aiTab.id);
  await ep.bringToFront();

  // 预览：从弹窗打开，只留一节，带图保存 → ZIP 里只有这一节和它的图；手机宽度不横向滚动
  const [pv] = await Promise.all([ctx.waitForEvent('page'), ep.click('#preview')]);
  pv.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) consoleErrors.push(`preview: ${m.text()}`); });
  await pv.waitForSelector('nav li input', { timeout: 15000 });
  await pv.setViewportSize({ width: 390, height: 844 });
  await pv.waitForTimeout(500);
  const pvWidth = await pv.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  check('preview: no horizontal scroll at 390px', pvWidth[0] <= pvWidth[1], pvWidth.join(' > '));
  await pv.waitForSelector('article a.cite', { state: 'attached' }); // drawn last, together with the links below
  const pvRefs = await pv.evaluate(() => Array.from(document.querySelectorAll('article section .entry'), (entry) => ({ found: Boolean(entry.querySelector('a[href]')), dated: /(?:19|20)\d\d/.test(entry.textContent) })));
  check('preview: every dated reference can be opened or looked up', pvRefs.length > 0 && pvRefs.every((ref) => ref.found || !ref.dated), JSON.stringify(pvRefs.filter((ref) => !ref.found).length));
  await pv.setViewportSize({ width: 1280, height: 860 });
  await pv.waitForTimeout(300);
  // 按问题挑：勾上方法、去掉参考文献，按钮换成「复制去问 AI」；再点一次恢复全选
  const pvAll = await pv.locator('nav li:not(.group) input').count();
  const method = pv.locator('[data-ask]').nth(1);
  await method.click();
  const pvAsked = await pv.locator('nav li:not(.group) input:checked').count();
  check('preview: a question picks some of the parts', pvAsked > 1 && pvAsked < pvAll, `${pvAsked}/${pvAll}`);
  await pv.click('#ask-site');
  await pv.click('[data-site="none"]');
  await pv.click('#copy');
  await pv.waitForSelector('#status.is-good', { timeout: 10000 }).catch(() => {});
  check('preview: the copy is meant for an AI', /去 AI 里粘贴|Paste it into your AI chat/.test(await pv.textContent('#status')), await pv.textContent('#status'));
  await method.click();
  check('preview: choosing it again takes the choice back', await pv.locator('nav li:not(.group) input:checked').count() === pvAll);
  await pv.locator('nav .tools button').last().click(); // 全不选
  check('preview: nothing picked → nothing to save', await pv.isDisabled('#copy') && await pv.isDisabled('#download'));
  // 目录先只列大章：点箭头展开小节，勾选不变
  const arrows = pv.locator('nav li:not([hidden]) .more[aria-expanded="false"]');
  const foldedRows = await pv.locator('nav li[hidden]').count();
  for (let left = await arrows.count(); left > 0; left = await arrows.count()) await arrows.first().click();
  check('preview: the arrows open every chapter', await pv.locator('nav li:not(.group)[hidden]').count() <= foldedRows && await pv.isDisabled('#copy'), String(foldedRows));
  const figureAt = await pv.evaluate(() => [...document.querySelectorAll('article > section')].slice(1).findIndex((s) => s.querySelector('img')));
  const heading = (await pv.locator('nav li:not(.group) .go').nth(figureAt).textContent()).trim();
  await pv.locator('nav li:not(.group) input').nth(figureAt).check();
  await pv.click('#download');
  await pv.waitForSelector('#status:is(.is-good, .is-bad)', { timeout: 15000 }).catch(() => {});
  await pv.waitForTimeout(500);
  const pvStatus = await pv.textContent('#status');
  const pvItem = (await sw.evaluate(() => chrome.downloads.search({}))).filter((d) => d.state === 'complete' && /application\/zip/.test(d.mime || d.url || '')).sort((a, b) => a.id - b.id).pop();
  const pvFiles = pvItem && pvItem.id !== zipItem?.id ? unzip(fs.readFileSync(pvItem.filename)) : {};
  const pvMd = Object.entries(pvFiles).find(([name]) => name.endsWith('.md'))?.[1].toString('utf8') || '';
  const linked = [...pvMd.matchAll(/\]\((images\/[^)]+)\)/g)].map((m) => m[1]);
  const packed = Object.keys(pvFiles).filter((name) => name.startsWith('images/'));
  check('preview: the ZIP holds only the picked section and its images', pvMd.includes(heading) && pvMd.length < zmd.length / 2 && linked.length > 0 && packed.length < Object.keys(zfiles).length - 1
    && linked.every((name) => pvFiles[name]) && packed.every((name) => linked.includes(name)), `${pvStatus} | ${heading} | ${pvMd.length}/${zmd.length} | ${linked} | ${packed}`);
  // 缺公式时选了问题：大按钮自己就带上 PDF；也能只用文字。缺公式是摆出来的，AI 网站不真打开
  await pv.addInitScript(() => {
    if (!globalThis.chrome?.tabs) return;
    const send = chrome.tabs.sendMessage.bind(chrome.tabs);
    chrome.tabs.sendMessage = async (...a) => { const r = await send(...a); return r?.markdown ? { ...r, notices: [{ code: 'formula_missing', count: 3 }], meta: { ...r.meta, pdfUrl: 'https://www.nature.com/articles/x.pdf' } } : r; };
    window.pvOpened = [];
    chrome.tabs.create = async ({ url }) => { window.pvOpened.push(url); return { id: -1 }; };
    window.navigator.clipboard.writeText = async () => {};
    window.navigator.clipboard.write = async () => {};
  });
  await pv.reload();
  await pv.waitForSelector('#status.is-warn .steps li', { timeout: 15000 }).catch(() => {});
  await pv.locator('[data-ask]').nth(1).click();
  await pv.click('#ask-site');
  await pv.click('[data-site="claude"]');
  const pvBig = await pv.textContent('#copy');
  await pv.click('#text-only');
  await pv.waitForSelector('#status.is-good', { timeout: 10000 }).catch(() => {});
  const pvPlain = await pv.evaluate(() => window.pvOpened.splice(0));
  await pv.click('#copy');
  await pv.waitForFunction(() => window.pvOpened.length > 1, null, { timeout: 10000 }).catch(() => {});
  const pvBoth = await pv.evaluate(() => window.pvOpened);
  check('preview: with formulas missing, the big button brings the PDF along; text only is a click too', /PDF/.test(pvBig) && pvPlain.length === 1 && pvBoth.length === 2 && pvBoth.some((u) => u.endsWith('x.pdf')), `${pvBig} | ${pvPlain} | ${pvBoth}`);
  await pv.close();

  // 文末的声明收成一行：点一下全去掉，再点回来；点名字展开，能只去掉其中一段
  const nv = await ctx.newPage();
  nv.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) consoleErrors.push(`preview: ${m.text()}`); });
  await nv.goto(`chrome-extension://${extId}/preview.html?tab=${natTab}&url=${encodeURIComponent(NATURE_URL)}`);
  await nv.waitForSelector('nav li.group', { timeout: 15000 });
  const nvAll = await nv.locator('nav li:not(.group) input').count();
  const few = nv.locator('nav li.group');
  const fewText = await few.locator('.go').textContent();
  const inFew = Number(fewText.match(/\d+/)?.[0]);
  await few.locator('input').click();
  const withoutFew = await nv.locator('nav li:not(.group) input:checked').count();
  await few.locator('input').click();
  check('preview: the statements at the end go and come back with one click', inFew >= 3 && withoutFew === nvAll - inFew && await nv.locator('nav li:not(.group) input:checked').count() === nvAll, `${fewText} | ${withoutFew}/${nvAll}`);
  const fund = nv.locator('nav li:not(.group)', { hasText: 'Acknowledgements' });
  const hiddenFirst = await fund.isHidden();
  await few.locator('.go').click();
  await fund.locator('input').click();
  check('preview: opened, one of them can be left out', hiddenFirst && await few.locator('input').evaluate((el) => el.indeterminate) && await nv.locator('nav li:not(.group) input:checked').count() === nvAll - 1);
  await fund.locator('input').click();
  await few.locator('.go').click();
  await nv.close();

  // Nature 的图在 media.springernature.com（安装时授予，导出时不申请）；上面的路由让这些图片全都取不到：
  // 没有图片可打包，就存成 .md，图片保留原网址，并说明有几张没下载到
  const zp = await openPopup(natTab, NATURE_URL);
  const finished = async () => (await sw.evaluate(() => chrome.downloads.search({}))).filter((d) => d.state === 'complete');
  const doneBefore = (await finished()).length;
  check('the images choice is remembered', await zp.isChecked('#images'));
  await zp.click('#save');
  await zp.waitForSelector('#outcome:not([hidden]), #problem:not([hidden])', { timeout: 15000 }).catch(() => {});
  let doneAfter = [];
  for (let i = 0; i < 15; i += 1) {
    await zp.waitForTimeout(200);
    doneAfter = await finished();
    if (doneAfter.length > doneBefore) break;
  }
  const permCalls = await zp.evaluate(() => window.__permCalls);
  check('fix2c: Nature export — nothing called permissions.request', permCalls.length === 0, JSON.stringify(permCalls));
  const zpStatus = await zp.textContent('body');
  check('images unavailable: note still saved, notice counts them, no permission wording', doneAfter.length === doneBefore + 1 && /\.md/.test(zpStatus) && /\d+ images couldn’t be downloaded|\d+ 张图片未能下载/.test(zpStatus) && !/permission|授权/.test(zpStatus), zpStatus);
  // downloads.search 不按时间排序：取最新开始的那一个
  const newest = doneAfter.slice().sort((x, y) => String(x.startTime).localeCompare(String(y.startTime))).pop();
  const nmd = newest ? fs.readFileSync(newest.filename, 'utf8') : '';
  check('images unavailable: they keep their remote links in the note', /\]\(https:\/\/media\.springernature\.com\//.test(nmd) && !/\]\(images\//.test(nmd));

  // 快速解析 PDF：下载到一半能取消，什么都不写；再来一次真的读出文字层
  const quick = await openPopup(natTab, NATURE_URL);
  check('popup: the images option says it is for exports only', /导出时|on export/.test(await quick.locator('label:has(#images)').textContent()));
  const beforePdf = (await finished()).length;
  const plainPdf = articlePdf;
  pdfHangs = true;
  await quick.click('#pdf-fast');
  await quick.click('#cancel', { timeout: 5000 });
  await quick.waitForSelector('#problem:not([hidden])', { timeout: 5000 }).catch(() => {});
  check('quick PDF parse can be cancelled while the file comes in', /Canceled, nothing was saved|已取消，没有保存/.test(await quick.textContent('#problem')), await quick.textContent('body'));
  pdfHangs = false;
  articlePdf = textPdf(12);
  await quick.click('#pdf-fast');
  await quick.waitForSelector('#outcome:not([hidden]), #problem:not([hidden])', { timeout: 30000 }).catch(() => {});
  check('quick PDF parse reads the text of the PDF', /\(PDF\)\.md/.test(await quick.textContent('#outcome')) && /12/.test(await quick.textContent('#outcome')), await quick.textContent('body'));
  await quick.waitForTimeout(500);
  const pdfNotes = await finished();
  const pdfNote = pdfNotes.slice().sort((x, y) => String(x.startTime).localeCompare(String(y.startTime))).pop();
  check('the cancelled parse wrote nothing, the second one wrote one note', pdfNotes.length === beforePdf + 1 && /Page 12 line 40 says/.test(fs.readFileSync(pdfNote.filename, 'utf8')), `${pdfNotes.length - beforePdf}`);
  await quick.close();

  // 没有全文但有 PDF：提问时在页面里读出文字，再打开 AI。不读真的剪贴板，只看弹窗写了什么进去
  await sw.evaluate(() => { globalThis.realCreate = chrome.tabs.create; globalThis.opened = []; chrome.tabs.create = async (tab) => { globalThis.opened.push(tab.url); return {}; }; return chrome.storage.local.set({ askSite: 'claude' }); });
  const askInPopup = async (url) => {
    const tab = await ctx.newPage();
    await tab.goto(url);
    await tab.waitForTimeout(500);
    const pop = await openPopup(await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u }))[0].id, url), url);
    await pop.evaluate(() => {
      window.close = () => {};
      window.__opened = [];
      chrome.tabs.create = async (t) => { window.__opened.push(t.url); return {}; };
      window.navigator.clipboard.write = async ([item]) => { window.__text = await (await item.getType('text/plain')).text(); };
    });
    await pop.click('[data-ask="method"]');
    await pop.waitForSelector('#problem:not([hidden])', { timeout: 20000 }).catch(() => {});
    const offered = await pop.textContent('#save');
    await pop.click('#save');
    await pop.waitForFunction(() => window.__opened.length > 0, null, { timeout: 30000 }).catch(() => {});
    const got = { offered, ...await pop.evaluate(() => ({ opened: window.__opened, text: window.__text || '', body: document.body.innerText })) };
    await pop.close();
    return { got, tab };
  };
  const filesBefore = (await finished()).length;
  const letter = await askInPopup(PDF_ONLY_URL);
  check('no full text but a PDF: asking reads it in the page and takes the text along', /PDF/.test(letter.got.offered) && letter.got.opened.join() === 'https://claude.ai/new' && /Page 12 line 40 says/.test(letter.got.text), JSON.stringify({ ...letter.got, text: letter.got.text.slice(0, 200) }));
  // 几篇一起问：当前这篇有全文，另一个标签页只有 PDF，在它自己的页面里读出来（它在后台，不在最前面）
  const many = await ctx.newPage();
  await many.goto(PMC_URL);
  await many.waitForTimeout(500);
  const manyPop = await openPopup(await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u })).at(-1).id, PMC_URL), PMC_URL, [await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u }))[0].id, PDF_ONLY_URL)]);
  await manyPop.evaluate(() => {
    window.close = () => {};
    window.__opened = [];
    chrome.tabs.create = async (t) => { window.__opened.push(t.url); return {}; };
    window.navigator.clipboard.write = async ([item]) => { window.__text = await (await item.getType('text/plain')).text(); };
  });
  await manyPop.waitForSelector('#together', { state: 'visible', timeout: 5000 });
  await manyPop.check('#together');
  await manyPop.click('[data-ask="compare"]');
  await manyPop.waitForSelector('#problem:not([hidden])', { timeout: 30000 }).catch(() => {});
  const manySaid = await manyPop.textContent('#problem');
  await manyPop.click('#open-ai').catch(() => {});
  const manyGot = await manyPop.evaluate(() => ({ opened: window.__opened, text: window.__text || '' }));
  check('asking about two articles: the PDF of the one in the other tab is read there and comes along', /===== (?:Text 2 of 2|第 2 篇，共 2 篇)[\s\S]*Page 12 line 40 says/.test(manyGot.text) && /12 (?:页|pages)/.test(manySaid) && manyGot.opened.join() === 'https://claude.ai/new', JSON.stringify({ manySaid, opened: manyGot.opened, text: manyGot.text.slice(0, 200) }));
  await manyPop.close();
  await many.close();
  const ownBall = letter.tab.locator('#journal-md-page-button');
  await letter.tab.bringToFront();
  await letter.tab.mouse.move(5, 5);
  await ownBall.locator('.ball').hover();
  await ownBall.locator('[data-act="ask"]').hover();
  await ownBall.locator('[data-ask="method"]').click({ timeout: 5000 }).catch(() => {});
  await ownBall.locator('.card .does .main').click({ timeout: 20000 }).catch(() => {});
  await ownBall.locator('.card[data-tone="good"]').waitFor({ timeout: 30000 }).catch(() => {});
  const cardSays = await ownBall.locator('.card').textContent();
  check('the same from the button on the page', /12/.test(cardSays) && (await sw.evaluate(() => globalThis.opened)).join() === 'https://claude.ai/new', cardSays);
  await letter.tab.close();
  // 打开着的 PDF：浏览器自己的阅读器里点图标，读得到文字；从文章页打开过弹窗的，题录跟着过去
  const pdfUrl = await sw.evaluate(async () => (await chrome.storage.session.get('pdfTrail')).pdfTrail?.[0]?.urls[0] || '');
  check('opening the popup on an article remembers which article its PDF belongs to', /\.pdf$/.test(pdfUrl), pdfUrl);
  const viewer = await ctx.newPage();
  await viewer.goto(pdfUrl).catch(() => {});
  await viewer.waitForTimeout(1500);
  const viewerTab = await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u }))[0]?.id ?? null, pdfUrl);
  const onPdf = await openPopup(viewerTab, pdfUrl);
  await onPdf.waitForSelector('#title', { timeout: 10000 }).catch(() => {});
  const pdfNoteSays = await onPdf.textContent('#note');
  check('a PDF open in the browser is recognised, with the title of its article', /这是一份 PDF|A PDF:/.test(pdfNoteSays) && !/\.pdf/.test(await onPdf.textContent('#title')), pdfNoteSays);
  await onPdf.evaluate(() => {
    window.close = () => {};
    window.__opened = [];
    chrome.tabs.create = async (t) => { window.__opened.push(t.url); return {}; };
    window.navigator.clipboard.write = async ([item]) => { window.__text = await (await item.getType('text/plain')).text(); };
  });
  await onPdf.click('[data-ask="method"]').catch(() => {});
  await onPdf.waitForFunction(() => window.__opened.length > 0 || document.querySelector('#problem:not([hidden])'), null, { timeout: 30000 }).catch(() => {});
  const onPdfGot = await onPdf.evaluate(() => ({ opened: window.__opened, text: window.__text || '', problem: document.querySelector('#problem').textContent }));
  check('asking on the open PDF takes its text along', onPdfGot.opened.join() === 'https://claude.ai/new' && /Page 12 line 40 says/.test(onPdfGot.text), JSON.stringify({ ...onPdfGot, text: onPdfGot.text.slice(0, 200) }));
  await onPdf.close();
  await viewer.close();
  const copyElsewhere = await askInPopup(PUBMED_FREE_URL);
  check('a free PDF on another supported site is fetched by the background and read', copyElsewhere.got.opened.join() === 'https://claude.ai/new' && /Page 12 line 40 says/.test(copyElsewhere.got.text), JSON.stringify({ ...copyElsewhere.got, text: copyElsewhere.got.text.slice(0, 200) }));
  await copyElsewhere.tab.close();
  const locked = await askInPopup(LOCKED_URL);
  check('a paid article: signing in is what the main button offers', /登录|Sign in/.test(locked.got.offered) && locked.got.opened.join() === SIGN_IN, JSON.stringify({ ...locked.got, text: '' }));
  await locked.tab.close();
  // 摘要页旁边开着有全文的出版商页面：直接用那一页的
  const beside = await ctx.newPage();
  await beside.goto(NATURE_URL);
  const abstractTab = await ctx.newPage();
  await abstractTab.goto(PUBMED_NEAR_URL);
  await abstractTab.waitForTimeout(500);
  const near = await openPopup(await sw.evaluate(async (u) => (await chrome.tabs.query({ url: u }))[0].id, PUBMED_NEAR_URL), PUBMED_NEAR_URL);
  await near.evaluate(() => {
    window.close = () => {};
    window.__opened = [];
    chrome.tabs.create = async (t) => { window.__opened.push(t.url); return {}; };
    window.navigator.clipboard.write = async ([item]) => { window.__text = await (await item.getType('text/plain')).text(); };
  });
  const nearNote = await near.textContent('#note');
  await near.click('[data-ask="method"]');
  await near.waitForFunction(() => window.__opened.length > 0 || document.querySelector('#problem:not([hidden])'), null, { timeout: 30000 }).catch(() => {});
  const nearText = await near.evaluate(() => window.__text || '');
  check('an abstract page uses the full text open in another tab', /nature\.com/.test(nearNote) && /AlphaFold/.test(nearText) && nearText.length > 3000, JSON.stringify({ nearNote, length: nearText.length, start: nearText.slice(0, 200) }));
  await near.close();
  await abstractTab.close();
  await beside.close();
  check('asking with a PDF saves no file', (await finished()).length === filesBefore);
  // 网页上的按钮保存同一篇：没有全文，点一下改存 PDF 里的文字
  const cardTab = await ctx.newPage();
  await cardTab.goto(PDF_ONLY_URL);
  const cardBall = cardTab.locator('#journal-md-page-button');
  await cardBall.locator('.ball').click({ timeout: 15000 });
  await cardBall.locator('.card .does .main').click({ timeout: 20000 }).catch(() => {});
  await cardBall.locator('.card[data-tone="good"]').waitFor({ timeout: 30000 }).catch(() => {});
  const cardSaved = await cardBall.locator('.card').textContent();
  await cardTab.waitForTimeout(500);
  const afterCard = await finished();
  const cardNote = afterCard.slice().sort((x, y) => String(x.startTime).localeCompare(String(y.startTime))).pop();
  check('saving from the page card takes the text of the PDF', afterCard.length === filesBefore + 1 && /\(PDF\)\.md/.test(cardSaved) && /Page 12 line 40 says/.test(fs.readFileSync(cardNote.filename, 'utf8')), cardSaved);
  await cardTab.close();
  await sw.evaluate(() => { chrome.tabs.create = globalThis.realCreate; return chrome.storage.local.remove('askSite'); });
  articlePdf = plainPdf;

  // PDF 解析（Simon 10-30 18:06）：没有启用开关、没有确认、不申请权限——给所选后端填了 Token 就有按钮，点了直接发（发给上面模拟的后端）
  await sw.evaluate(() => chrome.storage.local.set({ pdfSettings: { provider: 'paddleocr', tokens: { paddleocr: 'e2e-placeholder' } } }));
  const closed = await ctx.newPage();
  await closed.goto(NATURE_CLOSED_URL);
  await closed.waitForTimeout(500);
  const closedTab = await sw.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, NATURE_CLOSED_URL);
  const np = await openPopup(closedTab, NATURE_CLOSED_URL);
  await np.waitForSelector('#pdf', { timeout: 3000 }).catch(() => {});
  check('PDF: button offered once the selected backend has a token', /识别 PDF|Read PDF/.test(await np.textContent('#pdf')), await np.textContent('#pdf'));
  // 第二道保险：ctx.route 不一定拦得到 service worker 的请求，这里在后台里直接替换 fetch，PDF 后端一律回同样的 401，
  // 保证无论如何都不会访问真实的 PaddleOCR / MinerU（vendored http.js 每次调用时才读 globalThis.fetch）
  await sw.evaluate(() => {
    const orig = globalThis.fetch.bind(globalThis);
    globalThis.__jmdPdfHits = [];
    globalThis.__jmdOrigFetch = orig;
    globalThis.fetch = (input, init) => {
      const u = String((input && input.url) || input);
      if (/paddleocr\.aistudio-app\.com|bcebos\.com|mineru\.net|openxlab\.org\.cn/.test(u)) {
        globalThis.__jmdPdfHits.push(u);
        return Promise.resolve(new Response(JSON.stringify({ code: 401, msg: 'e2e mock: unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } }));
      }
      return orig(input, init);
    };
  });
  await np.click('#pdf');
  await np.waitForSelector('#pdf-task .bad', { timeout: 15000 }).catch(() => {});
  const swPdfHits = await sw.evaluate(() => { globalThis.fetch = globalThis.__jmdOrigFetch; return globalThis.__jmdPdfHits; });
  const allPdfHits = [...swPdfHits, ...pdfBackendHits];
  check('PDF: non-OA article is sent straight away to the (mocked) backend', allPdfHits.length >= 1 && /paddleocr\.aistudio-app\.com/.test(allPdfHits[0]), JSON.stringify(allPdfHits.slice(0, 2)));
  check('PDF: backend refusal is shown clearly', /PaddleOCR rejected the key/.test(await np.textContent('#pdf-task')), await np.textContent('#pdf-task'));
  check('fix2c: nothing called permissions.request in the popup', (await np.evaluate(() => window.__permCalls.length)) === 0);
  const npNoToken = await (async () => {
    await sw.evaluate(() => chrome.storage.local.set({ pdfSettings: { provider: 'paddleocr', tokens: {} } }));
    return openPopup(closedTab, NATURE_CLOSED_URL);
  })();
  await npNoToken.waitForTimeout(500);
  check('PDF: no token → no PDF button', !(await npNoToken.isVisible('#pdf')));
  await sw.evaluate(() => chrome.storage.local.remove(['pdfSettings', 'pdfTask']));

  check('no console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no real network requests left the browser', external.length === 0, external.slice(0, 5).join(', '));

  await ctx.close();
  console.log(failures ? `\n${failures} check(s) failed` : '\nall smoke checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
