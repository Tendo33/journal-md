// 图片和附件链接。Europe PMC 的 /articles/{PMCID}/bin/{file} 返回 403（QA JM-02）。PMC 网站自己的 instance 地址能用，
// 但有的网络整个连不上 ncbi.nlm.nih.gov，笔记里的图就一张也打不开。全文 XML 都来自开放获取的那部分论文，
// 它们的图和附件 PMC 另外公开放在 AWS（https://pmc.ncbi.nlm.nih.gov/tools/pmcaws/），文件名和 XML 里写的一样：
//   https://pmc-oa-opendata.s3.amazonaws.com/PMC7095418.1/41586_2020_2012_Fig1_HTML.jpg
// 2027-01-01 抽查 42 篇（2009–2026 年，含多版本的）：323 张图、388 个附件都在。XML 里没写扩展名的图片补 .jpg。
// 这些链接只写进 Markdown，扩展从不下载它们。
import { normalizePmcid } from './ids.js';

const OPEN_DATA = 'https://pmc-oa-opendata.s3.amazonaws.com/';

/** version：同一篇的第几版（F1000Research 这类期刊每版的图名都不同） */
export function pmcAssetUrl(pmcid, href, kind = 'image', version = 1) {
  if (!href) return '';
  if (/^https?:\/\//i.test(href)) return rewriteAssetUrl(href);
  const id = normalizePmcid(pmcid);
  if (!id) return '';
  const file = kind === 'image' && !/\.[a-z0-9]{2,4}$/i.test(href) ? `${href}.jpg` : href;
  return `${OPEN_DATA}${id}.${version || 1}/${encodeURI(file).replace(/\(/g, '%28').replace(/\)/g, '%29')}`;
}

/** AWS 上的图在 PMC 网站上的地址。AWS 不给 CORS 头、类型也写成 octet-stream：取回来打包、在标签页里打开看，都得用 PMC 的。别的地址返回 '' */
export function pmcSiteUrl(url) {
  const m = String(url || '').startsWith(OPEN_DATA) && /^PMC(\d+)\.\d+\/(.+)$/.exec(url.slice(OPEN_DATA.length));
  return m ? `https://pmc.ncbi.nlm.nih.gov/articles/instance/${m[1]}/bin/${m[2]}` : '';
}

/** 网页上写着的 Europe PMC bin 地址打不开，改写成 PMC instance 地址（这篇不一定开放获取，AWS 上不一定有）；其他地址原样返回 */
export function rewriteAssetUrl(url) {
  const m = String(url || '').match(/^https?:\/\/(?:www\.)?europepmc\.org\/articles\/(PMC\d+)\/bin\/([^?#]+)$/i);
  if (!m) return url;
  return `https://pmc.ncbi.nlm.nih.gov/articles/instance/${m[1].slice(3)}/bin/${m[2]}`;
}
