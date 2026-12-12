import { canonicalOf, noindexOf, robotsDirectives, SLOW_TTFB, stripHash } from "../crawl.mjs";
import { isAllowed } from "../robots.mjs";
import { validLastmod } from "../sitemap.mjs";
import { checkNode, contextOk, hasSearchAction, walk } from "./schema.mjs";
import { DOC, each, GENERIC_ANCHORS, isAuthPath, isAuthRedirect, paramVariant, short, VALID_HREFLANG } from "./util.mjs";
import { SERP, textWidth } from "../serp.mjs";
import { AI_DOC, articleInfo, bingDirectives } from "../ai.mjs";

const D = {
  how: `${DOC}/fundamentals/how-search-works`,
  googlebot: `${DOC}/crawling-indexing/googlebot`,
  robotsCreate: "https://developers.google.com/crawling/docs/robots-txt/create-robots-txt",
  specialTags: `${DOC}/crawling-indexing/special-tags`,
  starter: `${DOC}/fundamentals/seo-starter-guide`,
  tech: `${DOC}/essentials/technical`,
  http: "https://developers.google.com/crawling/docs/troubleshooting/http-status-codes",
  redirects: `${DOC}/crawling-indexing/site-move-with-url-changes`,
  redirectTypes: `${DOC}/crawling-indexing/301-redirects`,
  robotsIntro: `${DOC}/crawling-indexing/robots/intro`,
  robotsSpec: "https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec",
  robotsMeta: `${DOC}/crawling-indexing/robots-meta-tag`,
  blockIndexing: `${DOC}/crawling-indexing/block-indexing`,
  sitemap: `${DOC}/crawling-indexing/sitemaps/build-sitemap`,
  canonical: `${DOC}/crawling-indexing/consolidate-duplicate-urls`,
  canonicalWhy: `${DOC}/crawling-indexing/canonicalization`,
  hreflang: `${DOC}/specialty/international/localized-versions`,
  title: `${DOC}/appearance/title-link`,
  snippet: `${DOC}/appearance/snippet`,
  images: `${DOC}/appearance/google-images`,
  links: `${DOC}/crawling-indexing/links-crawlable`,
  qualify: `${DOC}/crawling-indexing/qualify-outbound-links`,
  url: `${DOC}/crawling-indexing/url-structure`,
  sd: `${DOC}/appearance/structured-data/intro-structured-data`,
  sdGeneral: `${DOC}/appearance/structured-data/sd-policies`,
  siteNames: `${DOC}/appearance/site-names`,
  favicon: `${DOC}/appearance/favicon-in-search`,
  mobile: `${DOC}/crawling-indexing/mobile/mobile-sites-mobile-first-indexing`,
  pageExp: `${DOC}/appearance/page-experience`,
  cwv: `${DOC}/appearance/core-web-vitals`,
  https: `${DOC}/appearance/page-experience#https`,
  js: `${DOC}/crawling-indexing/javascript/javascript-seo-basics`,
  helpful: `${DOC}/fundamentals/creating-helpful-content`,
  spam: `${DOC}/essentials/spam-policies`,
  softNav: `${DOC}/crawling-indexing/javascript/javascript-seo-basics#avoid-soft-404s`,
  crawlBudget: `${DOC}/crawling-indexing/large-site-managing-crawl-budget`,
  ogp: "https://ogp.me/",
  ttfb: "https://web.dev/articles/ttfb",
  lcpLazy: "https://web.dev/articles/lcp-lazy-loading",
};

const HEURISTIC = new Set(["slow-ttfb", "html-heavy", "title-length", "description-length", "title-stuffing", "thin-raw-html", "soft-404-suspect", "deep-page", "url-style", "anchor-quality", "hreflang-lang-mismatch", "ai-bot-http-blocked", "ai-user-fetch-blocked", "ai-max-snippet-low", "ai-raw-html-thin"]);

const R = [];
const rule = (id, cat, sev, title, fix, doc, check) => R.push({ id, cat, sev, title, fix, doc, heuristic: HEURISTIC.has(id), check });

rule("http-https", "security", "error", "Trang không chạy HTTPS", "Bật HTTPS cho toàn site.", D.https, (c) =>
  c.start.startsWith("https:") ? [] : [{ url: c.start, detail: "" }],
);

rule("http-not-redirected", "security", "warning", "Bản http:// không chuyển hướng 301 sang https://", "Redirect vĩnh viễn (301/308) mọi URL http:// sang https:// (Cloudflare: bật Always Use HTTPS).", D.redirectTypes, (c) => {
  const r = c.variants.res.http;
  if (!r || r.status === 0) return [];
  const first = r.chain[0];
  if (!first) return [{ url: c.variants.http, detail: `trả ${r.status} trực tiếp, không redirect` }];
  if (![301, 308].includes(first.status)) return [{ url: c.variants.http, detail: `redirect ${first.status} (tạm thời) → nên dùng 301/308` }];
  if (!r.finalUrl.startsWith("https:")) return [{ url: c.variants.http, detail: `kết thúc ở ${r.finalUrl}` }];
  return [];
});

rule("host-duplicate", "index", "warning", "Cả www và không-www cùng trả 200 (trùng lặp host)", "Chọn một host, redirect 301 host còn lại về host chính.", D.canonical, (c) => {
  const r = c.variants.res.www;
  if (!r || r.status !== 200 || r.chain.length) return [];
  return [{ url: c.variants.www, detail: "trả 200, không redirect về host chính" }];
});

rule("status-error", "crawl", "error", "Trang nội bộ trả lỗi 4xx/5xx hoặc không tải được", "Sửa link trỏ tới URL này hoặc khôi phục trang; 5xx kéo dài làm Googlebot giảm tốc crawl và có thể bỏ URL khỏi index.", D.http, (c) =>
  each(c.pages, (p) => (p.status >= 400 || p.status === 0 ? `${p.status || p.error}${c.inlinks.get(p.url) ? ` — link từ ${[...c.inlinks.get(p.url)][0]}` : ""}` : null)),
);

rule("link-broken", "links", "error", "Link nội bộ trỏ tới trang lỗi", "Sửa href hoặc khôi phục trang đích.", D.links, (c) => {
  const out = [];
  for (const [u, s] of c.linkStatus) if (s.status >= 400 || s.status === 0) out.push({ url: u, detail: `${s.status} — link từ ${[...(c.inlinks.get(u) ?? [])][0] ?? "?"}` });
  return out;
});

rule("redirect-chain", "crawl", "warning", "Chuỗi redirect nhiều bước", "Trỏ thẳng tới URL cuối; Googlebot chỉ theo tối đa 10 bước và mỗi bước tốn crawl budget.", D.redirectTypes, (c) =>
  each([...c.pages, ...[...c.linkStatus].map(([url, s]) => ({ url, ...s }))], (p) => (p.chain?.length > 1 ? `${p.chain.length} bước → ${p.finalUrl}` : null)),
);

rule("link-to-redirect", "links", "info", "Link nội bộ trỏ tới URL có redirect", "Đổi href sang URL đích cuối cùng để tiết kiệm crawl và truyền tín hiệu canonical rõ hơn.", D.canonical, (c) => {
  const out = [];
  const all = [...c.pages.map((p) => [p.url, p]), ...c.linkStatus];
  for (const [u, s] of all) if (s.chain?.length && c.inlinks.has(u) && !isAuthRedirect(u, s)) out.push({ url: u, detail: `${s.chain[0].status} → ${s.finalUrl}` });
  return out;
});

rule("redirect-temporary", "crawl", "info", "Redirect nội bộ dùng mã tạm thời (302/307)", "Nếu chuyển hẳn thì dùng 301/308 để Google chuyển canonical sang URL mới.", D.redirectTypes, (c) =>
  each(c.pages, (p) => (p.chain?.some((h) => h.status === 302 || h.status === 307) && !isAuthRedirect(p.url, p) ? `${p.chain.map((h) => h.status).join("→")} → ${p.finalUrl}` : null)),
);

rule("soft-404", "index", "error", "URL không tồn tại vẫn trả 200 (soft 404)", "Trả HTTP 404/410 cho trang không tồn tại; Google coi trang 200 rỗng/lỗi là soft 404 và lãng phí crawl.", D.softNav, (c) =>
  c.soft404.status === 200 ? [{ url: c.soft404.url, detail: "trả 200" }] : [],
);

rule("slow-ttfb", "performance", "warning", "Phản hồi máy chủ chậm (TTFB > 800 ms)", "Bật cache HTML ở edge/CDN, giảm truy vấn chặn render phía server. Ngưỡng 800 ms là khuyến nghị của web.dev (heuristic).", D.ttfb, (c) =>
  each(c.pages, (p) => {
    if (p.status !== 200 || p.ttfb <= SLOW_TTFB || p.ttfbUnconfirmed) return null;
    const m = p.ttfbRuns;
    return m ? `trung vị ${p.ttfb} ms, đo lại ${m.n} lần (${m.min}–${m.max} ms)${m.cache ? ` · ${m.cache}` : ""}` : `${p.ttfb} ms, đo 1 lần`;
  }),
);

