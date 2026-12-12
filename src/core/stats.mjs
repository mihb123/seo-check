import { stripHash } from "./crawl.mjs";

const BUCKETS = [
  { label: "0", min: 0, max: 0 },
  { label: "1", min: 1, max: 1 },
  { label: "2–5", min: 2, max: 5 },
  { label: "6–15", min: 6, max: 15 },
  { label: "16+", min: 16, max: Infinity },
];

const topNodes = (d) => [].concat(d ?? []).flatMap((x) => (x && typeof x === "object" ? (Array.isArray(x["@graph"]) ? x["@graph"] : [x]) : []));

export function linkRank(ctx, { damping = 0.85, rounds = 40 } = {}) {
  const nodes = ctx.pages.filter((p) => p.status > 0);
  const id = new Map(nodes.map((p, i) => [p.url, i]));
  const byUrl = new Map(ctx.pages.map((p) => [p.url, p]));
  const resolve = (u) => {
    const p = byUrl.get(u);
    if (p?.chain?.length && id.has(p.finalUrl)) return id.get(p.finalUrl);
    if (p?.canonical && p.canonical !== p.finalUrl && id.has(p.canonical)) return id.get(p.canonical);
    return id.get(u);
  };
  const out = nodes.map((p) => {
    const set = new Set();
    for (const a of p.facts?.anchors ?? []) {
      if (!a.internal || !a.abs || a.rel.includes("nofollow")) continue;
      const j = resolve(stripHash(a.abs));
      if (j != null && j !== id.get(p.url)) set.add(j);
    }
    if (p.chain?.length && id.has(p.finalUrl)) set.add(id.get(p.finalUrl));
    return [...set];
  });
  const n = nodes.length;
  if (!n) return new Map();
  let pr = Array.from({ length: n }, () => 1 / n);
  for (let r = 0; r < rounds; r++) {
    const next = Array.from({ length: n }, () => (1 - damping) / n);
    let sink = 0;
    for (let i = 0; i < n; i++) {
      if (!out[i].length) sink += pr[i];
      else for (const j of out[i]) next[j] += (damping * pr[i]) / out[i].length;
    }
    for (let i = 0; i < n; i++) next[i] += (damping * sink) / n;
    pr = next;
  }
  const max = Math.max(...pr);
  return new Map(nodes.map((p, i) => [p.url, Math.max(1, Math.round((pr[i] / max) * 100))]));
}

function dist(rows) {
  const xs = rows.filter((r) => Number.isFinite(r.v)).sort((a, b) => a.v - b.v);
  if (!xs.length) return null;
  const at = (q) => xs[Math.min(xs.length - 1, Math.floor(q * xs.length))].v;
  const sum = xs.reduce((n, r) => n + r.v, 0);
  return { n: xs.length, avg: Math.round(sum / xs.length), median: at(0.5), p90: at(0.9), min: xs[0], max: xs[xs.length - 1], top: xs.slice(-5).reverse() };
}

export function perfStats(ctx) {
  const ok = ctx.pages.filter((p) => p.status === 200 && !p.chain?.length && p.html);
  const row = (key) => ok.map((p) => ({ url: p.url, v: p[key] }));
  const enc = ok.filter((p) => p.headers?.["content-encoding"]).length;
  return {
    pages: ok.length,
    ttfb: dist(row("ttfb")),
    load: dist(row("ms")),
    bytes: dist(row("bytes")),
    compressed: enc,
    slow: { over1s: ok.filter((p) => p.ms > 1000).length, over3s: ok.filter((p) => p.ms > 3000).length },
  };
}

export function siteStats(ctx, results) {
  const sevByUrl = new Map();
  for (const r of results) for (const f of r.findings) {
    if (!f.url || r.sev === "info") continue;
    const cur = sevByUrl.get(f.url);
    if (cur !== "error") sevByUrl.set(f.url, r.sev);
  }
  const pages = { healthy: 0, issues: 0, broken: 0, redirect: 0, blocked: 0 };
  const status = {};
  const depth = Object.fromEntries(["0", "1", "2", "3", "4+", "không có link tới"].map((k) => [k, 0]));
  for (const p of ctx.pages) {
    const cls = p.status >= 400 || p.status === 0 ? "broken" : p.chain?.length ? "redirect" : !p.indexable ? "blocked" : sevByUrl.has(p.url) ? "issues" : "healthy";
    pages[cls]++;
    const first = p.chain?.[0]?.status ?? p.status;
    const sk = first ? `${String(first)[0]}xx` : "lỗi kết nối";
    status[sk] = (status[sk] ?? 0) + 1;
    if (p.status === 200 && !p.chain?.length) {
      depth[p.depth == null ? "không có link tới" : p.depth >= 4 ? "4+" : String(p.depth)]++;
    }
  }
  pages.robotsBlocked = ctx.blocked.size;

  const inlinks = BUCKETS.map((b) => ({ label: b.label, count: 0 }));
  for (const p of ctx.indexable) {
    const n = ctx.inlinks.get(p.url)?.size ?? 0;
    inlinks[BUCKETS.findIndex((b) => n >= b.min && n <= b.max)].count++;
  }

  const types = new Map();
  let withSchema = 0;
  for (const p of ctx.indexable) {
    const t = new Set();
    for (const j of p.facts.jsonld) if (j.ok) for (const n of topNodes(j.data)) for (const x of [].concat(n["@type"] ?? [])) t.add(String(x));
    if (t.size) withSchema++;
    for (const x of t) types.set(x, (types.get(x) ?? 0) + 1);
  }

  const assets = { checked: 0, broken: 0 };
  for (const s of ctx.assetStatus?.values() ?? []) {
    assets.checked++;
    if (s.status >= 400 || s.status === 0) assets.broken++;
  }

  for (const k of Object.keys(depth)) if (!depth[k]) delete depth[k];
  return {
    pages,
    status,
    depth,
    inlinks,
    schema: { indexable: ctx.indexable.length, withSchema, types: [...types].sort((a, b) => b[1] - a[1]).map(([type, count]) => ({ type, count })) },
    assets,
    perf: perfStats(ctx),
  };
}
