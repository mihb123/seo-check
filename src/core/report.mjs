export const SEV = {
  error: { weight: 10, label: "Lỗi" },
  warning: { weight: 4, label: "Cảnh báo" },
  info: { weight: 1, label: "Gợi ý" },
};

export const GROUPS = [
  { id: "meta", label: "Thông tin meta", hint: "title, description, Open Graph, favicon, site name" },
  { id: "index", label: "Lập chỉ mục", hint: "canonical, noindex, trùng lặp, soft 404" },
  { id: "server", label: "Máy chủ & crawl", hint: "HTTP, redirect, HTTPS, robots.txt, sitemap, nén, thời gian phản hồi" },
  { id: "structure", label: "Cấu trúc trang & link", hint: "link nội bộ, anchor, độ sâu, URL" },
  { id: "quality", label: "Chất lượng trang", hint: "nội dung, heading, ảnh, mobile" },
  { id: "i18n", label: "Đa ngôn ngữ", hint: "hreflang, lang" },
  { id: "schema", label: "Dữ liệu có cấu trúc", hint: "JSON-LD, rich result" },
  { id: "performance", label: "Hiệu năng", hint: "Core Web Vitals, LCP, CLS" },
];

const CAT_GROUP = {
  appearance: "meta",
  index: "index",
  crawl: "server",
  security: "server",
  links: "structure",
  content: "quality",
  images: "quality",
  mobile: "quality",
  i18n: "i18n",
  "structured-data": "schema",
  performance: "performance",
  keyword: "meta",
  ai: "ai",
};

export const AI_GROUP = { id: "ai", label: "Tìm kiếm AI", hint: "AI Overviews, AI Mode, ChatGPT, Perplexity, Claude, Copilot" };

export const groupOf = (r) => r.group ?? CAT_GROUP[r.cat] ?? "quality";

const SITE_RULES = new Set(["http-https", "http-not-redirected", "host-duplicate", "soft-404", "robots-5xx", "robots-missing", "robots-no-sitemap", "robots-blocks-home", "robots-blocks-all", "robots-too-large", "robots-unsupported", "sitemap-missing", "canonical-variant", "url-case-duplicate", "site-name", "favicon", "hsts-missing", "cwv-field", "cwv-lab", "lighthouse-seo", "psi-error", "ai-google-blocked", "ai-chatgpt-blocked", "ai-perplexity-blocked", "ai-claude-blocked", "ai-copilot-blocked", "ai-bot-http-blocked", "ai-user-fetch-blocked", "org-missing"]);

const POINTS = { error: 3, warning: 2, info: 1 };

export function score(results, pageCount) {
  const acc = () => ({ max: 0, got: 0, total: 0, passed: 0 });
  const main = acc();
  const ai = acc();
  const groups = {};
  const lost = {};
  const na = [];
  for (const r of results) {
    const siteRule = r.site || SITE_RULES.has(r.id);
    if (!r.findings.length && !siteRule && !pageCount) {
      na.push({ id: r.id, ai: groupOf(r) === "ai" });
      continue;
    }
    const g = groupOf(r);
    const bucket = g === "ai" ? ai : main;
    const gb = g === "ai" ? null : (groups[g] ??= acc());
    const max = POINTS[r.sev] ?? 1;
    let got = max;
    if (r.findings.length) {
      const urls = new Set(r.findings.map((f) => f.url)).size;
      const ratio = siteRule ? 1 : Math.min(1, urls / Math.max(1, pageCount));
      got = max * 0.5 * (1 - ratio);
      lost[r.id] = { v: max - got, b: bucket };
    }
    for (const b of gb ? [bucket, gb] : [bucket]) {
      b.max += max;
      b.got += got;
      b.total++;
      if (!r.findings.length) b.passed++;
    }
  }
  const pct = (b) => (b.max ? Math.round((b.got / b.max) * 100) : 100);
  const counts = (b) => ({ total: b.total, passed: b.passed, failed: b.total - b.passed });
  return {
    score: pct(main),
    ai: pct(ai),
    rules: { ...counts(main), na: na.filter((x) => !x.ai).length },
    aiRules: { ...counts(ai), na: na.filter((x) => x.ai).length },
    na: na.map((x) => x.id),
    byGroup: Object.fromEntries(Object.entries(groups).map(([k, b]) => [k, { score: pct(b), ...counts(b) }])),
    impact: Object.fromEntries(Object.entries(lost).map(([id, { v, b }]) => [id, Math.round((v / Math.max(1, b.max)) * 1000) / 10])),
  };
}