rule("html-too-large", "crawl", "error", "HTML vượt 2 MB (Googlebot bỏ phần sau)", "Googlebot chỉ xử lý 2 MB đầu của file HTML (chưa nén). Giảm dữ liệu nhúng/inline, đưa nội dung chính lên đầu.", D.googlebot, (c) =>
  each(c.htmlPages, (p) => (p.bytes > 2 * 1024 * 1024 ? `${(p.bytes / 1024 / 1024).toFixed(1)} MB` : null)),
);

rule("html-heavy", "performance", "info", "HTML nặng (> 512 KB)", "HTML lớn làm chậm tải và render (LCP). Bớt dữ liệu nhúng (JSON hydrate, SVG inline, CSS inline). Ngưỡng 512 KB là heuristic.", D.cwv, (c) =>
  each(c.htmlPages, (p) => (p.bytes > 512 * 1024 && p.bytes <= 2 * 1024 * 1024 ? `${Math.round(p.bytes / 1024)} KB` : null)),
);

rule("compression-missing", "performance", "info", "HTML không nén gzip/brotli", "Bật nén gzip hoặc brotli ở server/CDN để giảm dung lượng truyền và thời gian tải (Googlebot hỗ trợ gzip, deflate, br).", D.googlebot, (c) =>
  each(c.htmlPages, (p) => (p.bytes > 4096 && !p.headers["content-encoding"] ? `${Math.round(p.bytes / 1024)} KB không nén` : null)),
);

rule("content-type-missing", "crawl", "warning", "Thiếu header Content-Type hoặc charset", "Trả `Content-Type: text/html; charset=utf-8`, hoặc ít nhất có <meta charset=\"utf-8\"> ở đầu <head>, để trình duyệt và Googlebot đọc đúng ký tự (nhất là tiếng Việt).", D.specialTags, (c) =>
  each(c.htmlPages, (p) => {
    const ct = p.headers["content-type"] ?? "";
    if (!ct) return "không có header Content-Type";
    if (!/charset=/i.test(ct) && !p.facts.charset) return "không khai báo charset ở header lẫn <meta>";
    return null;
  }),
);

rule("doctype-missing", "mobile", "info", "Thiếu <!DOCTYPE html>", "Thêm `<!DOCTYPE html>` ở dòng đầu để trình duyệt render ở chế độ chuẩn (tránh quirks mode làm vỡ layout mobile).", D.mobile, (c) =>
  each(c.htmlPages, (p) => (p.facts.doctype ? null : "")),
);

rule("php-error", "content", "warning", "Trang lộ thông báo lỗi của máy chủ (PHP warning/fatal error)", "Tắt hiển thị lỗi ở production và sửa lỗi gốc; thông báo lỗi lọt vào nội dung làm trang trông hỏng và có thể bị coi là chất lượng thấp.", D.helpful, (c) =>
  each(c.htmlPages, (p) => (p.facts.phpError ? "" : null)),
);

rule("placeholder-content", "content", "warning", "Còn nội dung giả (lorem ipsum)", "Thay nội dung mẫu bằng nội dung thật hoặc noindex trang chưa xong.", D.helpful, (c) =>
  each(c.indexable, (p) => (p.facts.placeholder ? "" : null)),
);

rule("frameset", "content", "info", "Dùng frameset/frame", "Frame là kỹ thuật cũ, nội dung trong frame khó được gắn với trang; dùng HTML thường.", D.links, (c) =>
  each(c.htmlPages, (p) => (p.facts.frames ? `${p.facts.frames} frame` : null)),
);

rule("base-invalid", "links", "warning", "Thẻ <base> rỗng, trùng hoặc trỏ sang domain khác", "<base> đổi cách mọi link tương đối được hiểu; sai sẽ làm hỏng hàng loạt link. Bỏ <base> hoặc đặt đúng một URL tuyệt đối cùng site.", D.links, (c) =>
  each(c.htmlPages, (p) => {
    const b = p.facts.base;
    if (!b.length) return null;
    if (b.length > 1) return `${b.length} thẻ <base>`;
    if (!b[0]?.trim()) return "href rỗng";
    try {
      if (new URL(b[0], p.finalUrl).host !== new URL(p.finalUrl).host) return `trỏ sang ${b[0]}`;
    } catch {
      return `href không hợp lệ: ${b[0]}`;
    }
    return null;
  }),
);

rule("https-to-http", "security", "error", "URL HTTPS redirect qua http://", "Không redirect từ https về http; Google sẽ ưu tiên bản http làm canonical.", D.canonical, (c) =>
  each(c.pages, (p) => (p.url.startsWith("https:") && (p.chain ?? []).some((h, i) => i > 0 && h.url.startsWith("http:")) || (p.url.startsWith("https:") && p.finalUrl?.startsWith("http:")) ? `→ ${p.finalUrl}` : null)),
);

rule("hsts-missing", "security", "info", "Thiếu header Strict-Transport-Security", "Bật HSTS để trình duyệt luôn dùng HTTPS; Google khuyến nghị để củng cố canonical HTTPS.", D.canonical, (c) => {
  const home = c.lookup(c.start);
  return home?.status === 200 && c.start.startsWith("https:") && !home.headers["strict-transport-security"] ? [{ url: c.start, detail: "" }] : [];
});

rule("redirect-loop", "crawl", "error", "Redirect vòng lặp hoặc quá 10 bước", "Sửa quy tắc redirect; Googlebot dừng sau 10 bước và báo lỗi redirect.", D.http, (c) =>
  each([...c.pages, ...[...c.linkStatus].map(([url, s]) => ({ url, ...s }))], (p) => (p.error === "REDIRECT_LOOP" || p.error === "TOO_MANY_REDIRECTS" ? p.error : null)),
);

rule("robots-5xx", "crawl", "error", "robots.txt trả lỗi máy chủ", "robots.txt lỗi 5xx kéo dài khiến Google tạm dừng crawl cả site. Sửa để trả 200 (hoặc 404 nếu không cần).", D.robotsSpec, (c) =>
  c.robots.status >= 500 || c.robots.status === 0 ? [{ url: `${c.origin}/robots.txt`, detail: String(c.robots.status || c.robots.error) }] : [],
);

rule("robots-too-large", "crawl", "warning", "robots.txt vượt 500 KiB", "Google bỏ qua phần sau 500 KiB; gộp bớt quy tắc.", D.robotsSpec, (c) =>
  c.robots.bytes > 500 * 1024 ? [{ url: `${c.origin}/robots.txt`, detail: `${Math.round(c.robots.bytes / 1024)} KiB` }] : [],
);

rule("robots-blocks-all", "crawl", "error", "robots.txt chặn toàn bộ site với Googlebot", "Bỏ `Disallow: /` trong nhóm `User-agent: *` / `Googlebot` (thường do quên gỡ sau khi dựng staging).", D.robotsCreate, (c) =>
  c.robots.parsed && !isAllowed(c.robots.parsed, `${c.origin}/`) && !isAllowed(c.robots.parsed, `${c.origin}/seo-check-probe`) ? [{ url: `${c.origin}/robots.txt`, detail: "Disallow: /" }] : [],
);

rule("robots-unsupported", "crawl", "info", "robots.txt có trường Google không hỗ trợ", "Google bỏ qua crawl-delay, host, noindex… trong robots.txt; kiểm soát tốc độ crawl không qua robots.txt.", D.robotsSpec, (c) => {
  const body = c.robots.body ?? "";
  const found = [...new Set([...body.matchAll(/^\s*(crawl-delay|host|noindex|nofollow|clean-param)\s*:/gim)].map((m) => m[1].toLowerCase()))];
  return c.robots.parsed && found.length ? [{ url: `${c.origin}/robots.txt`, detail: found.join(", ") }] : [];
});

rule("robots-blocks-noindex", "index", "error", "URL noindex nhưng lại bị robots.txt chặn", "Google không crawl được nên không thấy noindex và URL vẫn có thể bị index. Bỏ chặn trong robots.txt để Google đọc noindex.", D.robotsMeta, (c) => {
  const out = [];
  if (!c.robots.parsed) return out;
  for (const p of c.htmlPages) if (p.noindex && !isAllowed(c.robots.parsed, p.url)) out.push({ url: p.url, detail: "" });
  return out;
});

rule("robots-missing", "crawl", "info", "Không có robots.txt", "Không bắt buộc (404 = cho crawl tất cả), nhưng nên có để khai báo Sitemap.", D.robotsIntro, (c) =>
  c.robots.status === 404 || c.robots.isHtml ? [{ url: `${c.origin}/robots.txt`, detail: c.robots.isHtml ? "trả HTML thay vì text" : "404" }] : [],
);

rule("robots-no-sitemap", "crawl", "info", "robots.txt không khai báo Sitemap", "Thêm dòng `Sitemap: <URL tuyệt đối>` vào robots.txt.", D.sitemap, (c) =>
  c.robots.parsed && !c.robots.parsed.sitemaps.length ? [{ url: `${c.origin}/robots.txt`, detail: "" }] : [],
);

rule("robots-blocks-assets", "crawl", "error", "robots.txt chặn CSS/JS mà trang cần để render", "Bỏ Disallow cho file CSS/JS; Google cần chúng để render và đánh giá trang trên mobile.", D.js, (c) =>
  [...c.robots.blockedAssets].map(([u, from]) => ({ url: u, detail: `dùng ở ${from}` })),
);

