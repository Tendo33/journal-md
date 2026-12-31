// 出版商页面没有给正文时，看它是不是写明了要登录：写明了才说，不猜。
const VIA_INSTITUTION = /\b(?:log ?in|sign ?in|access)\b.{0,30}\binstitution|\binstitutional (?:log ?in|sign ?in|access)\b/i;

const secure = (href, base) => {
  try { const url = new URL(href, base); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; }
};

/**
 * 只在页面没有正文时问
 * @param {Document} doc
 * @param {string} base 页面地址
 * @returns {{ signIn: string }|null} signIn：页面自己给的机构登录地址，登录后会回到这一篇；没找到就是空
 */
export function signInWall(doc, base) {
  const told = doc.querySelector('meta[name="access" i][content="No" i]');
  const paid = [...doc.querySelectorAll('script[type="application/ld+json"]')].some((x) => /"isAccessibleForFree"\s*:\s*"?false/i.test(x.textContent));
  if (!told && !paid) return null;
  // 页眉页脚里的登录入口每一页都有，不说明这一篇要登录
  const link = [...doc.querySelectorAll('a[href]')].find((a) => VIA_INSTITUTION.test(a.textContent.replace(/\s+/g, ' ')) && !a.closest('header, nav, footer') && secure(a.getAttribute('href'), base));
  return told || link ? { signIn: link ? secure(link.getAttribute('href'), base) : '' } : null;
}