export function band(n) {
  return n >= 80 ? "good" : n >= 40 ? "fair" : "poor";
}

export function compare(report, baseline) {
  if (!baseline) return null;
  const prev = new Map(baseline.rules.map((r) => [r.id, r]));
  const now = new Map(report.rules.map((r) => [r.id, r]));
  return {
    at: baseline.at,
    score: baseline.score,
    rescored: (baseline.version ?? 1) < 3,
    delta: report.score - baseline.score,
    fixed: baseline.rules.filter((r) => !now.has(r.id)).map((r) => ({ id: r.id, title: r.title, sev: r.sev })),
    added: report.rules.filter((r) => !prev.has(r.id)).map((r) => ({ id: r.id, title: r.title, sev: r.sev })),
    changed: report.rules.filter((r) => prev.has(r.id) && prev.get(r.id).count !== r.count).map((r) => ({ id: r.id, title: r.title, from: prev.get(r.id).count, to: r.count })),
  };
}

const ORDER = { error: 0, warning: 1, info: 2 };

const PURPOSE = { search: "tìm kiếm", user: "người dùng hỏi", training: "huấn luyện" };

function aiMarkdown(report, limit) {
  const ai = report.ai;
  if (!ai) return [];
  const e = ai.eligible;
  const out = [
    "",
    `## Tìm kiếm AI — ${ai.score}/100 (điểm riêng)`,
    "",
    `- Đủ điều kiện làm nguồn: AI Overviews/AI Mode ${e.google}/${e.indexable} trang, Copilot ${e.copilot}/${e.indexable} trang`,
    ...(ai.robots.contentSignal.length ? [`- Content-Signal trong robots.txt: ${ai.robots.contentSignal.join(" | ")}`] : []),
    "",
    "| Bot | Dùng cho | robots.txt | HTTP |",
    "|---|---|---|---|",
    ...ai.bots.map((b) => `| [${b.token}](${b.doc}) | ${b.product} (${PURPOSE[b.purpose]}) | ${!b.robots ? "không áp dụng" : b.allowed ? "cho phép" : "chặn"} | ${b.status ?? "—"} |`),
  ];
  for (const r of report.rules.filter((x) => x.group === "ai")) {
    out.push("", `### ${SEV[r.sev].label}: ${r.title} (\`${r.id}\`)`, "", r.fix, "", `Tài liệu: ${r.doc}`, "");
    for (const f of r.findings.slice(0, limit)) out.push(`- ${f.url}${f.detail ? ` — ${f.detail}` : ""}`);
  }
  out.push("", "_Chặn bot huấn luyện (GPTBot, ClaudeBot, Google-Extended) không ảnh hưởng việc xuất hiện trong câu trả lời AI. Không chấm llms.txt: Google nói Search không dùng._");
  return out;
}

const fmtMs = (n) => (n >= 1000 ? `${(n / 1000).toFixed(2)} s` : `${n} ms`);
const fmtKb = (n) => `${Math.round(n / 1024)} KB`;

export function perfLines(report) {
  const pf = report.stats?.perf;
  if (!pf?.load) return [];
  const row = (label, d, f) => `${label}: TB ${f(d.avg)} · trung vị ${f(d.median)} · p90 ${f(d.p90)} · nhỏ nhất ${f(d.min.v)} · lớn nhất ${f(d.max.v)} (${d.max.url})`;
  const out = [
    `${pf.pages} trang HTML 200`,
    row("Tải HTML", pf.load, fmtMs),
    row("Phản hồi (TTFB)", pf.ttfb, fmtMs),
    row("Dung lượng HTML", pf.bytes, fmtKb),
    `Nén gzip/br: ${pf.compressed}/${pf.pages} trang · tải > 1 s: ${pf.slow.over1s} trang · > 3 s: ${pf.slow.over3s} trang`,
  ];
  for (const r of report.psi ?? []) {
    if (r.error) out.push(`PageSpeed ${r.strategy}: lỗi — ${r.error}`);
    else out.push(`PageSpeed ${r.strategy}: performance ${r.scores.performance} · LCP ${fmtMs(Math.round(r.lab.lcp ?? 0))} · CLS ${(r.lab.cls ?? 0).toFixed(2)} · TBT ${fmtMs(Math.round(r.lab.tbt ?? 0))}${r.field ? ` · CrUX ${Object.entries(r.field).map(([k, m]) => `${k} ${m.text}`).join(", ")}` : ""}`);
  }
  return out;
}