rule("robots-blocks-home", "crawl", "error", "robots.txt chặn trang bắt đầu", "Kiểm tra lại Disallow; trang bị chặn crawl không được Google đọc nội dung.", D.robotsIntro, (c) =>
  c.robots.parsed && !isAllowed(c.robots.parsed, c.start) ? [{ url: c.start, detail: "" }] : [],
);

rule("robots-blocked-linked", "crawl", "info", "Link nội bộ trỏ tới URL bị robots.txt chặn", "Nếu muốn trang không xuất hiện trên Google, dùng noindex thay vì chặn crawl (URL bị chặn vẫn có thể được index không nội dung). Nếu cố ý chặn thì bỏ qua.", D.blockIndexing, (c) =>
  [...c.blocked].map(([u, from]) => ({ url: u, detail: `link từ ${[...from][0]}` })),
);

rule("sitemap-missing", "crawl", "info", "Không tìm thấy sitemap", "Tạo sitemap XML liệt kê URL canonical muốn index, khai báo trong robots.txt và gửi trong Search Console.", D.sitemap, (c) =>
  c.sitemap.files.every((f) => f.status !== 200) ? [{ url: c.sitemap.files[0]?.url ?? `${c.origin}/sitemap.xml`, detail: String(c.sitemap.files[0]?.status ?? "") }] : [],
);

rule("sitemap-invalid", "crawl", "error", "Sitemap lỗi định dạng hoặc vượt giới hạn", "Mỗi file ≤ 50 000 URL và ≤ 50 MB (chưa nén), XML UTF-8 hợp lệ, thẻ gốc urlset/sitemapindex.", D.sitemap, (c) => {
  const out = [];
  const declared = new Set(c.robots.parsed?.sitemaps ?? []);
  for (const f of c.sitemap.files) {
    if (f.status !== 200 && !declared.size && c.sitemap.files.length === 1) continue;
    if (f.status !== 200) {
      out.push({ url: f.url, detail: `HTTP ${f.status || f.error}` });
      continue;
    }
    for (const p of f.problems) out.push({ url: f.url, detail: p });
    if (f.count > 50000) out.push({ url: f.url, detail: `${f.count} URL > 50 000` });
    if (f.bytes > 50 * 1024 * 1024) out.push({ url: f.url, detail: "> 50 MB" });
    if (f.kind === "index" && c.sitemap.files.some((x) => x !== f && x.kind === "index" && f.children?.includes(x.url))) out.push({ url: f.url, detail: "sitemap index lồng sitemap index khác (không được phép)" });
  }
  return out;
});

rule("sitemap-foreign-url", "crawl", "error", "Sitemap chứa URL khác host/giao thức", "URL trong sitemap phải tuyệt đối, cùng giao thức và host với sitemap.", D.sitemap, (c) => {
  const out = [];
  for (const [u, e] of c.sitemap.urls) {
    try {
      const x = new URL(u);
      if (x.host !== new URL(e.file).host || x.protocol !== new URL(e.file).protocol) out.push({ url: u, detail: `trong ${e.file}` });
    } catch {
      out.push({ url: u, detail: "URL không hợp lệ/tương đối" });
    }
  }
  return out;
});

rule("sitemap-lastmod", "crawl", "warning", "lastmod trong sitemap sai định dạng hoặc ở tương lai", "Dùng W3C Datetime (YYYY-MM-DD hoặc ISO 8601 có múi giờ) và phản ánh lần sửa nội dung chính thật; Google bỏ qua lastmod không đáng tin.", D.sitemap, (c) => {
  const out = [];
  const now = Date.now() + 86400000;
  for (const [u, e] of c.sitemap.urls) {
    if (!e.lastmod) continue;
    if (!validLastmod(e.lastmod)) out.push({ url: u, detail: `lastmod=${e.lastmod}` });
    else if (Date.parse(e.lastmod) > now) out.push({ url: u, detail: `lastmod ở tương lai: ${e.lastmod}` });
  }
  return out;
});

rule("sitemap-bad-url", "index", "error", "Sitemap chứa URL không index được", "Sitemap chỉ nên chứa URL canonical, trả 200, không noindex, không bị robots.txt chặn.", D.sitemap, (c) => {
  const out = [];
  for (const u of c.sitemap.urls.keys()) {
    if (c.robots.parsed && !isAllowed(c.robots.parsed, u)) {
      out.push({ url: u, detail: "bị robots.txt chặn" });
      continue;
    }
    const p = c.lookup(stripHash(u));
    if (!p) continue;
    if (p.status !== 200 || p.chain?.length) out.push({ url: u, detail: p.chain?.length ? `redirect → ${p.finalUrl}` : `HTTP ${p.status}` });
    else if (p.noindex) out.push({ url: u, detail: "noindex" });
    else if (p.canonical && p.canonical !== p.finalUrl) out.push({ url: u, detail: `canonical trỏ sang ${p.canonical}` });
  }
  return out;
});

rule("sitemap-orphan", "links", "info", "URL trong sitemap không có link nội bộ nào trỏ tới (trong phạm vi đã crawl)", "Google tìm trang chủ yếu qua link; thêm link từ trang danh mục/liên quan. Có thể do giới hạn --max-pages, tăng lên để chắc chắn.", D.links, (c) => {
  if (c.crawlCoverage < 0.9) return [];
  return [...c.sitemap.urls.keys()].filter((u) => c.lookup(u) && !c.inlinks.has(stripHash(u)) && stripHash(u) !== c.start).map((u) => ({ url: u, detail: "" }));
});

rule("noindex-conflict", "index", "warning", "Trang vừa noindex vừa có canonical/hreflang trỏ tới", "Tín hiệu mâu thuẫn: trang được trang khác chọn làm canonical/hreflang nhưng lại noindex. Bỏ noindex hoặc sửa canonical/hreflang của trang trỏ tới.", D.canonical, (c) => {
  const out = [];
  for (const p of c.htmlPages) {
    const can = p.canonical;
    if (can && can !== p.finalUrl) {
      const t = c.lookup(can);
      if (t?.noindex) out.push({ url: p.url, detail: `canonical → ${can} (đang noindex)` });
    }
    if (p.noindex && can && can !== p.finalUrl) out.push({ url: p.url, detail: `noindex + canonical sang ${can} — dùng một trong hai` });
  }
  return out;
});

rule("noindex-page", "index", "info", "Trang có noindex (sẽ không xuất hiện trên Google)", "Đúng ý thì bỏ qua; nếu muốn index thì gỡ meta robots / X-Robots-Tag noindex.", D.blockIndexing, (c) =>
  each(c.htmlPages, (p) => (p.noindex && !isAuthPath(p.finalUrl) ? robotsDirectives(p).join(", ") : null)),
);

rule("head-broken", "index", "warning", "Canonical/hreflang/description nằm ngoài <head> hợp lệ", "Google bỏ qua canonical và hreflang ngoài <head>. Thẻ không hợp lệ (div, img, iframe…) trong <head> làm <head> kết thúc sớm → thẻ phía sau bị bỏ. Chỉ giữ title/meta/link/script/style/noscript/base trong <head>.", D.canonical, (c) =>
  each(c.htmlPages, (p) => {
    const f = p.facts;
    const bad = [...f.canonicals, ...f.hreflangs, ...f.descriptions].filter((x) => x.inBody || x.late);
    if (bad.length) return `${bad.length} thẻ meta/link bị bỏ qua${f.headBroken ? ` (sau <${f.headBroken}> trong <head>)` : " (nằm trong <body>)"}`;
    return null;
  }),
);

rule("canonical-missing", "index", "warning", "Thiếu rel=canonical", "Thêm <link rel=\"canonical\" href=\"URL tuyệt đối\"> tự trỏ về chính trang để gom các biến thể URL (tham số, http/https, có/không /).", D.canonical, (c) =>
  each(c.htmlPages.filter((p) => !p.noindex), (p) => (p.facts.canonicals.length ? null : "")),
);

rule("canonical-multiple", "index", "error", "Nhiều rel=canonical khác nhau", "Chỉ để một canonical; khi có nhiều giá trị khác nhau Google bỏ qua tất cả.", D.canonical, (c) =>
  each(c.htmlPages, (p) => {
    const vals = new Set(p.facts.canonicals.map((l) => l.abs));
    const header = p.headers.link?.match(/<([^>]+)>\s*;\s*rel="?canonical"?/i)?.[1];
    if (header) vals.add(new URL(header, p.finalUrl).href);
    return vals.size > 1 ? [...vals].join(" | ") : null;
  }),
);

