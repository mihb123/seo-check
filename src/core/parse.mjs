import { parse } from "node-html-parser";

const HEAD_OK = new Set(["title", "meta", "link", "script", "style", "noscript", "base", "template"]);
const SKIP_TEXT = "script, style, noscript, template, svg";

export const norm = (s) => (s ?? "").replace(/\s+/g, " ").trim();

export function hash(s) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

function abs(href, base) {
  if (href == null) return null;
  try {
    return new URL(href.trim(), base).href;
  } catch {
    return null;
  }
}

export function extract(html, pageUrl) {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: true, pre: true } });
  const head = root.querySelector("head");
  const body = root.querySelector("body") ?? root;
  const htmlEl = root.querySelector("html");
  const baseRaw = root.querySelectorAll("base").map((b) => b.getAttribute("href"));
  const baseHref = abs(baseRaw[0], pageUrl) ?? pageUrl;
  const host = new URL(pageUrl).host;
  const inBody = (el) => !!el.closest("body");

  let headBroken = null;
  if (head) {
    for (const n of head.childNodes) {
      if (n.nodeType !== 1) continue;
      const t = n.rawTagName?.toLowerCase();
      if (t && !HEAD_OK.has(t)) {
        headBroken = t;
        break;
      }
    }
  }
  const headKids = head ? head.childNodes.filter((n) => n.nodeType === 1) : [];
  const badIndex = headBroken ? headKids.findIndex((n) => n.rawTagName?.toLowerCase() === headBroken) : -1;
  const lateHead = (el) => badIndex >= 0 && headKids.indexOf(el) > badIndex;

  const titles = root.querySelectorAll("title").filter((t) => !t.closest("svg"));
  const metas = root.querySelectorAll("meta").map((m) => ({
    name: (m.getAttribute("name") ?? m.getAttribute("property") ?? m.getAttribute("http-equiv") ?? "").toLowerCase(),
    content: m.getAttribute("content") ?? "",
    charset: m.getAttribute("charset"),
    inBody: inBody(m),
    late: lateHead(m),
  }));
  const meta = (n) => metas.filter((m) => m.name === n);
  const links = root.querySelectorAll("link").map((l) => ({
    rel: (l.getAttribute("rel") ?? "").toLowerCase().split(/\s+/).filter(Boolean),
    href: l.getAttribute("href"),
    abs: abs(l.getAttribute("href"), baseHref),
    hreflang: l.getAttribute("hreflang"),
    media: l.getAttribute("media"),
    lang: l.getAttribute("lang"),
    sizes: l.getAttribute("sizes"),
    type: l.getAttribute("type"),
    inBody: inBody(l),
    late: lateHead(l),
  }));

  const headings = root.querySelectorAll("h1, h2, h3, h4, h5, h6").map((h) => ({ level: Number(h.rawTagName[1]), text: norm(h.text) }));

  const images = body.querySelectorAll("img").map((img, i) => ({
    index: i,
    src: img.getAttribute("src"),
    abs: abs(img.getAttribute("src"), baseHref),
    srcset: img.getAttribute("srcset"),
    alt: img.getAttribute("alt"),
    width: img.getAttribute("width"),
    height: img.getAttribute("height"),
    loading: (img.getAttribute("loading") ?? "").toLowerCase(),
    fetchpriority: (img.getAttribute("fetchpriority") ?? "").toLowerCase(),
    hidden: img.getAttribute("aria-hidden") === "true" || img.getAttribute("role") === "presentation",
  }));

  const anchors = body.querySelectorAll("a").map((a) => {
    const href = a.getAttribute("href");
    const imgAlt = a.querySelectorAll("img").map((i) => i.getAttribute("alt") ?? "").join(" ");
    const target = href && !/^\s*(javascript:|mailto:|tel:|sms:|#)/i.test(href) ? abs(href, baseHref) : null;
    let internal = false;
    try {
      internal = !!target && new URL(target).host === host;
    } catch {
      internal = false;
    }
    return {
      href,
      abs: target,
      internal,
      scheme: href ? (href.trim().match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase() ?? "http") : null,
      text: norm(a.text),
      label: norm(a.getAttribute("aria-label") ?? a.getAttribute("title") ?? imgAlt),
      rel: (a.getAttribute("rel") ?? "").toLowerCase().split(/\s+/).filter(Boolean),
      onclick: a.hasAttribute("onclick"),
      button: a.getAttribute("role") === "button",
    };
  });

  const jsonld = root.querySelectorAll('script[type="application/ld+json"]').map((s) => {
    const raw = s.rawText ?? s.innerHTML;
    try {
      return { ok: true, data: JSON.parse(raw) };
    } catch (e) {
      return { ok: false, error: e.message, raw: raw.slice(0, 200) };
    }
  });
  const microdata = root.querySelectorAll("[itemtype]").map((e) => e.getAttribute("itemtype"));

  const textRoot = parse(body.toString(), { comment: false });
  for (const el of textRoot.querySelectorAll(SKIP_TEXT)) el.remove();
  const text = norm(textRoot.text);
  const words = text ? text.split(" ").length : 0;
  const firstParagraph = norm(textRoot.querySelectorAll("p").map((p) => p.text).find((t) => norm(t).length > 40) ?? "");

  const insecure = [];
  if (pageUrl.startsWith("https:")) {
    for (const el of root.querySelectorAll("img[src], script[src], iframe[src], video[src], audio[src], source[src], link[rel=stylesheet][href]")) {
      const v = el.getAttribute("src") ?? el.getAttribute("href");
      if (v && /^http:\/\//i.test(v.trim())) insecure.push(v.trim());
    }
  }

  const stylesheets = links.filter((l) => l.rel.includes("stylesheet")).map((l) => l.abs).filter(Boolean);
  const scriptSrcs = root.querySelectorAll("script[src]").map((s) => abs(s.getAttribute("src"), baseHref)).filter(Boolean);

  const itemprop = (n) => root.querySelectorAll(`[itemprop="${n}"]`).map((e) => e.getAttribute("content") ?? e.getAttribute("datetime") ?? "").find(Boolean) ?? null;
  const iframes = body.querySelectorAll("iframe").map((f) => abs(f.getAttribute("src"), baseHref)).filter(Boolean);

  return {
    doctype: /^\s*(<!--[\s\S]*?-->\s*)*<!doctype html/i.test(html),
    base: baseRaw,
    viewports: meta("viewport").length,
    phpError: /<b>(fatal error|warning|parse error|notice|deprecated)<\/b>:.{0,300}? on line <b>\d+<\/b>/i.test(html),
    placeholder: /lorem ipsum dolor/i.test(text),
    lang: htmlEl?.getAttribute("lang") ?? null,
    headBroken,
    titles: titles.map((t) => ({ text: norm(t.text), inBody: inBody(t) })),
    title: norm(titles.find((t) => !inBody(t))?.text ?? titles[0]?.text ?? ""),
    descriptions: meta("description"),
    robotsMeta: [...meta("robots"), ...meta("googlebot")],
    bingMeta: meta("bingbot"),
    verify: { google: meta("google-site-verification").length > 0, bing: meta("msvalidate.01").length > 0 },
    dataNosnippet: body.querySelectorAll("[data-nosnippet]").length,
    viewport: meta("viewport")[0]?.content ?? null,
    charset: metas.some((m) => m.charset) || metas.some((m) => m.name === "content-type"),
    contentLanguage: meta("content-language")[0]?.content ?? null,
    refresh: meta("refresh")[0]?.content ?? null,
    og: Object.fromEntries(metas.filter((m) => m.name.startsWith("og:")).map((m) => [m.name, m.content])),
    twitter: Object.fromEntries(metas.filter((m) => m.name.startsWith("twitter:")).map((m) => [m.name, m.content])),
    canonicals: links.filter((l) => l.rel.includes("canonical")),
    hreflangs: links.filter((l) => l.rel.includes("alternate") && l.hreflang),
    icons: links.filter((l) => l.rel.includes("icon") || l.rel.includes("apple-touch-icon")),
    stylesheets,
    scriptSrcs,
    inlineScripts: root.querySelectorAll("script:not([src])").filter((s) => !/json/i.test(s.getAttribute("type") ?? "")).length,
    frames: root.querySelectorAll("frameset, frame").length,
    iframes,
    metaDates: {
      published: meta("article:published_time")[0]?.content ?? itemprop("datePublished"),
      modified: meta("article:modified_time")[0]?.content ?? meta("og:updated_time")[0]?.content ?? itemprop("dateModified"),
    },
    timeTags: body.querySelectorAll("time[datetime]").slice(0, 5).map((t) => t.getAttribute("datetime")),
    author: meta("author")[0]?.content?.trim() || itemprop("author") || (links.some((l) => l.rel.includes("author")) || body.querySelectorAll('a[rel~="author"]').length ? "rel=author" : null),
    videos: body.querySelectorAll("video").length + iframes.filter((u) => /youtube\.com|youtu\.be|vimeo\.com|tiktok\.com/i.test(u)).length,
    headings,
    images,
    anchors,
    jsonld,
    microdata,
    words,
    firstParagraph: firstParagraph.slice(0, 300),
    textHash: words >= 20 ? hash(text.toLowerCase()) : null,
    scripts: scriptSrcs.length,
    insecure,
  };
}
