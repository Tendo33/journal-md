// LaTeX 清理规则。cleanLatexFormula / splitDollarsInTextGroups 移植自
// arxiv-md src/content/ar5iv-math.js（origin/main b2dc3a0），去掉了 ar5iv 专有部分；
// stripTexDocument 是 journal-md 新增：PMC/Europe PMC 的 JATS <tex-math> 常带整份 LaTeX 文档外壳。

/** 去掉 \documentclass … \begin{document} … \end{document} 外壳和外层 $ / $$ / \[ \] / \( \) 定界符 */
export function stripTexDocument(tex) {
  let s = String(tex || '');
  const m = s.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  if (m) s = m[1];
  s = s.replace(/\\(?:documentclass|usepackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/g, '');
  s = s.replace(/\\(?:setlength|addtolength)\s*\{[^}]*\}\s*\{[^}]*\}/g, '');
  s = s.trim();
  // 只有内部再没有未转义的 $ 时才剥外层定界符（"$a$ and $b$" 不是一整个公式）
  const bare = (x) => !/(^|[^\\])\$/.test(x);
  for (;;) {
    const before = s;
    if (/^\$\$[\s\S]*\$\$$/.test(s) && s.length > 3 && bare(s.slice(2, -2))) s = s.slice(2, -2).trim();
    else if (/^\$[\s\S]*\$$/.test(s) && s.length > 1 && bare(s.slice(1, -1))) s = s.slice(1, -1).trim();
    else if (/^\\\[[\s\S]*\\\]$/.test(s)) s = s.slice(2, -2).trim();
    else if (/^\\\([\s\S]*\\\)$/.test(s)) s = s.slice(2, -2).trim();
    if (s === before) break;
  }
  // \begin{equation}…\end{equation}（含 *）在 $$ 里不合法，换成内容本身
  s = s.replace(/^\\begin\{(equation\*?|displaymath)\}([\s\S]*)\\end\{\1\}$/, '$2').trim();
  return s;
}

const TEXT_GROUP_RE = /\\(?:text|textrm|textbf|textit|texttt|textsf|mbox)\s*\{/g;

function splitDollarsInTextGroups(latex) {
  if (!latex.includes('$')) return latex;
  let out = '';
  let last = 0;
  TEXT_GROUP_RE.lastIndex = 0;
  let match;
  while ((match = TEXT_GROUP_RE.exec(latex))) {
    const cmd = match[0].replace(/\s*\{$/, '');
    const start = match.index + match[0].length;
    let depth = 1;
    let i = start;
    for (; i < latex.length && depth > 0; i += 1) {
      if (latex[i] === '\\') { i += 1; continue; }
      if (latex[i] === '{') depth += 1;
      else if (latex[i] === '}') depth -= 1;
    }
    if (depth !== 0) break;
    const body = latex.slice(start, i - 1);
    const fixed = body.replace(/\$([^$]*)\$/g, (_, m) => `}${m}${cmd}{`);
    out += latex.slice(last, start) + fixed + '}';
    last = i;
    TEXT_GROUP_RE.lastIndex = i;
  }
  return out + latex.slice(last);
}

/**
 * 去掉一个命令，只留 inner 返回的内容。前面是 \cdot 这类命令、后面是字母时留一个空格，
 * 否则 \cdot\textcolor{red}{x} 会粘成 \cdotx。
 */
function dropCommand(latex, re, inner = () => '') {
  return latex.replace(re, (match, ...rest) => {
    const [offset, whole] = rest.slice(-2);
    const kept = inner(...rest);
    const next = kept || whole.slice(offset + match.length);
    return /\\[a-zA-Z]+$/.test(whole.slice(0, offset)) && /^[a-zA-Z]/.test(next) ? ` ${kept}` : kept;
  });
}

const GREEK = 'alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|varpi|rho|varrho|sigma|varsigma|tau|upsilon|phi|varphi|chi|psi|omega';
const UPRIGHT_GREEK = new RegExp(`\\\\up(${GREEK})(?![a-zA-Z])`, 'g'); // upgreek 宏包的直立希腊字母
const UPRIGHT_CAPITAL = /\\Up(gamma|delta|theta|lambda|xi|pi|sigma|upsilon|phi|psi|omega)(?![a-zA-Z])/g;
const BARE_OPERATOR = /([_^])\s*\\(arccos|arcsin|arctan|arg|cos|cosh|cot|coth|csc|deg|det|dim|exp|gcd|hom|inf|ker|lg|lim|liminf|limsup|ln|log|max|min|Pr|sec|sin|sinh|sup|tan|tanh)(?![a-zA-Z])/g;

/** 清理 KaTeX/MathJax 不支持的命令（颜色、字号、交叉引用等） */
export function cleanLatexFormula(latex) {
  let result = String(latex || '');

  result = result.replace(/\\definecolor\s*(?:\[[^\]]*\])?\s*\{[^}]*\}\s*\{[^}]*\}(?:\s*\{[^}]*\})?/g, '');
  result = dropCommand(result, /\\color\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/g);
  result = dropCommand(result, /\\textcolor\s*\{[^}]*\}\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (content) => content);

  const fontSizeCommands = ['\\footnotesize', '\\scriptsize', '\\tiny', '\\small', '\\normalsize',
    '\\large', '\\Large', '\\LARGE', '\\huge', '\\Huge', '\\bigskip', '\\medskip', '\\smallskip'];
  fontSizeCommands.forEach((cmd) => {
    result = dropCommand(result, new RegExp(cmd.replace(/\\/g, '\\\\') + '(?:\\s+|(?=\\\\)|(?=[^a-zA-Z])|$)', 'g'));
  });

  result = result.replace(/\\mbox\s*\{([^}]*)\}/g, '\\text{$1}');
  result = result.replace(/\\textsc\b/g, '\\text');
  result = result.replace(/\\varvec(?![a-zA-Z])/g, '\\boldsymbol'); // Springer 自己的粗斜体命令
  result = result.replace(UPRIGHT_GREEK, '\\$1').replace(UPRIGHT_CAPITAL, (_, name) => `\\${name[0].toUpperCase()}${name.slice(1)}`);
  result = result.replace(BARE_OPERATOR, '$1{\\$2}'); // T_\min：KaTeX 要写成 T_{\min}
  result = result.replace(/^\s*\}\{\}/, ''); // PeerJ 的公式开头多出来的半个括号
  result = result.replace(/~?\\(?:eqref|ref|autoref|cref|Cref|label)\s*\{[^}]*\}/g, '');
  result = result.replace(/\\begin\{(array|tabular)\}\s*\[\s*\]/g, '\\begin{$1}');
  // Springer、BMC 的列格式写成 *{20}l（20 列都靠左），KaTeX 不认：展开。多出来的空列不显示
  result = result.replace(/(\\begin\{array\}\s*\{[^{}]*)\*\{(\d{1,2})\}(?:\{([lcr|\s]+)\}|([lcr]))/g, (_, before, n, group, one) => before + (group || one).repeat(Number(n)));
  result = splitDollarsInTextGroups(result);
  result = result.replace(/\\text(?:rm|bf|it|tt|sf)?\s*\{\s*\}/g, '');

  // 公式里的换行会打断 Markdown 段落（行内公式）或 $$ 块，统一压成空格
  result = result.replace(/\s*\n\s*/g, ' ');
  result = result.replace(/\s{2,}/g, ' ').trim();
  return result;
}