rule("canonical-relative", "index", "warning", "Canonical dùng URL tương đối", "Dùng URL tuyệt đối (https://…) để tránh hiểu sai.", D.canonical, (c) =>
  each(c.htmlPages, (p) => p.facts.canonicals.filter((l) => l.href && !/^https?:\/\//i.test(l.href)).map((l) => l.href)),
);

rule("canonical-to-http", "index", "error", "Trang HTTPS đặt canonical về http://", "Canonical phải dùng https://.", D.canonical, (c) =>
  each(c.htmlPages, (p) => (p.finalUrl.startsWith("https:") && p.canonical?.startsWith("http:") ? p.canonical : null)),
);

rule("canonical-attrs", "index", "warning", "Thẻ canonical có hreflang/media/type/lang (Google bỏ qua)", "Tách canonical thành thẻ riêng chỉ có rel và href.", D.canonical, (c) =>
  each(c.htmlPages, (p) => (p.facts.canonicals.some((l) => l.hreflang || l.media || l.type || l.lang) ? "" : null)),
);

rule("canonical-target-bad", "index", "error", "Canonical trỏ tới URL lỗi, redirect hoặc noindex", "Canonical phải trỏ tới URL trả 200, không redirect, không noindex.", D.canonical, (c) =>
  each(c.htmlPages, (p) => {
    if (!p.canonical || p.canonical === p.finalUrl) return null;
    const t = c.lookup(p.canonical);
    if (!t) return null;
    if (t.status !== 200) return `${p.canonical} → HTTP ${t.status}`;
    if (t.chain?.length) return `${p.canonical} redirect → ${t.finalUrl}`;
    if (t.noindex) return `${p.canonical} đang noindex`;
    return null;
  }),
);

rule("canonical-other", "index", "info", "Canonical trỏ sang URL khác (trang này sẽ không được index)", "Đúng ý (bản trùng/biến thể) thì bỏ qua; nếu là nội dung riêng thì canonical phải tự trỏ về chính nó.", D.canonicalWhy, (c) =>
  each(c.htmlPages, (p) => {
    if (!p.canonical || p.canonical === p.finalUrl || p.noindex) return null;
    const v = paramVariant(p.finalUrl, p.canonical);
    if (v === "variant") return null;
    if (v === "pagination") return `→ ${p.canonical} — trang phân trang canonical về trang đầu; Google khuyên mỗi trang tự canonical`;
    return `→ ${p.canonical}`;
  }),
);

rule("url-case-duplicate", "index", "warning", "URL viết hoa cũng trả 200 (Google coi là URL khác)", "URL phân biệt hoa thường: redirect 301 bản viết hoa về chữ thường (hoặc trả 404).", D.url, (c) => {
  const r = c.variants.res.upper;
  if (!r || r.status !== 200 || r.chain.length) return [];
  return [{ url: c.variants.upper, detail: `trả 200${r.body && /rel="?canonical/i.test(r.body) ? " (có canonical — mức độ nhẹ)" : ""}` }];
});

rule("canonical-variant", "index", "warning", "Biến thể URL (thêm/bớt dấu /) trả 200 mà không redirect", "Redirect 301 biến thể về URL chính, hoặc ít nhất có canonical trỏ về URL chính.", D.canonical, (c) => {
  const r = c.variants.res.slash;
  if (!r || r.status !== 200 || r.chain.length) return [];
  return [{ url: c.variants.slash, detail: `trùng ${c.variants.slashFrom}` }];
});

rule("duplicate-content", "index", "info", "Nội dung trùng hệt nhau ở nhiều URL không cùng canonical", "Gộp về một URL (301) hoặc đặt canonical về bản chính.", D.canonical, (c) => {
  const groups = new Map();
  for (const p of c.htmlPages) {
    if (!p.indexable || !p.facts.textHash) continue;
    if (!groups.has(p.facts.textHash)) groups.set(p.facts.textHash, []);
    groups.get(p.facts.textHash).push(p.url);
  }
  return [...groups.values()].filter((g) => g.length > 1).map((g) => ({ url: g[0], detail: `trùng với ${g.slice(1, 4).join(", ")}` }));
});

rule("title-missing", "appearance", "error", "Thiếu <title> hoặc title rỗng", "Mỗi trang cần một <title> riêng, mô tả đúng nội dung; Google dùng nó làm nguồn chính cho title link.", D.title, (c) =>
  each(c.htmlPages, (p) => (p.facts.title ? null : "")),
);

rule("title-multiple", "appearance", "warning", "Nhiều thẻ <title>", "Chỉ để một <title> trong <head>.", D.title, (c) =>
  each(c.htmlPages, (p) => (p.facts.titles.filter((t) => !t.inBody).length > 1 ? `${p.facts.titles.length} thẻ` : null)),
);

rule("title-duplicate", "appearance", "warning", "Nhiều trang index được có cùng <title>", "Viết title riêng cho từng trang; title trùng/boilerplate khiến Google tự viết lại title link.", D.title, (c) => dupes(c, (p) => p.facts.title));

rule("title-vague", "appearance", "warning", "Title chung chung hoặc chỉ còn tên site", "Title phải mô tả nội dung riêng của trang, không chỉ \"Home\", \"Trang chủ\", \"Untitled\" hay mỗi tên site.", D.title, (c) => {
  const brand = brandOf(c);
  return each(c.indexable, (p) => {
    const t = p.facts.title.trim();
    if (!t) return null;
    const rest = brand ? t.replace(new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), "") : t;
    const core = rest.replace(/[|\-–—:·•]+/g, " ").trim().toLowerCase();
    if (!core && new URL(p.url).pathname.replace(/^\/[a-z]{2}(-[a-z]{2})?\/?$/i, "/") !== "/") return `"${t}" — bỏ tên site thì không còn gì`;
    if (/^(home|homepage|trang chủ|untitled|index|profile|page|trang|new page|document)$/i.test(core)) return `"${t}"`;
    return null;
  });
});

rule("title-length", "appearance", "info", "Title có thể bị cắt trên kết quả Google", "Google không giới hạn độ dài nhưng cắt hiển thị theo bề rộng (ước lượng ~580 px desktop, ~540 px mobile, Arial 20px). Đặt thông tin quan trọng ở đầu; tránh nhồi từ khoá.", D.title, (c) =>
  each(c.indexable, (p) => {
    const t = p.facts.title;
    if (!t) return null;
    const px = textWidth(t, 20);
    if (px > SERP.desktop.title.max) return `${px}px > ${SERP.desktop.title.max}px: "${short(t)}"`;
    if (px > SERP.mobile.title.max) return `${px}px > ${SERP.mobile.title.max}px (bị cắt trên mobile): "${short(t)}"`;
    return null;
  }),
);

rule("title-stuffing", "content", "warning", "Title lặp một từ nhiều lần (có dấu hiệu nhồi từ khoá)", "Viết title tự nhiên; nhồi từ khoá vi phạm chính sách spam và khiến Google viết lại title.", D.spam, (c) =>
  each(c.indexable, (p) => {
    const counts = {};
    for (const w of p.facts.title.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2)) counts[w] = (counts[w] ?? 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] >= 4 ? `"${top[0]}" × ${top[1]}` : null;
  }),
);

rule("description-missing", "appearance", "info", "Thiếu meta description", "Thêm mô tả riêng, tóm tắt đúng nội dung trang; Google có thể dùng làm snippet (không phải yếu tố xếp hạng nhưng ảnh hưởng tỉ lệ click).", D.snippet, (c) =>
  each(c.indexable, (p) => (p.facts.descriptions.some((d) => d.content.trim()) ? null : "")),
);

rule("description-duplicate", "appearance", "warning", "Nhiều trang có cùng meta description", "Mô tả phải riêng cho từng trang; với trang sinh tự động thì ghép từ dữ liệu riêng của trang.", D.snippet, (c) => dupes(c, (p) => p.facts.descriptions[0]?.content.trim()));

rule("description-length", "appearance", "info", "Meta description có thể bị cắt hoặc quá ngắn", "Google không giới hạn độ dài; snippet bị cắt theo bề rộng (ước lượng ~1000 px desktop, ~920 px mobile, Arial 14px). Mô tả quá ngắn ít khi được dùng làm snippet.", D.snippet, (c) =>
  each(c.indexable, (p) => {
    const d = p.facts.descriptions[0]?.content.trim();
    if (!d) return null;
    const px = textWidth(d, 14);
    if (px > SERP.desktop.description.max) return `${px}px > ${SERP.desktop.description.max}px`;
    if (px > SERP.mobile.description.max) return `${px}px > ${SERP.mobile.description.max}px (bị cắt trên mobile)`;
    if (px < SERP.desktop.description.min) return `${px}px < ${SERP.desktop.description.min}px (${[...d].length} ký tự)`;
    return null;
  }),
);

rule("description-multiple", "appearance", "warning", "Nhiều thẻ meta description", "Chỉ để một meta description; nhiều thẻ khiến Google khó chọn hoặc bỏ qua.", D.snippet, (c) =>
  each(c.htmlPages, (p) => (p.facts.descriptions.length > 1 ? `${p.facts.descriptions.length} thẻ` : null)),
);

rule("h1-missing", "content", "info", "Không có thẻ <h1>", "Không bắt buộc với Google nhưng heading giúp người đọc và Google hiểu cấu trúc trang; nên có một tiêu đề chính rõ ràng.", D.starter, (c) =>
  each(c.indexable, (p) => (p.facts.headings.some((h) => h.level === 1 && h.text) ? null : "")),
);

