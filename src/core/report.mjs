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

export function score(results, pageCount) {
  let total = 0;
  let ai = 0;
  const groups = {};
  const impact = {};
  for (const r of results) {
    if (!r.findings.length) continue;
    const urls = new Set(r.findings.map((f) => f.url)).size;
    const ratio = r.site || SITE_RULES.has(r.id) ? 1 : Math.min(1, urls / Math.max(1, pageCount));
    const pen = SEV[r.sev].weight * (0.4 + 0.6 * ratio);
    impact[r.id] = Math.round(pen * 10) / 10;
    if (groupOf(r) === "ai") {
      ai += pen;
      continue;
    }
    total += pen;
    const g = groupOf(r);
    groups[g] = (groups[g] ?? 0) + pen;
  }
  return {
    score: Math.max(0, Math.round(100 - total)),
    ai: Math.max(0, Math.round(100 - ai * 2)),
    byGroup: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, Math.max(0, Math.round(100 - v * 3))])),
    impact,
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
    `- Điểm: **${report.score}/100** — ${s.error} lỗi, ${s.warning} cảnh báo, ${s.info} gợi ý`,
    `- Đã crawl ${report.pagesCrawled} trang (${report.pagesIndexable} index được), sitemap ${report.sitemapUrls} URL`,
    "",
    "| Nhóm | Điểm | Vấn đề |",
    "|---|---|---|",
    ...report.groups.map((g) => `| ${g.label} | ${g.score} | ${g.issues} |`),
    "",
    ...statsMarkdown(report),
    "## Việc cần làm (ưu tiên theo ảnh hưởng)",
    "",
    "| Mức | Vấn đề | Số chỗ | Cách sửa |",
    "|---|---|---|---|",
  ];
  const rules = report.rules.filter((r) => r.group !== "ai").sort((a, b) => ORDER[a.sev] - ORDER[b.sev] || b.impact - a.impact);
  for (const r of rules) out.push(`| ${SEV[r.sev].label} | [${r.title}](${r.doc}) \`${r.id}\` | ${r.count} | ${r.fix.replace(/\|/g, "\\|")} |`);
  for (const r of rules) {
    out.push("", `### ${SEV[r.sev].label}: ${r.title} (\`${r.id}\`)`, "");
    for (const f of r.findings.slice(0, limit)) out.push(`- ${f.url}${f.detail ? ` — ${f.detail}` : ""}`);
    if (r.count > limit) out.push(`- … +${r.count - limit}`);
  }
  out.push(...aiMarkdown(report, limit));
  out.push("", "_Điểm là heuristic của seo-check, không phải số liệu của Google._");
  return `${out.join("\n")}\n`;
}
