// XML / HTML 通用的 DOM 小工具：只按 localName 匹配，避开 JATS 的命名空间前缀（mml:、xlink:、ali:）。
// 直接沿 firstChild / nextSibling 遍历，避免 getElementsByTagName('*') 导致的 O(N^2) 分配与全树扫描。

export const XLINK_NS = 'http://www.w3.org/1999/xlink';

export function ln(el) {
  if (!el) return '';
  if (el._ln !== undefined) return el._ln;
  const raw = el.localName || el.nodeName || '';
  if (!raw) return '';
  const colon = raw.indexOf(':');
  return (colon >= 0 ? raw.slice(colon + 1) : raw).toLowerCase();
}

export function kids(el, ...names) {
  const out = [];
  if (!el) return out;
  const nlen = names.length;
  const first = el.firstChild;
  if (first !== undefined) {
    if (nlen === 0) {
      for (let n = first; n; n = n.nextSibling) {
        if (n.nodeType === 1) out.push(n);
      }
    } else if (nlen === 1) {
      const target = names[0];
      for (let n = first; n; n = n.nextSibling) {
        if (n.nodeType === 1 && ln(n) === target) out.push(n);
      }
    } else {
      for (let n = first; n; n = n.nextSibling) {
        if (n.nodeType === 1 && names.includes(ln(n))) out.push(n);
      }
    }
    return out;
  }
  const list = el.childNodes;
  if (!list) return out;
  for (let i = 0; i < list.length; i += 1) {
    const n = list[i];
    if (n.nodeType === 1 && (nlen === 0 || names.includes(ln(n)))) out.push(n);
  }
  return out;
}

export function child(el, ...names) {
  if (!el) return null;
  const nlen = names.length;
  const first = el.firstChild;
  if (first !== undefined) {
    if (nlen === 0) {
      for (let n = first; n; n = n.nextSibling) {
        if (n.nodeType === 1) return n;
      }
    } else if (nlen === 1) {
      const target = names[0];
      for (let n = first; n; n = n.nextSibling) {
        if (n.nodeType === 1 && ln(n) === target) return n;
      }
    } else {
      for (let n = first; n; n = n.nextSibling) {
        if (n.nodeType === 1 && names.includes(ln(n))) return n;
      }
    }
    return null;
  }
  const list = el.childNodes;
  if (!list) return null;
  for (let i = 0; i < list.length; i += 1) {
    const n = list[i];
    if (n.nodeType === 1 && (nlen === 0 || names.includes(ln(n)))) return n;
  }
  return null;
}

export function findAll(el, ...names) {
  const out = [];
  if (!el || names.length === 0) return out;
  if (el.firstChild !== undefined) {
    const nlen = names.length;
    const target = names[0];
    // Iterative document-order traversal (immune to stack overflow on deeply nested DOMs)
    let cur = el.firstChild;
    while (cur) {
      if (cur.nodeType === 1) {
        if (nlen === 1 ? ln(cur) === target : names.includes(ln(cur))) out.push(cur);
        if (cur.firstChild) {
          cur = cur.firstChild;
          continue;
        }
      }
      while (cur && cur !== el && !cur.nextSibling) cur = cur.parentNode;
      if (!cur || cur === el) break;
      cur = cur.nextSibling;
    }
    return out;
  }
  if (!el.getElementsByTagName) return out;
  const all = el.getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) {
    if (names.includes(ln(all[i]))) out.push(all[i]);
  }
  return out;
}

export function find(el, ...names) {
  if (!el || names.length === 0) return null;
  if (el.firstChild !== undefined) {
    const nlen = names.length;
    const target = names[0];
    let cur = el.firstChild;
    while (cur) {
      if (cur.nodeType === 1) {
        if (nlen === 1 ? ln(cur) === target : names.includes(ln(cur))) return cur;
        if (cur.firstChild) {
          cur = cur.firstChild;
          continue;
        }
      }
      while (cur && cur !== el && !cur.nextSibling) cur = cur.parentNode;
      if (!cur || cur === el) break;
      cur = cur.nextSibling;
    }
    return null;
  }
  if (!el.getElementsByTagName) return null;
  const all = el.getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) if (names.includes(ln(all[i]))) return all[i];
  return null;
}

export function attr(el, name) {
  if (!el || !el.getAttribute) return '';
  if (name === 'href') {
    return el.getAttributeNS && el.getAttributeNS(XLINK_NS, 'href')
      || el.getAttribute('xlink:href') || el.getAttribute('href') || '';
  }
  return el.getAttribute(name) || '';
}

export function textOf(el) {
  return ((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
}

export function closestByName(el, ...names) {
  let cur = el && el.parentNode;
  while (cur && cur.nodeType === 1) {
    if (names.includes(ln(cur))) return cur;
    cur = cur.parentNode;
  }
  return null;
}

export function resolveUrl(href, base) {
  if (!href) return '';
  try {
    return new URL(href, base || undefined).href;
  } catch (_) {
    return /^https?:\/\//i.test(href) ? href : '';
  }
}