rule("soft-404-suspect", "index", "warning", "Trang trả 200 nhưng nội dung giống trang lỗi/trống (nghi soft 404)", "Trang không có nội dung (hết hàng, không tìm thấy, danh sách rỗng) nên trả 404/410 hoặc noindex; nếu có nội dung thật thì bỏ qua.", D.softNav, (c) =>
  each(c.indexable, (p) => {
    const t = `${p.facts.title} ${p.facts.headings.find((h) => h.level === 1)?.text ?? ""}`.toLowerCase();
    if (/\b404\b|not found|page not found|không tìm thấy|không tồn tại|no longer available|trang lỗi/.test(t)) return `title/h1: "${short(t.trim(), 60)}"`;
    if (p.facts.words < 20 && !p.facts.images.length) return `${p.facts.words} từ, không có ảnh`;
    return null;
  }),
);

rule("thin-raw-html", "index", "warning", "HTML ban đầu gần như không có chữ (nội dung phụ thuộc JavaScript)", "Google vẫn render JS nhưng chậm hơn và có thể bỏ sót; render phía server (SSR/SSG) nội dung chính.", D.js, (c) =>
  each(c.indexable, (p) => (p.facts.words < 30 && p.facts.scripts > 0 && !p.facts.headings.some((h) => h.text) ? `${p.facts.words} từ trong HTML, ${p.facts.scripts} script, không có heading` : null)),
);

rule("lang-missing", "i18n", "info", "Thẻ <html> thiếu thuộc tính lang", "Google tự nhận ngôn ngữ từ nội dung (không dùng lang), nhưng lang cần cho trình đọc màn hình, dịch tự động và công cụ tìm kiếm khác.", D.specialTags, (c) =>
  each(c.htmlPages, (p) => (p.facts.lang ? null : "")),
);

rule("viewport-missing", "mobile", "warning", "Thiếu meta viewport, nhiều thẻ viewport hoặc thiếu width", "Đặt đúng một <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">; Google index bằng bản mobile.", D.mobile, (c) =>
  each(c.htmlPages, (p) => (!p.facts.viewport ? "thiếu" : p.facts.viewports > 1 ? `${p.facts.viewports} thẻ` : !/width\s*=/i.test(p.facts.viewport) ? `thiếu width: "${p.facts.viewport}"` : null)),
);

rule("viewport-no-zoom", "mobile", "info", "Viewport chặn phóng to", "Bỏ user-scalable=no / maximum-scale=1 để người dùng zoom được (accessibility).", D.pageExp, (c) =>
  each(c.htmlPages, (p) => (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(p.facts.viewport ?? "") ? p.facts.viewport : null)),
);

rule("mixed-content", "security", "warning", "Trang HTTPS tải tài nguyên qua http://", "Đổi mọi src/href tài nguyên sang https:// (trình duyệt chặn, trang mất trạng thái an toàn).", D.https, (c) =>
  each(c.htmlPages, (p) => (p.facts.insecure.length ? p.facts.insecure.slice(0, 3).join(", ") : null)),
);

rule("meta-refresh", "crawl", "warning", "Dùng meta refresh để chuyển trang", "Dùng redirect HTTP 301 phía server; meta refresh tức thì Google coi như 301 nhưng có độ trễ thì coi như 302 và không tốt cho người dùng.", D.redirectTypes, (c) =>
  each(c.htmlPages, (p) => (p.facts.refresh ? p.facts.refresh : null)),
);

rule("img-alt-missing", "images", "warning", "Ảnh thiếu thuộc tính alt", "Thêm alt mô tả ngắn gọn nội dung ảnh (alt=\"\" cho ảnh trang trí). Google dùng alt cùng ngữ cảnh để hiểu ảnh.", D.images, (c) =>
  each(c.htmlPages, (p) => {
    const miss = p.facts.images.filter((i) => i.alt == null && !i.hidden);
    return miss.length ? `${miss.length} ảnh: ${miss.slice(0, 2).map((i) => short(i.src ?? "?", 50)).join(", ")}` : null;
  }),
);

rule("img-broken", "images", "warning", "Ảnh nội bộ không tải được (4xx/5xx)", "Sửa đường dẫn ảnh, khôi phục file hoặc bỏ thẻ <img>; ảnh lỗi không hiển thị cho người dùng và không được Google Images index.", D.images, (c) =>
  each(c.htmlPages, (p) => brokenAssets(c, p.facts.images.map((i) => i.abs), "img")),
);

rule("resource-broken", "crawl", "warning", "CSS/JS nội bộ không tải được (4xx/5xx)", "Sửa đường dẫn hoặc khôi phục file; Google render trang bằng CSS/JS, file lỗi có thể làm Google thấy trang khác người dùng thấy.", D.js, (c) =>
  each(c.htmlPages, (p) => brokenAssets(c, [...p.facts.stylesheets, ...p.facts.scriptSrcs], "resource")),
);

rule("img-no-src", "images", "info", "Ảnh không có src crawl được", "Google chỉ index ảnh trong <img src> (hoặc srcset); ảnh chỉ nạp bằng JS/data-src/CSS background không được tìm thấy.", D.images, (c) =>
  each(c.htmlPages, (p) => {
    const bad = p.facts.images.filter((i) => (!i.src || i.src.startsWith("data:")) && !i.srcset);
    return bad.length ? `${bad.length} ảnh` : null;
  }),
);

rule("img-dimensions", "performance", "info", "Ảnh thiếu width/height (gây CLS)", "Đặt width và height (hoặc aspect-ratio CSS) để trình duyệt giữ chỗ, tránh xô lệch bố cục (CLS ≤ 0.1).", D.cwv, (c) =>
  each(c.htmlPages, (p) => {
    const bad = p.facts.images.filter((i) => i.src && !i.src.startsWith("data:") && (!i.width || !i.height));
    return bad.length ? `${bad.length} ảnh` : null;
  }),
);

rule("img-lazy-first", "performance", "info", "Ảnh đầu trang được lazy-load (làm chậm LCP)", "Bỏ loading=\"lazy\" ở ảnh nằm trong màn hình đầu; thêm fetchpriority=\"high\" cho ảnh LCP.", D.lcpLazy, (c) =>
  each(c.htmlPages, (p) => {
    const first = p.facts.images.find((i) => i.src && !i.hidden);
    return first && first.loading === "lazy" && first.index === 0 ? short(first.src, 60) : null;
  }),
);

rule("link-not-crawlable", "links", "warning", "Link không crawl được (thiếu href hoặc javascript:)", "Dùng <a href=\"/duong-dan\">; Google chỉ theo link <a> có href là URL thật.", D.links, (c) =>
  each(c.htmlPages, (p) => {
    const bad = p.facts.anchors.filter((a) => (!a.href || a.scheme === "javascript" || (a.onclick && a.href.trim().startsWith("#"))) && (a.text || a.label) && !a.button);
    return bad.length ? `${bad.length} link: ${bad.slice(0, 3).map((a) => `"${short(a.text || a.label, 30)}"`).join(", ")}` : null;
  }),
);

rule("link-malformed", "links", "warning", "Link sai cú pháp URL", "Sửa href thành URL hợp lệ: đủ giao thức (https://), dùng / thay cho \\, link sang domain khác phải có https:// (không chỉ www.…).", D.links, (c) =>
  each(c.htmlPages, (p) => {
    const bad = [...new Set(p.facts.anchors.map((a) => a.href?.trim()).filter((h) => h && malformedHref(h)))];
    return bad.length ? bad.slice(0, 3).map((h) => `href="${short(h, 80)}"`).join(", ") + (bad.length > 3 ? ` … +${bad.length - 3}` : "") : null;
  }),
);

rule("anchor-empty", "links", "warning", "Link không có chữ mô tả (anchor text rỗng)", "Thêm chữ hiển thị, hoặc aria-label / alt của ảnh bên trong link để Google và người dùng biết trang đích nói về gì.", D.links, (c) =>
  each(c.htmlPages, (p) => {
    const bad = p.facts.anchors.filter((a) => a.abs && !a.text && !a.label);
    return bad.length ? `${bad.length} link: ${bad.slice(0, 3).map((a) => short(a.href, 40)).join(", ")}` : null;
  }),
);

rule("anchor-generic", "links", "info", "Anchor text chung chung (\"xem thêm\", \"click here\"…)", "Viết anchor mô tả trang đích, ví dụ \"bảng giá gói Pro\" thay vì \"xem thêm\".", D.links, (c) =>
  each(c.htmlPages, (p) => {
    const bad = p.facts.anchors.filter((a) => a.abs && GENERIC_ANCHORS.has(a.text.toLowerCase().replace(/[.…»›→]+$/u, "").trim()) && !a.label);
    return bad.length ? `${bad.length} link: ${[...new Set(bad.map((a) => `"${a.text}"`))].slice(0, 3).join(", ")}` : null;
  }),
);

rule("internal-nofollow", "links", "info", "Link nội bộ gắn rel=nofollow", "Google khuyên không dùng nofollow cho link nội bộ (trừ không gian vô hạn như lịch); muốn chặn crawl thì dùng robots.txt, muốn không index thì noindex.", D.qualify, (c) =>
  each(c.htmlPages, (p) => {
    const bad = p.facts.anchors.filter((a) => a.abs && c.sameSite(a.abs) && a.rel.includes("nofollow"));
    return bad.length ? `${bad.length} link: ${bad.slice(0, 3).map((a) => short(a.href, 40)).join(", ")}` : null;
  }),
);

