import { extract } from "./parse.mjs";
import { timeoutSignal } from "./http.mjs";
import { isAllowed, parseRobots } from "./robots.mjs";
import { loadSitemaps } from "./sitemap.mjs";

const SKIP_EXT = /\.(png|jpe?g|gif|webp|avif|svg|ico|pdf|zip|gz|mp4|mp3|webm|woff2?|ttf|css|js|json|xml|txt)$/i;

export const stripHash = (u) => {
  const x = new URL(u);
  x.hash = "";
  return x.href;
};

const COLON_DIRECTIVES = new Set(["unavailable_after", "max-snippet", "max-image-preview", "max-video-preview", "ai-grounding", "ai-training"]);

export function robotsDirectives(page, bot = "googlebot") {
  const out = [];
  const metas = bot === "googlebot" ? (page.facts?.robotsMeta ?? []) : [...(page.facts?.robotsMeta ?? []).filter((m) => m.name === "robots"), ...(page.facts?.[`${bot.replace(/bot$/, "")}Meta`] ?? [])];
  for (const m of metas) out.push(...m.content.toLowerCase().split(",").map((s) => s.trim()));
  let ua = null;
  for (const raw of (page.headers?.["x-robots-tag"] ?? "").toLowerCase().split(",")) {
    let s = raw.trim();
    const m = s.match(/^([a-z0-9_-]+)\s*:\s*(.*)$/);
    if (m && !COLON_DIRECTIVES.has(m[1])) {
      ua = m[1];
      s = m[2].trim();
    }
    if (s && (!ua || ua === bot)) out.push(s);
  }
  return out;
}

export function noindexOf(page) {
  return robotsDirectives(page).some((d) => d === "noindex" || d === "none");
}

export function canonicalOf(page) {
  const c = page.facts?.canonicals?.find((l) => !l.inBody && !l.late);
  return c?.abs ? stripHash(c.abs) : null;
}

export function isHtml(res) {
  return res.contentType.includes("text/html") || res.contentType.includes("xhtml");
}

const headerObj = (h) => Object.fromEntries([...h.entries()].map(([k, v]) => [k.toLowerCase(), v]));

export const SLOW_TTFB = 800;

