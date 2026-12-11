import { canonicalOf, crawl } from "./crawl.mjs";
import { createClient, UA } from "./http.mjs";
import { psiRules, runPsi } from "./psi.mjs";
import { GROUPS, groupOf, score } from "./report.mjs";
import { prepare, runRules } from "./rules/index.mjs";
import { walk } from "./rules/schema.mjs";
import { snippet } from "./serp.mjs";
import { keywordCheck } from "./keyword.mjs";
import { linkRank, siteStats } from "./stats.mjs";
import { AI_DOC, bingDirectives, probeBots, robotsAiSignals } from "./ai.mjs";
import { robotsDirectives } from "./crawl.mjs";

export const DEFAULTS = { maxPages: 60, sitemapSample: 20, concurrency: 4, psi: false, ua: "default", only: [], skip: [], ignore: [], keyword: "" };

export function normalizeUrl(input) {
  const s = String(input ?? "").trim();
  if (!s) throw new Error("Thiếu URL");
  if ((/^[a-z][a-z0-9+.-]*:\/\//i.test(s) || /^(mailto|javascript|tel|data|file|ftp):/i.test(s)) && !/^https?:\/\//i.test(s)) throw new Error("Chỉ hỗ trợ URL http/https");
  const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  if (!/^https?:$/.test(url.protocol)) throw new Error("Chỉ hỗ trợ http/https");
  return url.href;
}

function pageSummary(p, findingsByUrl, ctx, ilr) {
  const f = p.facts;
  const types = new Set();
  for (const j of f?.jsonld ?? []) if (j.ok) for (const n of walk(j.data)) for (const t of [].concat(n.node["@type"])) types.add(String(t));
  const desc = f?.descriptions?.[0]?.content?.trim() ?? "";
  return {
    url: p.url,
    finalUrl: p.finalUrl,
    status: p.status,
    error: p.error ?? null,
    redirect: p.chain?.length ? p.chain.map((h) => h.status) : [],
    depth: p.depth,
    ttfb: p.ttfb,
    bytes: p.bytes,
    encoding: p.headers?.["content-encoding"] ?? null,
    indexable: !!p.indexable,
    noindex: !!p.noindex,
    canonical: p.canonical ?? null,
    title: f?.title ?? null,
    description: desc || null,
    serp: f ? snippet({ url: p.finalUrl, title: f.title, description: desc }) : null,
    lang: f?.lang ?? null,
    h1: f?.headings.filter((h) => h.level === 1).map((h) => h.text) ?? [],
    headings: f?.headings.slice(0, 60) ?? [],
    words: f?.words ?? 0,
    images: f ? { total: f.images.length, noAlt: f.images.filter((i) => i.alt == null && !i.hidden).length } : null,
    links: f ? { internal: f.anchors.filter((a) => a.internal).length, external: f.anchors.filter((a) => a.abs && !a.internal).length } : null,
    hreflang: f?.hreflangs.map((h) => ({ lang: h.hreflang, href: h.abs })) ?? [],
    schema: [...types],
    og: f ? { title: f.og["og:title"] ?? null, description: f.og["og:description"] ?? null, image: f.og["og:image"] ?? null } : null,
    resources: f ? { css: f.stylesheets.length, js: f.scriptSrcs.length } : null,
    inlinks: ctx.inlinks.get(p.url)?.size ?? 0,
    ilr: ilr.get(p.url) ?? null,
    issues: findingsByUrl.get(p.url) ?? [],
  };
}

function aiSummary(ctx, score) {
  const ok = ctx.indexable.filter((p) => !robotsDirectives(p).some((d) => d === "nosnippet" || /^max-snippet\s*:\s*0$/.test(d)));
  const copilot = ok.filter((p) => {
    const d = bingDirectives(p);
    return !d.some((x) => /^ai-grounding\s*:\s*disallow$/.test(x)) && !(d.includes("noarchive") && !d.includes("nocache"));
  });
  return {
    score,
    summary: { error: 0, warning: 0, info: 0 },
    bots: ctx.aiBots,
    eligible: { indexable: ctx.indexable.length, google: ok.length, copilot: copilot.length, dataNosnippet: ctx.indexable.filter((p) => p.facts.dataNosnippet).length },
    robots: robotsAiSignals(ctx.robots.body),
    docs: AI_DOC,
  };
}

export async function audit(input, options = {}, onProgress = () => {}) {
  const opts = { ...DEFAULTS, ...options };
  const start = normalizeUrl(input);
  const t0 = performance.now();
  const ua = UA[opts.ua] ?? opts.ua ?? UA.default;
  const client = createClient({ ua, concurrency: opts.concurrency });
  const raw = await crawl(client, start, { maxPages: opts.maxPages, sitemapSample: opts.sitemapSample, log: onProgress });
  onProgress({ phase: "rules", message: "Chấm luật" });
  const ctx = prepare(raw);
  if (opts.maxPages > 1) {
    onProgress({ phase: "ai", message: "Kiểm bot AI (Google, Bing, ChatGPT, Perplexity, Claude)" });
    ctx.aiBots = await probeBots(raw.start, raw.robots.parsed, raw.lookup(raw.start)?.status ?? null);
  }
  let results = runRules(ctx, { only: opts.only, skip: opts.skip });
  if (opts.keyword) results.push(...keywordCheck(ctx, opts.keyword));
  if (opts.psi) {
    onProgress({ phase: "psi", message: "PageSpeed Insights (mobile + desktop)" });
    results.push(...psiRules(raw.start, await runPsi(raw.start, { key: opts.psiKey })));
  }
  const ignore = opts.ignore.map((r) => (r instanceof RegExp ? r : new RegExp(r)));
  if (ignore.length) results = results.map((r) => ({ ...r, findings: r.findings.filter((f) => !ignore.some((re) => re.test(f.url))) }));

  const sc = score(results, ctx.htmlPages.length);
  const findingsByUrl = new Map();
  for (const r of results) for (const f of r.findings) {
    if (!f.url) continue;
    if (!findingsByUrl.has(f.url)) findingsByUrl.set(f.url, []);
    const list = findingsByUrl.get(f.url);
    if (!list.includes(r.id)) list.push(r.id);
  }
  const home = raw.lookup(raw.start);
  const ilr = ctx.pages.length > 1 ? linkRank(ctx) : new Map();
  const report = {
    version: 2,
    url: raw.start,
    host: raw.host,
    at: new Date().toISOString(),
    ua,
    options: { maxPages: opts.maxPages, sitemapSample: opts.sitemapSample, psi: !!opts.psi, keyword: opts.keyword || null },
    ms: Math.round(performance.now() - t0),
    pagesCrawled: ctx.pages.length,
    pagesIndexable: ctx.indexable.length,
    sitemapUrls: raw.sitemap.urls.size,
    score: sc.score,
    groups: GROUPS.map((g) => ({ ...g, score: sc.byGroup[g.id] ?? 100, issues: results.filter((r) => r.findings.length && groupOf(r) === g.id).length })),
    summary: { error: 0, warning: 0, info: 0 },
    ai: ctx.aiBots ? aiSummary(ctx, sc.ai) : null,
    rules: [],
    passed: [],
    site: {
      robots: { status: raw.robots.status, sitemaps: raw.robots.parsed?.sitemaps ?? [] },
      sitemaps: raw.sitemap.files.map((f) => ({ url: f.url, status: f.status, kind: f.kind, count: f.count })),
      httpsRedirect: raw.variants.res.http ? { status: raw.variants.res.http.status, chain: raw.variants.res.http.chain.map((h) => h.status), finalUrl: raw.variants.res.http.finalUrl } : null,
      soft404: raw.soft404.status,
      favicon: raw.favicon.icons.map((i) => ({ href: i.href, status: i.status, type: i.type, size: i.size })),
      canonical: home ? canonicalOf(home) : null,
    },
    stats: siteStats(ctx, results),
    pages: ctx.pages.map((p) => pageSummary(p, findingsByUrl, ctx, ilr)),
  };
  for (const r of results) {
    const { id, cat, sev, title, fix, doc, findings, heuristic } = r;
    if (!findings.length) {
      report.passed.push({ id, title, group: groupOf(r) });
      continue;
    }
    if (groupOf(r) !== "ai") report.summary[sev]++;
    else if (report.ai) report.ai.summary[sev]++;
    report.rules.push({ id, cat, group: groupOf(r), sev, title, fix, doc, heuristic: !!heuristic, impact: sc.impact[id] ?? 0, count: findings.length, findings });
  }
  report.rules.sort((a, b) => b.impact - a.impact || b.count - a.count);
  onProgress({ phase: "done", message: "Xong" });
  return report;
}