rule("no-internal-links", "links", "warning", "Trang không có link nội bộ nào (ngõ cụt)", "Thêm điều hướng/link tới trang liên quan; Google tìm và hiểu trang qua link nội bộ.", D.links, (c) =>
  each(c.indexable, (p) => (p.facts.anchors.some((a) => a.internal) ? null : "")),
);

rule("anchor-quality", "links", "info", "Anchor text là URL trần hoặc quá dài", "Anchor nên ngắn gọn, mô tả trang đích (Google: \"reasonably concise\").", D.links, (c) =>
  each(c.htmlPages, (p) => {
    const urls = p.facts.anchors.filter((a) => a.abs && /^(https?:\/\/|www\.)\S+$/i.test(a.text)).length;
    const long = p.facts.anchors.filter((a) => a.abs && a.text.length > 120).length;
    const parts = [urls ? `${urls} link dùng URL làm chữ` : "", long ? `${long} link chữ > 120 ký tự` : ""].filter(Boolean);
    return parts.length ? parts.join(", ") : null;
  }),
);

rule("deep-page", "links", "info", "Trang nằm sâu > 4 click từ trang bắt đầu", "Đưa link tới trang quan trọng lên gần trang chủ (danh mục, liên quan, breadcrumb).", D.crawlBudget, (c) =>
  each(c.htmlPages, (p) => (p.depth != null && p.depth > 4 ? `độ sâu ${p.depth}` : null)),
);

