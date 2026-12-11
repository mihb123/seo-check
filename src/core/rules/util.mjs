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

const AUTH_PATH = /\/(login|log-in|signin|sign-in|signup|sign-up|register|logout|auth|account|my-account|password|forgot-password|reset-password|dang-nhap|dang-ky|dang-xuat|quen-mat-khau|dat-lai-mat-khau|tai-khoan|xac-thuc)(\/|$)/i;

export const isAuthPath = (url) => AUTH_PATH.test(new URL(url).pathname);

export function isAuthRedirect(url, res) {
  const first = res.chain?.[0];
  if (!first || ![302, 303, 307].includes(first.status) || !res.finalUrl) return false;
  const src = new URL(url);
  const dst = new URL(res.finalUrl);
  if ([...dst.searchParams.values()].some((v) => v === src.pathname || v === src.pathname + src.search || v === src.href)) return true;
  return isAuthPath(res.finalUrl);
}

const PAGINATION = new Set(["page", "p", "pg", "paged", "trang", "offset", "start"]);

export function paramVariant(url, canonical) {
  const u = new URL(url);
  const c = new URL(canonical);
  if (u.origin !== c.origin || u.pathname !== c.pathname || !u.search) return null;
  for (const [k, v] of c.searchParams) if (u.searchParams.get(k) !== v) return null;
  const extra = [...u.searchParams.keys()].filter((k) => !c.searchParams.has(k));
  if (!extra.length) return null;
  return extra.some((k) => PAGINATION.has(k.toLowerCase())) ? "pagination" : "variant";
}