function perfMarkdown(report) {
  const lines = perfLines(report);
  return lines.length ? ["## Hiệu năng", "", ...lines.map((l) => `- ${l}`), ""] : [];
}

function statsMarkdown(report) {
  const st = report.stats;
  if (!st || report.pagesCrawled <= 1) return [];
  const kv = (o) => Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(" · ");
  const pg = st.pages;
  const top = report.pages.filter((p) => p.indexable && p.ilr != null).sort((a, b) => b.ilr - a.ilr).slice(0, 5);
  return [
    "## Chỉ số",
    "",
    `- Trang crawl: ${pg.healthy} ổn · ${pg.issues} có lỗi/cảnh báo · ${pg.broken} hỏng · ${pg.redirect} redirect · ${pg.blocked} không index${pg.robotsBlocked ? ` · ${pg.robotsBlocked} URL bị robots.txt chặn` : ""}`,
    `- Mã HTTP: ${kv(st.status)}`,
    `- Độ sâu (số click từ trang bắt đầu): ${kv(st.depth)}`,
    `- Số trang trỏ link vào (trang index được): ${st.inlinks.map((b) => `${b.label}: ${b.count}`).join(" · ")}`,
    `- Structured data: ${st.schema.withSchema}/${st.schema.indexable} trang index được${st.schema.types.length ? ` (${st.schema.types.map((t) => `${t.type} ${t.count}`).join(", ")})` : ""}`,
    `- Ảnh/CSS/JS nội bộ: ${st.assets.checked} đã kiểm, ${st.assets.broken} lỗi`,
    ...(top.length ? [`- Internal Link Rank cao nhất: ${top.map((p) => `${p.url} (${p.ilr})`).join(", ")}`] : []),
    "",
  ];
}

export function toMarkdown(report, { limit = 20 } = {}) {
  const s = report.summary;
  const out = [
    `# seo-check — ${report.url}`,
    "",
    `- Thời điểm: ${report.at}`,
    `- Điểm: **${report.score}/100** — đạt ${report.checks?.passed ?? report.passed.length}/${report.checks?.total ?? "?"} luật; chưa đạt: ${s.error} lỗi, ${s.warning} cảnh báo, ${s.info} gợi ý`,
    `- Đã crawl ${report.pagesCrawled} trang (${report.pagesIndexable} index được), sitemap ${report.sitemapUrls} URL`,
    "",
    "| Nhóm | Điểm | Luật đạt | Vấn đề |",
    "|---|---|---|---|",
    ...report.groups.map((g) => (g.total === 0 ? `| ${g.label} | — | không áp dụng | 0 |` : `| ${g.label} | ${g.score} | ${g.passed ?? "?"}/${g.total ?? "?"} | ${g.issues} |`)),
    "",
    ...perfMarkdown(report),
    ...statsMarkdown(report),
    "## Việc cần làm (ưu tiên theo ảnh hưởng)",
    "",
    "| Mức | Vấn đề | Số chỗ | Cách sửa |",
    "|---|---|---|---|",
  ];
  const rules = report.rules.filter((r) => r.group !== "ai").sort((a, b) => ORDER[a.sev] - ORDER[b.sev] || b.impact - a.impact);
  for (const r of rules) out.push(`| ${SEV[r.sev].label} | [${r.title}](${r.doc}) \`${r.id}\`${r.heuristic ? " · heuristic" : ""} | ${r.count} | ${r.fix.replace(/\|/g, "\\|")} |`);
  for (const r of rules) {
    out.push("", `### ${SEV[r.sev].label}: ${r.title} (\`${r.id}\`)`, "");
    for (const f of r.findings.slice(0, limit)) out.push(`- ${f.url}${f.detail ? ` — ${f.detail}` : ""}`);
    if (r.count > limit) out.push(`- … +${r.count - limit}`);
  }
  out.push(...aiMarkdown(report, limit));
  out.push("", "_Điểm là heuristic của seo-check, không phải số liệu của Google._");
  return `${out.join("\n")}\n`;
}