rule("url-style", "crawl", "info", "URL khó đọc (chữ hoa, gạch dưới, id phiên)", "Dùng URL chữ thường, từ nối bằng gạch ngang, không chứa session id; tham số không làm đổi nội dung thì bỏ.", D.url, (c) =>
  each(c.htmlPages, (p) => {
    const u = new URL(p.url);
    const why = [];
    if (/[A-Z]/.test(u.pathname)) why.push("chữ hoa");
    if (/_/.test(u.pathname)) why.push("gạch dưới");
    if (/[?&;](sid|sessionid|phpsessid|jsessionid|session)=/i.test(u.search + u.pathname)) why.push("session id");
    const keys = [...u.searchParams.keys()];
    if (new Set(keys).size < keys.length) why.push("tham số lặp khoá");
    if (/#!|#\//.test(p.url)) why.push("định tuyến bằng # (Google bỏ qua fragment)");
    if (p.url.length > 140) why.push(`${p.url.length} ký tự`);
    if (u.pathname.split("/").filter(Boolean).length > 5) why.push("sâu > 5 thư mục");
    if (/\/\//.test(u.pathname)) why.push("có // trong đường dẫn");
    return why.length ? why.join(", ") : null;
  }),
);

rule("hreflang-invalid", "i18n", "error", "Mã hreflang sai hoặc URL hreflang tương đối", "Dùng mã ISO 639-1 (+ tuỳ chọn ISO 3166-1 alpha-2), ví dụ vi, en, en-GB, x-default; href phải là URL tuyệt đối.", D.hreflang, (c) =>
  each(c.htmlPages, (p) => {
    const bad = p.facts.hreflangs.filter((h) => !VALID_HREFLANG.test(h.hreflang) || /-(uk|eu|un|\d{3})$/i.test(h.hreflang) || !/^https?:\/\//i.test(h.href ?? ""));
    return bad.length ? bad.map((h) => `${h.hreflang} → ${h.href}`).join(", ") : null;
  }),
);

rule("hreflang-self", "i18n", "warning", "Bộ hreflang không có dòng trỏ về chính trang", "Mỗi bản ngôn ngữ phải liệt kê cả chính nó và mọi bản còn lại.", D.hreflang, (c) =>
  each(c.htmlPages, (p) => {
    if (!p.facts.hreflangs.length || p.noindex) return null;
    const self = p.canonical ?? p.finalUrl;
    return p.facts.hreflangs.some((h) => h.abs && stripHash(h.abs) === self) ? null : "";
  }),
);

rule("hreflang-return", "i18n", "error", "hreflang không có link trả về (không đối xứng)", "Nếu trang A khai báo B là bản ngôn ngữ khác thì B cũng phải khai báo lại A; thiếu chiều về Google bỏ qua cặp đó.", D.hreflang, (c) =>
  each(c.htmlPages, (p) => {
    if (p.noindex) return null;
    const self = p.canonical ?? p.finalUrl;
    const out = [];
    for (const h of p.facts.hreflangs) {
      const u = h.abs && stripHash(h.abs);
      if (!u || u === self || h.hreflang === "x-default") continue;
      const t = c.lookup(u);
      if (!t?.facts) continue;
      if (!t.facts.hreflangs.some((x) => x.abs && stripHash(x.abs) === self)) out.push(`${h.hreflang} → ${u} không trỏ lại`);
    }
    return out.length ? out.join("; ") : null;
  }),
);

rule("hreflang-target-bad", "i18n", "error", "hreflang trỏ tới URL lỗi, redirect, noindex hoặc không canonical", "Mọi URL trong hreflang phải là URL canonical trả 200, index được.", D.hreflang, (c) =>
  each(c.indexable, (p) => {
    const out = [];
    for (const h of p.facts.hreflangs) {
      const u = h.abs && stripHash(h.abs);
      const t = u && c.lookup(u);
      if (!t) continue;
      if (t.status !== 200) out.push(`${h.hreflang} → HTTP ${t.status}`);
      else if (t.chain?.length) out.push(`${h.hreflang} redirect → ${t.finalUrl}`);
      else if (t.noindex) out.push(`${h.hreflang} → noindex`);
      else if (t.canonical && t.canonical !== t.finalUrl) out.push(`${h.hreflang} → không phải canonical (${t.canonical})`);
    }
    return out.length ? out.join("; ") : null;
  }),
);

rule("hreflang-conflict", "i18n", "error", "Một mã hreflang trỏ tới nhiều URL", "Mỗi mã ngôn ngữ chỉ một URL trong bộ hreflang của trang.", D.hreflang, (c) =>
  each(c.htmlPages, (p) => {
    const m = new Map();
    for (const h of p.facts.hreflangs) {
      const k = h.hreflang.toLowerCase();
      if (!m.has(k)) m.set(k, new Set());
      m.get(k).add(h.abs);
    }
    const bad = [...m].filter(([, s]) => s.size > 1).map(([k]) => k);
    return bad.length ? bad.join(", ") : null;
  }),
);

rule("hreflang-lang-mismatch", "i18n", "info", "hreflang khai báo ngôn ngữ khác với lang của trang đích", "Google xác định ngôn ngữ từ nội dung, không dùng thuộc tính lang; nhưng lệch nhau thường do gán nhầm URL trong hreflang. Kiểm lại URL có đúng bản ngôn ngữ đó không rồi sửa hreflang hoặc lang.", D.hreflang, (c) => {
  const out = new Map();
  for (const p of c.indexable) {
    for (const h of p.facts.hreflangs) {
      const code = h.hreflang?.toLowerCase();
      if (!code || code === "x-default" || !h.abs) continue;
      const t = c.lookup(stripHash(h.abs));
      const lang = t?.facts?.lang?.trim().toLowerCase();
      if (!lang || t.status !== 200) continue;
      if (lang.split(/[-_]/)[0] !== code.split("-")[0] && !out.has(t.url)) out.set(t.url, `hreflang="${h.hreflang}" nhưng trang có lang="${t.facts.lang}" (khai báo ở ${p.url})`);
    }
  }
  return [...out].map(([url, detail]) => ({ url, detail }));
});

rule("hreflang-x-default", "i18n", "info", "Bộ hreflang thiếu x-default", "Thêm hreflang=\"x-default\" trỏ về trang dành cho người dùng không khớp ngôn ngữ nào.", D.hreflang, (c) =>
  each(c.htmlPages, (p) => (p.facts.hreflangs.length && !p.facts.hreflangs.some((h) => h.hreflang.toLowerCase() === "x-default") ? "" : null)),
);

rule("jsonld-invalid", "structured-data", "error", "JSON-LD không parse được", "Sửa cú pháp JSON (dấu phẩy, ngoặc, chuỗi chưa escape). Kiểm tra bằng Rich Results Test.", D.sd, (c) =>
  each(c.htmlPages, (p) => p.facts.jsonld.filter((j) => !j.ok).map((j) => j.error)),
);

rule("jsonld-context", "structured-data", "error", "JSON-LD thiếu @context schema.org", "Mỗi khối JSON-LD gốc cần \"@context\": \"https://schema.org\".", D.sd, (c) =>
  each(c.htmlPages, (p) => (p.facts.jsonld.some((j) => j.ok && !contextOk(j.data)) ? "" : null)),
);

rule("schema-required", "structured-data", "error", "Structured data thiếu thuộc tính bắt buộc", "Bổ sung thuộc tính bắt buộc theo trang tài liệu của loại đó; thiếu thì không đủ điều kiện rich result.", D.sd, (c) => schemaFindings(c, "error"));

rule("schema-recommended", "structured-data", "info", "Structured data thiếu thuộc tính nên có", "Thêm thuộc tính khuyến nghị để tăng khả năng hiện rich result.", D.sd, (c) => schemaFindings(c, "rec"));

rule("schema-deprecated", "structured-data", "info", "Loại structured data Google không còn hiện rich result", "Không hại nhưng không còn lợi ích hiển thị; có thể giữ hoặc bỏ.", D.sdGeneral, (c) => {
  const out = schemaFindings(c, "note");
  for (const p of c.htmlPages) {
    for (const j of p.facts.jsonld) if (j.ok && walk(j.data).some((n) => [].concat(n.node["@type"]).includes("WebSite") && hasSearchAction(n.node))) out.push({ url: p.url, detail: "WebSite.potentialAction SearchAction — sitelinks search box đã bị Google bỏ (11/2024)" });
  }
  return out;
});

rule("schema-on-noindex", "structured-data", "info", "Structured data trên trang noindex (không đủ điều kiện rich result)", "Rich result chỉ áp dụng cho trang được index; bỏ qua nếu trang cố ý noindex. Trang trùng có canonical sang bản chính thì Google khuyên giữ cùng structured data, không cần bỏ.", D.sdGeneral, (c) =>
  each(c.htmlPages, (p) => (p.noindex && p.status === 200 && p.facts.jsonld.some((j) => j.ok) ? "noindex" : null)),
);

rule("site-name", "structured-data", "info", "Trang chủ chưa có WebSite structured data (site name)", "Thêm JSON-LD WebSite với name (tên site) và url (trang chủ) ở trang chủ để Google hiện đúng tên site; alternateName cho tên viết tắt.", D.siteNames, (c) => {
  const home = c.lookup(c.start);
  if (!home?.facts) return [];
  const sites = home.facts.jsonld.filter((j) => j.ok).flatMap((j) => walk(j.data)).filter((n) => [].concat(n.node["@type"]).includes("WebSite"));
  if (!sites.length || !sites.some((n) => n.node.name)) return [{ url: c.start, detail: "thiếu WebSite.name" }];
  if (sites.length > 1) return [{ url: c.start, detail: `${sites.length} node WebSite — chỉ nên một` }];
  const og = home.facts.og["og:site_name"];
  if (og && og !== sites[0].node.name) return [{ url: c.start, detail: `WebSite.name "${sites[0].node.name}" khác og:site_name "${og}"` }];
  return [];
});

rule("org-missing", "structured-data", "info", "Trang chủ chưa có Organization structured data", "Thêm JSON-LD Organization (name, url, logo, sameAs trỏ tới trang mạng xã hội chính thức) ở trang chủ để Google hiểu và phân biệt tổ chức của bạn.", AI_DOC.organization, (c) => {
  const home = c.lookup(c.start);
  if (!home?.facts) return [];
  const has = home.facts.jsonld.filter((j) => j.ok).flatMap((j) => walk(j.data)).some((n) => [].concat(n.node["@type"]).some((t) => /Organization|LocalBusiness|Corporation|Store|Restaurant/.test(String(t))));
  return has ? [] : [{ url: c.start, detail: "" }];
});

rule("og-image-missing", "appearance", "info", "Thiếu og:image (ảnh xem trước khi chia sẻ)", "Không ảnh hưởng xếp hạng Google nhưng quyết định ảnh khi chia sẻ lên Facebook, Zalo, Messenger…; thêm og:image URL tuyệt đối ≥ 1200×630 (thiếu og:title/og:description thì các nền tảng tự lấy <title>/meta description).", D.ogp, (c) =>
  each(c.indexable, (p) => (p.facts.og["og:image"] ? null : "")),
);

rule("og-image-relative", "appearance", "info", "og:image không phải URL tuyệt đối", "Dùng URL tuyệt đối https://… cho og:image.", D.ogp, (c) =>
  each(c.htmlPages, (p) => (p.facts.og["og:image"] && !/^https?:\/\//i.test(p.facts.og["og:image"]) ? p.facts.og["og:image"] : null)),
);

rule("favicon", "appearance", "warning", "Favicon không đạt yêu cầu của Google", "Khai báo <link rel=\"icon\"> ở trang chủ: ảnh vuông, ≥ 8×8 px (khuyến nghị > 48×48), định dạng Google nhận (ICO, PNG, GIF, JPEG, BMP, TIFF — không nhận SVG/WebP), URL ổn định, crawl được.", D.favicon, (c) => {
  const icons = c.favicon.icons;
  if (!icons.length) return c.favicon.ico === 200 ? [{ url: `${c.origin}/favicon.ico`, detail: "chỉ có /favicon.ico, nên khai báo <link rel=\"icon\">" }] : [{ url: c.start, detail: "không có <link rel=\"icon\"> và /favicon.ico lỗi" }];
  const out = [];
  for (const i of icons) {
    if (i.status !== 200) out.push({ url: i.href, detail: `HTTP ${i.status}` });
    else if (i.size?.svg || /svg|webp/i.test(i.type)) out.push({ url: i.href, detail: `định dạng ${i.type || "svg"} Google không dùng làm favicon trên Search` });
    else if (i.size && !i.size.svg && i.size.w !== i.size.h) out.push({ url: i.href, detail: `không vuông ${i.size.w}×${i.size.h}` });
    else if (i.size && !i.size.svg && i.size.w < 48) out.push({ url: i.href, detail: `${i.size.w}×${i.size.h} — nên > 48×48` });
  }
  if (c.robots.parsed) for (const i of icons) if (!isAllowed(c.robots.parsed, i.href)) out.push({ url: i.href, detail: "bị robots.txt chặn" });
  const good = icons.filter((i) => i.status === 200 && i.size && !i.size.svg && !/svg|webp/i.test(i.type) && i.size.w === i.size.h && i.size.w >= 48);
  return good.length ? [] : out;
});

function brokenAssets(c, urls, kind) {
  const bad = [];
  for (const u of new Set(urls.filter(Boolean).map(stripHash))) {
    const s = c.assetStatus?.get(u);
    if (s?.kind === kind && (s.status >= 400 || s.status === 0)) bad.push(`${short(u, 80)} (${s.status || s.error})`);
  }
  return bad.length ? bad.slice(0, 3).join(", ") + (bad.length > 3 ? ` … +${bad.length - 3}` : "") : null;
}

function malformedHref(h) {
  if (/^(javascript|mailto|tel|sms|data):|^#/i.test(h)) return false;
  if (h.includes("\\")) return true;
  if (/^(https?)\/\//i.test(h) || /^https?:\/?(?!\/)/i.test(h) || /^https?:\/{3,}/i.test(h)) return true;
  if (/^(htp|htps|htttp|htttps|ttp|ttps|hhttp|hhttps|http\.|https\.):/i.test(h)) return true;
  if (/^www\.[^/\s]+\.[a-z]{2,}/i.test(h)) return true;
  try {
    new URL(h, "https://x.invalid/");
    return false;
  } catch {
    return true;
  }
}

function brandOf(c) {
  const home = c.lookup(c.start);
  const site = home?.facts?.jsonld.filter((j) => j.ok).flatMap((j) => walk(j.data)).find((n) => [].concat(n.node["@type"]).includes("WebSite"))?.node.name;
  return site ?? home?.facts?.og["og:site_name"] ?? null;
}

function dupes(c, key) {
  const m = new Map();
  for (const p of c.indexable) {
    const k = key(p);
    if (!k) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(p.url);
  }
  return [...m].filter(([, us]) => us.length > 1).map(([k, us]) => ({ url: us[0], detail: `"${short(k, 60)}" — ${us.length} trang: ${us.slice(1, 4).join(", ")}` }));
}

function schemaFindings(c, level) {
  const out = [];
  for (const p of c.htmlPages) {
    for (const j of p.facts.jsonld) {
      if (!j.ok) continue;
      for (const n of walk(j.data)) for (const f of checkNode(n.node)) if (f.level === level) out.push({ url: p.url, detail: `${f.type}: ${f.msg}` });
    }
  }
  return out;
}

const bot = (c, token) => c.aiBots?.find((b) => b.token === token);
const robotsBlocked = (c, tokens) => tokens.map((t) => bot(c, t)).filter((b) => b && b.robots && !b.allowed).map((b) => `robots.txt chặn ${b.token}`);

rule("ai-google-blocked", "ai", "error", "Googlebot không crawl được trang bắt đầu (không có trong AI Overviews/AI Mode)", "AI Overviews và AI Mode lấy nguồn từ chỉ mục Google Search: trang phải cho Googlebot crawl, được index và được hiện snippet. Gỡ Disallow cho Googlebot.", AI_DOC.google, (c) =>
  robotsBlocked(c, ["Googlebot"]).map((detail) => ({ url: `${c.origin}/robots.txt`, detail })),
);

rule("ai-chatgpt-blocked", "ai", "warning", "robots.txt chặn OAI-SearchBot (không hiện trong ChatGPT search)", "OpenAI: site chặn OAI-SearchBot sẽ không được hiện trong câu trả lời ChatGPT search (chỉ còn link điều hướng). Cho phép OAI-SearchBot trong robots.txt và không chặn dải IP OpenAI công bố. Chặn GPTBot (huấn luyện) không ảnh hưởng.", AI_DOC.openai, (c) =>
  robotsBlocked(c, ["OAI-SearchBot"]).map((detail) => ({ url: `${c.origin}/robots.txt`, detail })),
);

rule("ai-perplexity-blocked", "ai", "warning", "robots.txt chặn PerplexityBot (không hiện trong Perplexity)", "Perplexity khuyên cho phép PerplexityBot trong robots.txt và cho phép dải IP họ công bố để site xuất hiện trong kết quả. PerplexityBot không dùng để huấn luyện mô hình.", AI_DOC.perplexity, (c) =>
  robotsBlocked(c, ["PerplexityBot"]).map((detail) => ({ url: `${c.origin}/robots.txt`, detail })),
);

rule("ai-claude-blocked", "ai", "warning", "robots.txt chặn Claude-SearchBot/Claude-User (giảm hiện diện trong Claude)", "Anthropic: chặn Claude-SearchBot làm site không được index cho tìm kiếm của Claude; chặn Claude-User làm Claude không đọc được trang khi người dùng hỏi trong Claude chat. Chặn ClaudeBot (huấn luyện) không ảnh hưởng hai việc này.", AI_DOC.anthropic, (c) =>
  robotsBlocked(c, ["Claude-SearchBot", "Claude-User"]).map((detail) => ({ url: `${c.origin}/robots.txt`, detail })),
);

rule("ai-copilot-blocked", "ai", "warning", "robots.txt chặn Bingbot (không có trong Bing và Copilot)", "Copilot lấy nguồn từ chỉ mục Bing; cho Bingbot crawl và gửi sitemap qua Bing Webmaster Tools.", AI_DOC.bingMeta, (c) =>
  robotsBlocked(c, ["Bingbot"]).map((detail) => ({ url: `${c.origin}/robots.txt`, detail })),
);

rule("ai-bot-http-blocked", "ai", "info", "Bot AI bị máy chủ/WAF chặn dù trình duyệt vào được", "Thử tải trang bắt đầu bằng user-agent chính thức của từng bot: trình duyệt nhận 200 còn bot nhận 4xx/5xx thường là do WAF/CDN (vd. Cloudflare chặn AI crawler, Bot Fight Mode). Kiểm cài đặt bot của CDN và cho phép bot theo dải IP nhà cung cấp công bố. Có thể báo nhầm nếu WAF chỉ chặn bot giả mạo (đúng IP thì vẫn vào được).", AI_DOC.perplexity, (c) =>
  (c.aiBots ?? []).filter((b) => b.purpose === "search" && b.status != null && b.defaultStatus === 200 && (b.status >= 400 || b.status === 0)).map((b) => ({ url: c.start, detail: `${b.token} (${b.product}) nhận HTTP ${b.status || "lỗi kết nối"}` })),
);

rule("ai-user-fetch-blocked", "ai", "info", "ChatGPT-User / Perplexity-User bị máy chủ/WAF chặn", "Hai bot này chạy khi người dùng hỏi hoặc dán link trong ChatGPT / Perplexity; bị chặn thì AI không đọc được trang để trả lời và dẫn link. robots.txt có thể không áp dụng cho chúng (OpenAI, Perplexity nói vậy), nên kiểm soát nằm ở WAF: cho phép dải IP https://openai.com/chatgpt-user.json và https://www.perplexity.ai/perplexity-user.json.", AI_DOC.openai, (c) =>
  (c.aiBots ?? []).filter((b) => b.purpose === "user" && b.status != null && b.defaultStatus === 200 && (b.status >= 400 || b.status === 0)).map((b) => ({ url: c.start, detail: `${b.token} nhận HTTP ${b.status || "lỗi kết nối"}` })),
);

rule("ai-max-snippet-low", "ai", "info", "max-snippet rất ngắn — AI chỉ dùng được đoạn trích ngắn", "Google: max-snippet giới hạn đoạn văn dùng trong kết quả, kể cả AI Overviews/AI Mode. Giá trị dưới ~160 ký tự làm trang khó được trích dẫn đầy đủ; dùng max-snippet:-1 nếu không cần giới hạn.", AI_DOC.googleControls, (c) =>
  each(c.indexable, (p) => {
    const m = robotsDirectives(p).map((d) => d.match(/^max-snippet\s*:\s*(\d+)$/)?.[1]).find(Boolean);
    return m && Number(m) > 0 && Number(m) < 160 ? `max-snippet:${m}` : null;
  }),
);

rule("ai-article-date-missing", "ai", "info", "Bài viết không có ngày đăng/cập nhật máy đọc được", "Google khuyên giữ thông tin chính xác, cập nhật và hiện ngày rõ ràng: thêm ngày hiển thị trên trang và datePublished/dateModified trong Article structured data. Chỉ đổi ngày khi nội dung thật sự đổi.", AI_DOC.publicationDates, (c) =>
  each(c.indexable, (p) => {
    const a = articleInfo(p);
    return a.isArticle && !a.date ? "không thấy datePublished/dateModified, article:*_time hay <time datetime>" : null;
  }),
);

rule("ai-nosnippet", "ai", "warning", "Trang chặn snippet (nosnippet / max-snippet:0) — không làm nguồn cho AI Overviews/AI Mode", "Google: nosnippet và max-snippet ngăn nội dung được dùng làm đầu vào trực tiếp cho AI Overviews/AI Mode; trang phải được hiện snippet mới đủ điều kiện. Chỉ giữ nếu cố ý; muốn giấu một đoạn thì dùng data-nosnippet cho đoạn đó.", AI_DOC.googleControls, (c) =>
  each(c.indexable, (p) => robotsDirectives(p).filter((d) => d === "nosnippet" || /^max-snippet\s*:\s*0$/.test(d)).join(", ") || null),
);

rule("ai-copilot-excluded", "ai", "warning", "Trang bị loại khỏi Copilot (noindex cho Bingbot / noarchive / ai-grounding:disallow)", "Bing: noarchive (không kèm nocache) = không link trong Chat/Copilot; ai-grounding:disallow = không dùng làm nguồn câu trả lời AI. Từ 1/2/2027 Microsoft thay noarchive/nocache bằng ai-training / ai-grounding; nếu chỉ muốn chặn huấn luyện thì dùng ai-training:disallow thay vì noarchive.", AI_DOC.bingAiPref, (c) =>
  each(c.indexable, (p) => {
    const d = bingDirectives(p);
    if (d.includes("noindex")) return "noindex cho Bingbot";
    if (d.some((x) => /^ai-grounding\s*:\s*disallow$/.test(x))) return "ai-grounding:disallow";
    if (d.includes("noarchive") && !d.includes("nocache")) return "noarchive";
    return null;
  }),
);

rule("ai-copilot-limited", "ai", "info", "Trang giới hạn Copilot (nocache / ai-grounding:disallowextended)", "nocache: Copilot chỉ hiện URL, title, snippet. ai-grounding:disallowextended: chỉ dùng trong sản phẩm của Microsoft, không qua dịch vụ grounding cho bên thứ ba. Đúng ý thì bỏ qua.", AI_DOC.bingAiPref, (c) =>
  each(c.indexable, (p) => {
    const d = bingDirectives(p);
    if (d.some((x) => /^ai-grounding\s*:\s*disallowextended$/.test(x))) return "ai-grounding:disallowextended";
    if (d.includes("nocache")) return "nocache";
    return null;
  }),
);

rule("ai-raw-html-thin", "ai", "info", "Nội dung chính chỉ có sau khi chạy JavaScript", "Google render được JavaScript; OpenAI, Perplexity, Anthropic không công bố bot của họ có chạy JavaScript hay không. Render phía server (SSR/SSG) nội dung chính để mọi bot đọc được ngay trong HTML.", AI_DOC.google, (c) =>
  each(c.indexable, (p) => (p.facts.words < 30 && p.facts.scripts > 0 && !p.facts.headings.some((h) => h.text) ? `${p.facts.words} từ trong HTML gốc` : null)),
);

export const RULES = R;

export function prepare(crawl) {
  const enrich = (p) => {
    if (!p) return p;
    p.noindex = p.facts ? noindexOf(p) : false;
    p.canonical = p.facts ? canonicalOf(p) : null;
    p.indexable = p.status === 200 && !!p.facts && !p.noindex && (!p.canonical || p.canonical === p.finalUrl) && !p.chain?.length;
    return p;
  };
  for (const p of crawl.pages.values()) enrich(p);
  for (const p of crawl.probes.values()) enrich(p);
  const pages = [...crawl.pages.values()];
  const htmlPages = pages.filter((p) => p.facts && !p.chain?.length);
  const linked = new Set(crawl.inlinks.keys());
  const crawlCoverage = linked.size ? [...linked].filter((u) => crawl.pages.has(u)).length / linked.size : 1;
  return { ...crawl, pages, htmlPages, indexable: htmlPages.filter((p) => p.indexable), crawlCoverage };
}

export function runRules(ctx, { only, skip } = {}) {
  const results = [];
  for (const r of RULES) {
    if (only?.length && !only.includes(r.id) && !only.includes(r.cat)) continue;
    if (skip?.includes(r.id) || skip?.includes(r.cat)) continue;
    let findings;
    try {
      findings = r.check(ctx);
    } catch (e) {
      findings = [{ url: "", detail: `lỗi khi chạy luật: ${e.message}` }];
    }
    results.push({ ...r, check: undefined, findings });
  }
  return results;
}
