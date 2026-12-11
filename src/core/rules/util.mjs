export const DOC = "https://developers.google.com/search/docs";

export const indexablePages = (ctx) => ctx.htmlPages.filter((p) => p.indexable);

export function each(pages, fn) {
  const out = [];
  for (const p of pages) {
    const r = fn(p);
    if (!r) continue;
    for (const d of Array.isArray(r) ? r : [r]) out.push({ url: p.url, detail: d === true ? "" : d });
  }
  return out;
}

export const short = (s, n = 70) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export const VALID_HREFLANG = /^(x-default|[a-z]{2,3}(-([a-z]{4}))?(-([a-z]{2}|\d{3}))?)$/i;

export const GENERIC_ANCHORS = new Set([
  "click here", "here", "read more", "more", "learn more", "link", "this", "this page", "details", "continue", "go",
  "xem thêm", "tại đây", "ở đây", "bấm vào đây", "nhấn vào đây", "click vào đây", "chi tiết", "xem", "đọc thêm", "tiếp", "link này",
]);
