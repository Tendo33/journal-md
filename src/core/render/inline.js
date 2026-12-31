// Inline[] → Markdown / HTML。
import { cleanLatexFormula, stripTexDocument } from '../math/clean-latex.js';

/** 转义会被 Markdown 误解析的字符；词内下划线（snake_case）不转义 */
export function escapeMarkdown(s) {
  return String(s)
    .replace(/\\/g, '\\\\')
    .replace(/([`*[\]$])/g, '\\$1')
    .replace(/(^|[^\p{L}\p{N}])_|_(?=[^\p{L}\p{N}]|$)/gu, (m) => m.replace('_', '\\_'))
    .replace(/<(?=[A-Za-z/!?])/g, '\\<')
    .replace(/~~/g, '\\~\\~');
}

/** 行首会变成标题、引用、列表的字符 */
export function escapeLineStart(line) {
  return line
    .replace(/^(\s*)(#{1,6}\s)/, '$1\\$2')
    .replace(/^(\s*)>/, '$1\\>')
    .replace(/^(\s*)([-+]\s)/, '$1\\$2')
    .replace(/^(\s*)(\d+)([.)]\s)/, '$1$2\\$3');
}

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 公式没取到时留在原位的标记：读的人（和 AI）能看出这里少了东西 */
export const MISSING_FORMULA = '[formula missing]';

export function texForMarkdown(tex) {
  // 公式里剩下的未转义 $ 只可能是定界符（字面美元符号在 TeX 里写作 \$），直接去掉，不能再转义成 \$（审查 N-10）
  return cleanLatexFormula(stripTexDocument(tex)).replace(/(^|[^\\])\$+/g, '$1');
}

function wrap(marker, inner) {
  // 强调符号不能紧贴空白：把首尾空白移到外面
  const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!m[2]) return inner;
  return `${m[1]}${marker}${m[2]}${marker}${m[3]}`;
}

/** Markdown 链接目标里的括号和空白必须编码，否则不配对的「)」会截断链接（审查 N-C） */
export function encodeLinkTarget(u) {
  // encodeURIComponent 不编码括号，所以手写百分号编码
  return String(u || '').trim().replace(/[()\s<>]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
}

/** 外部链接：只放行 http(s) / mailto / ftp；ZIP 里的相对路径（images/…）也放行 */
export function safeUrl(href) {
  const u = String(href || '').trim();
  if (!/^(https?:|mailto:|ftp:)/i.test(u) && !/^images\/[^:]+$/.test(u)) return '';
  return encodeLinkTarget(u);
}

/**
 * 结束的 $ 后面紧跟数字时，Obsidian 等不认它是公式（「4.96e$-$3」）：把后面的数字并进公式，成为「4.96e$-3$」
 */
function joinDigits(inlines) {
  const out = [];
  for (const n of inlines || []) {
    const last = out[out.length - 1];
    const digits = last && last.t === 'math' && n.t === 'text' && (n.v.match(/^\d+(?:\.\d+)?/) || [])[0];
    if (digits) out.splice(-1, 1, { ...last, tex: `${last.tex}${digits}` }, { ...n, v: n.v.slice(digits.length) });
    else out.push(n);
  }
  return out;
}

/**
 * @param {Array} inlines
 * @param {{ citeNumber:(rid:string)=>number|null, includeImages?:boolean }} ctx
 */
export function renderInlines(inlines, ctx) {
  const parts = joinDigits(inlines).map((n) => ({ marker: MARKERS[n.t], math: n.t === 'math', md: renderInline(n, ctx) })).filter((p) => p.md);
  return parts.reduce((out, p, i) => {
    // 紧挨着的两个公式要隔开：$a$$b$ 中间的 $$ 会被当成独立公式的开头
    if (p.math && parts[i - 1]?.math) return out + ' ' + p.md;
    if (!p.marker) return out + p.md;
    // 相邻的 * 和 ** 会连成一串，要看里面的文字
    const before = parts[i - 1]?.marker ? out.replace(STARS_END, '') : out;
    const after = parts[i + 1]?.marker ? parts[i + 1].md.replace(STARS_START, '') : parts[i + 1]?.md || '';
    return out + spaceEmphasis(p.md, p.marker, before, after);
  }, '');
}

const MARKERS = { em: '*', strong: '**' };
const STARS_START = /^\*+/;
const STARS_END = /(?<!\\)\*+$/;
const PUNCT_START = /^[\p{P}\p{S}]/u;
const PUNCT_END = /[\p{P}\p{S}]$/u;
const WORD_START = /^[^\s\p{P}\p{S}]/u;
const WORD_END = /[^\s\p{P}\p{S}]$/u;

/** CommonMark 里「标点 + ** + 文字」不能结束粗体（**Methods:**We 会露出星号），这时在外侧补一个空格 */
function spaceEmphasis(md, marker, before, after) {
  if (!md.startsWith(marker) && !md.endsWith(marker)) return md;
  const open = md.startsWith(marker) && PUNCT_START.test(md.replace(STARS_START, '')) && WORD_END.test(before);
  const close = md.endsWith(marker) && PUNCT_END.test(md.replace(STARS_END, '')) && WORD_START.test(after);
  return `${open ? ' ' : ''}${md}${close ? ' ' : ''}`;
}

function renderInline(n, ctx) {
  switch (n.t) {
  case 'text':
    return escapeMarkdown(n.v.replace(/\s+/g, ' '));
  case 'em':
    return wrap('*', renderInlines(n.c, ctx));
  case 'strong':
    return wrap('**', renderInlines(n.c, ctx));
  case 'underline':
    return renderInlines(n.c, ctx);
  case 'sup': {
    const inner = renderInlines(n.c, ctx);
    // 上标里只有引用标记时直接输出 [^n]，不再包 <sup>
    if (/^(\[\^\d+\][\s,–-]*)+$/.test(inner.trim())) return inner.trim();
    return inner.trim() ? `<sup>${inner.trim()}</sup>` : '';
  }
  case 'sub': {
    const inner = renderInlines(n.c, ctx);
    return inner.trim() ? `<sub>${inner.trim()}</sub>` : '';
  }
  case 'code':
    return n.v.includes('`') ? `\`\` ${n.v} \`\`` : `\`${n.v}\``;
  case 'br':
    return '<br>';
  case 'math': {
    const tex = texForMarkdown(n.tex);
    return tex ? `$${tex}$` : '';
  }
  case 'mathMissing':
    return escapeMarkdown(MISSING_FORMULA);
  case 'mathImage':
    return n.src ? `![equation (image)](${ctx.asset ? ctx.asset(n.src) : safeUrl(n.src)})` : '';
  case 'link': {
    const label = renderInlines(n.c, ctx).trim();
    const url = safeUrl(n.href);
    if (!url) return label;
    if (!label || label === url) return `<${url}>`;
    return `[${label}](${url})`;
  }
  case 'cite': {
    const num = ctx.citeNumber ? ctx.citeNumber(n.rid) : null;
    const label = renderInlines(n.c, ctx).trim();
    if (!num) return label;
    ctx.cited && ctx.cited.add(num);
    // 「1–3」只链到第一条（PLOS）：按序号展开成 [^1][^2][^3]，范围过大时不展开
    const range = label.replace(/\\/g, '').match(/^[[(]?(\d+)\s*[–-]\s*(\d+)[\])]?$/);
    if (range && Number(range[2]) > Number(range[1]) && Number(range[2]) - Number(range[1]) <= 20 && ctx.citeNumberByLabel) {
      const nums = [];
      for (let k = Number(range[1]); k <= Number(range[2]); k += 1) nums.push(k === Number(range[1]) ? num : ctx.citeNumberByLabel(String(k)));
      if (nums.every(Boolean)) {
        nums.forEach((x) => ctx.cited && ctx.cited.add(x));
        return nums.map((x) => `[^${x}]`).join('');
      }
    }
    // 纯数字引用（"12"、"[12]"、"(12)"）直接换成脚注；作者-年份格式（含只有年份的「1988」「2010a」）保留原文再加脚注
    const plain = label.replace(/\\/g, '');
    if (!label || (/^[[(]?\d+(?:\s*[,–-]\s*\d+)*[\])]?$/.test(plain) && !/^(1[5-9]|20)\d\d[a-z]?$/.test(plain))) return `[^${num}]`;
    return `${label}[^${num}]`;
  }
  default:
    return renderInlines(n.c || [], ctx);
  }
}

const FOOTNOTE_GROUP = /(?:\\\[|\()((?:\[\^\d+\])(?:[\s,;–-]*\[\^\d+\])*)(?:\\\]|\))/g;

/** 只包着脚注的方括号或圆括号去掉：\[[^1], [^2]\] → [^1], [^2] */
export function unwrapFootnoteGroups(md) {
  return md.replace(FOOTNOTE_GROUP, '$1');
}

/** HTML 表格单元格内的行内内容（原样 HTML 表格里 Markdown 不会被解析） */
export function renderInlinesHtml(inlines, ctx) {
  return joinDigits(inlines).map((n) => {
    switch (n.t) {
    case 'text': return escapeHtml(n.v.replace(/\s+/g, ' '));
    case 'em': return `<em>${renderInlinesHtml(n.c, ctx)}</em>`;
    case 'strong': return `<strong>${renderInlinesHtml(n.c, ctx)}</strong>`;
    case 'sup': return `<sup>${renderInlinesHtml(n.c, ctx)}</sup>`;
    case 'sub': return `<sub>${renderInlinesHtml(n.c, ctx)}</sub>`;
    case 'code': return `<code>${escapeHtml(n.v)}</code>`;
    case 'br': return '<br>';
    case 'math': return escapeHtml(`$${texForMarkdown(n.tex)}$`);
    case 'mathMissing': return MISSING_FORMULA;
    case 'mathImage': return n.src ? `<img src="${escapeHtml(ctx.asset ? ctx.asset(n.src) : safeUrl(n.src))}" alt="equation (image)">` : '';
    case 'link': {
      const url = safeUrl(n.href);
      const label = renderInlinesHtml(n.c, ctx);
      return url ? `<a href="${escapeHtml(url)}">${label || escapeHtml(url)}</a>` : label;
    }
    case 'cite': {
      const num = ctx.citeNumber ? ctx.citeNumber(n.rid) : null;
      if (num && ctx.cited) ctx.cited.add(num);
      const label = renderInlinesHtml(n.c, ctx);
      return num && !/^\[?\d+\]?$/.test(label.trim()) ? `${label} [${num}]` : (num ? `[${num}]` : label);
    }
    default: return renderInlinesHtml(n.c || [], ctx);
    }
  }).join('');
}