const median = (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function remeasureSlow(client, pages, log, { maxPages = 10, runs = 3 } = {}) {
  const slow = pages.filter((p) => p.status === 200 && p.ttfb > SLOW_TTFB).sort((a, b) => b.ttfb - a.ttfb);
  if (!slow.length) return;
  const sample = slow.slice(0, maxPages);
  log({ phase: "ttfb", message: `Đo lại ${sample.length} trang phản hồi chậm` });
  for (const p of sample) {
    const ok = [];
    for (let i = 0; i < runs; i++) {
      const r = await client.measure(p.finalUrl);
      if (r.status === 200) ok.push(r);
    }
    if (!ok.length) continue;
    const times = ok.map((r) => r.ttfb);
    const h = ok[ok.length - 1].headers;
    p.ttfb = median(times);
    p.ms = median(ok.map((r) => r.ms));
    p.ttfbRuns = { n: ok.length, min: Math.min(...times), max: Math.max(...times), cache: ["cf-cache-status", "x-cache", "x-vercel-cache", "age"].filter((k) => h.get(k)).map((k) => `${k}: ${h.get(k)}`).join(", ") };
  }
  const confirmed = sample.filter((p) => p.ttfb > SLOW_TTFB).length;
  if (confirmed * 2 < sample.length) for (const p of slow.slice(maxPages)) p.ttfbUnconfirmed = true;
}

export async function crawl(client, start, { maxPages = 60, sitemapSample = 20, linkCheck = 200, assetCheck = 200, log = () => {} } = {}) {
  const startUrl = stripHash(start);
  const origin = new URL(startUrl).origin;
  const host = new URL(startUrl).host;
  const sameSite = (u) => {
    try {
      return new URL(u).host === host;
    } catch {
      return false;
    }
  };

  log({ phase: "robots", message: "Đọc robots.txt" });
  const robotsRes = await client.get(`${origin}/robots.txt`);
  const robots = robotsRes.status === 200 && robotsRes.body != null && !isHtml(robotsRes) ? parseRobots(robotsRes.body) : null;

  log({ phase: "sitemap", message: "Đọc sitemap" });
  const roots = robots?.sitemaps?.length ? robots.sitemaps : [`${origin}/sitemap.xml`];
  const sitemap = await loadSitemaps(client, roots);

  const pages = new Map();
  const queued = new Set();
  const frontier = [];
  const inlinks = new Map();
  const blocked = new Map();
  const push = (url, depth, from) => {
    if (from) {
      if (!inlinks.has(url)) inlinks.set(url, new Set());
      inlinks.get(url).add(from);
    }
    if (queued.has(url)) return;
    queued.add(url);
    frontier.push({ url, depth });
  };

  push(startUrl, 0);
  const smUrls = [...sitemap.urls.keys()].filter(sameSite);
  const step = Math.max(1, Math.floor(smUrls.length / Math.max(1, sitemapSample)));
  for (let i = 0; i < smUrls.length && i / step < sitemapSample; i += step) push(stripHash(smUrls[i]), null);

  async function visit({ url, depth }) {
    const res = await client.get(url);
    const page = { url, depth, finalUrl: res.finalUrl, status: res.status, chain: res.chain, ttfb: res.ttfb, ms: res.ms, bytes: res.bytes, error: res.error, contentType: res.contentType, headers: headerObj(res.headers), html: isHtml(res), facts: null };
    if (res.status === 200 && page.html && res.body) page.facts = extract(res.body, res.finalUrl);
    pages.set(url, page);
    if (!page.facts) return;
    for (const a of page.facts.anchors) {
      if (!a.abs || !sameSite(a.abs)) continue;
      const u = stripHash(a.abs);
      if (SKIP_EXT.test(new URL(u).pathname)) continue;
      if (!isAllowed(robots, u)) {
        if (!blocked.has(u)) blocked.set(u, new Set());
        blocked.get(u).add(url);
        continue;
      }
      push(u, depth == null ? null : depth + 1, url);
    }
  }

  while (frontier.length && pages.size < maxPages) {
    frontier.sort((a, b) => (a.depth ?? 99) - (b.depth ?? 99));
    const batch = frontier.splice(0, Math.min(8, maxPages - pages.size));
    log({ phase: "pages", message: `Crawl trang ${pages.size + batch.length}/${maxPages}`, done: pages.size, total: Math.min(maxPages, pages.size + frontier.length + batch.length), url: batch[0]?.url });
    await Promise.all(batch.map(visit));
  }

  const seen = new Map([[startUrl, 0]]);
  const queue = [startUrl];
  while (queue.length) {
    const cur = queue.shift();
    const p = pages.get(cur);
    const next = p?.chain?.length && sameSite(p.finalUrl) ? [stripHash(p.finalUrl)] : [];
    for (const a of p?.facts?.anchors ?? []) if (a.abs && sameSite(a.abs)) next.push(stripHash(a.abs));
    for (const u of next) {
      if (seen.has(u) || !pages.has(u)) continue;
      seen.set(u, seen.get(cur) + 1);
      queue.push(u);
    }
  }
  for (const p of pages.values()) p.depth = seen.get(p.url) ?? null;

  const unvisited = frontier.map((f) => f.url).filter((u) => inlinks.has(u)).slice(0, linkCheck);
  log({ phase: "links", message: `Kiểm ${unvisited.length} link nội bộ chưa crawl` });
  const linkStatus = new Map();
  await Promise.all(
    unvisited.map(async (u) => {
      let r = await client.get(u, { method: "HEAD" });
      if (r.status === 405 || r.status === 501 || r.status === 0) r = await client.get(u);
      linkStatus.set(u, { status: r.status, chain: r.chain, finalUrl: r.finalUrl });
    }),
  );

  const baseHost = new URL(startUrl).hostname.replace(/^www\./, "");
  const ownAsset = (u) => {
    try {
      const x = new URL(u);
      return /^https?:$/.test(x.protocol) && (x.host === host || x.hostname === baseHost || x.hostname.endsWith(`.${baseHost}`));
    } catch {
      return false;
    }
  };
  const assetKinds = new Map();
  for (const p of pages.values()) {
    for (const i of p.facts?.images ?? []) if (i.abs && ownAsset(i.abs) && !assetKinds.has(stripHash(i.abs))) assetKinds.set(stripHash(i.abs), "img");
    for (const a of [...(p.facts?.stylesheets ?? []), ...(p.facts?.scriptSrcs ?? [])]) if (ownAsset(a) && !assetKinds.has(stripHash(a))) assetKinds.set(stripHash(a), "resource");
  }
  const assetList = [...assetKinds.keys()].filter((a) => !robots || isAllowed(robots, a)).slice(0, assetCheck);
  log({ phase: "assets", message: `Kiểm ${assetList.length} ảnh/CSS/JS nội bộ` });
  const assetStatus = new Map();
  await Promise.all(
    assetList.map(async (u) => {
      let r = await client.get(u, { method: "HEAD" });
      if (r.status === 405 || r.status === 501 || r.status === 0 || r.status === 403) r = await client.get(u);
      assetStatus.set(u, { kind: assetKinds.get(u), status: r.status, error: r.error ?? null });
    }),
  );

  async function probe(url) {
    if (pages.has(url)) return pages.get(url);
    const res = await client.get(url);
    const p = { url, depth: null, probe: true, finalUrl: res.finalUrl, status: res.status, chain: res.chain, ttfb: res.ttfb, ms: res.ms, bytes: res.bytes, error: res.error, contentType: res.contentType, headers: headerObj(res.headers), html: isHtml(res), facts: null };
    if (res.status === 200 && p.html && res.body) p.facts = extract(res.body, res.finalUrl);
    return p;
  }

  const probes = new Map();
  const targets = new Set();
  for (const p of pages.values()) {
    const c = canonicalOf(p);
    if (c && c !== p.url && c !== p.finalUrl) targets.add(c);
    for (const h of p.facts?.hreflangs ?? []) if (h.abs) targets.add(stripHash(h.abs));
  }
  const extra = [...targets].filter((u) => !pages.has(u)).slice(0, 150);
  log({ phase: "probes", message: `Kiểm ${extra.length} URL canonical/hreflang` });
  await Promise.all(extra.map(async (u) => probes.set(u, await probe(u))));

  log({ phase: "site", message: "Soft 404, biến thể host, favicon" });
  const rand = `${origin}/seo-check-${Math.random().toString(36).slice(2, 10)}-khong-ton-tai`;
  const u = new URL(startUrl);
  const variants = {};
  if (u.protocol === "https:") variants.http = `http://${u.host}${u.pathname}`;
  variants.www = u.hostname.startsWith("www.") ? `${u.protocol}//${u.hostname.slice(4)}${u.port ? `:${u.port}` : ""}/` : `${u.protocol}//www.${u.host}/`;
  const sample = [...pages.values()].find((p) => p.status === 200 && p.html && new URL(p.url).pathname.length > 1);
  if (sample) {
    const su = new URL(sample.url);
    variants.slash = su.pathname.endsWith("/") ? `${su.origin}${su.pathname.slice(0, -1)}${su.search}` : `${su.origin}${su.pathname}/${su.search}`;
    variants.slashFrom = sample.url;
    variants.upper = /[a-z]/.test(su.pathname) ? `${su.origin}${su.pathname.toUpperCase()}${su.search}` : null;
  }
  const [soft404, http, www, slash, favicon, upper] = await Promise.all([
    client.get(rand),
    variants.http ? client.get(variants.http) : null,
    client.get(variants.www).catch(() => null),
    variants.slash ? client.get(variants.slash) : null,
    client.get(`${origin}/favicon.ico`),
    variants.upper ? client.get(variants.upper) : null,
  ]);
  const home = pages.get(startUrl);
  const iconLinks = home?.facts?.icons ?? [];
  const icons = await Promise.all(
    iconLinks.filter((l) => l.abs && l.rel.includes("icon")).slice(0, 4).map(async (l) => {
      const r = await fetch(l.abs, { headers: { "user-agent": client.ua }, signal: timeoutSignal(15000, client.signal) }).catch(() => null);
      const buf = r?.ok ? new Uint8Array(await r.arrayBuffer()) : null;
      return { href: l.abs, declared: l.sizes, status: r?.status ?? 0, type: (r?.headers.get("content-type") ?? "").split(";")[0].trim(), size: buf ? imageSize(buf) : null };
    }),
  );

  await remeasureSlow(client, [...pages.values()], log);

  const assets = new Map();
  if (robots) {
    for (const p of [...pages.values()].slice(0, 10)) {
      for (const a of [...(p.facts?.stylesheets ?? []), ...(p.facts?.scriptSrcs ?? [])]) {
        if (sameSite(a) && !isAllowed(robots, a)) assets.set(a, p.url);
      }
    }
  }

  return {
    start: startUrl,
    origin,
    host,
    robots: { status: robotsRes.status, error: robotsRes.error, bytes: robotsRes.bytes, chain: robotsRes.chain, parsed: robots, isHtml: isHtml(robotsRes), blockedAssets: assets, body: robotsRes.body?.slice(0, 5000) ?? null },
    sitemap,
    pages,
    probes,
    inlinks,
    blocked,
    linkStatus,
    assetStatus,
    soft404: { url: rand, status: soft404.status, chain: soft404.chain, html: isHtml(soft404) },
    variants: { ...variants, res: { http, www, slash, upper } },
    favicon: { ico: favicon.status, icons },
    sameSite,
    lookup: (url) => pages.get(url) ?? probes.get(url) ?? null,
  };
}

export function imageSize(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], h: (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23] };
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return { w: b[6] || 256, h: b[7] || 256 };
  if (b[0] === 0x47 && b[1] === 0x49) return { w: b[6] | (b[7] << 8), h: b[8] | (b[9] << 8) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) break;
      const m = b[i + 1];
      const len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xc3) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + len;
    }
  }
  if (b[0] === 0x52 && b[8] === 0x57) {
    const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (chunk === "VP8X") return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (chunk === "VP8 ") return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff };
    if (chunk === "VP8L") return { w: 1 + (((b[22] & 0x3f) << 8) | b[21]), h: 1 + (((b[24] & 0xf) << 10) | (b[23] << 2) | ((b[22] & 0xc0) >> 6)) };
  }
  const svg = new TextDecoder().decode(b.subarray(0, 2000));
  if (/<svg[\s>]/i.test(svg)) {
    const vb = svg.match(/viewBox\s*=\s*"[\d.\s-]*?\s([\d.]+)\s+([\d.]+)"/i);
    return vb ? { w: Number(vb[1]), h: Number(vb[2]), svg: true } : { svg: true };
  }
  return null;
}
