import pc from "picocolors";
import { band, SEV } from "../core/report.mjs";

const SEV_COLOR = { error: pc.red, warning: pc.yellow, info: pc.cyan };
const ICON = { error: "✗", warning: "!", info: "·" };
const BAND_COLOR = { good: pc.green, fair: pc.yellow, poor: pc.red };

export const sevTag = (sev) => SEV_COLOR[sev](`${ICON[sev]} ${SEV[sev].label}`);
export const scoreText = (n) => BAND_COLOR[band(n)](pc.bold(String(n)));

export function bar(n, width = 20) {
  const fill = Math.round((n / 100) * width);
  return BAND_COLOR[band(n)]("█".repeat(fill)) + pc.dim("░".repeat(width - fill));
}

export function header(report, cmp) {
  const s = report.summary;
  const lines = [
    `${pc.bold("seo-check")} ${report.url} ${pc.dim(`— ${report.pagesCrawled} trang crawl, ${report.pagesIndexable} index được, sitemap ${report.sitemapUrls} URL, ${(report.ms / 1000).toFixed(1)}s`)}`,
    `${pc.bold("Điểm")} ${scoreText(report.score)}/100 ${bar(report.score)}${cmp ? pc.dim(` ${cmp.delta >= 0 ? "+" : ""}${cmp.delta} so với ${cmp.at.slice(0, 10)}`) : ""}  ${pc.red(`${s.error} lỗi`)} · ${pc.yellow(`${s.warning} cảnh báo`)} · ${pc.cyan(`${s.info} gợi ý`)}`,
    "",
  ];
  for (const g of report.groups) lines.push(`  ${g.label.padEnd(24)} ${bar(g.score, 12)} ${scoreText(g.score).padStart(3)} ${g.issues ? pc.dim(`${g.issues} vấn đề`) : pc.dim("ổn")}`);
  return lines.join("\n");
}

export function ruleBlock(r, limit = 5) {
  const lines = [`${sevTag(r.sev)} ${pc.bold(r.title)} ${pc.dim(`[${r.id}] — ${r.count}${r.heuristic ? " · heuristic" : ""}`)}`];
  for (const f of r.findings.slice(0, limit)) lines.push(`    ${f.url}${f.detail ? pc.dim(` — ${f.detail}`) : ""}`);
  if (r.count > limit) lines.push(pc.dim(`    … +${r.count - limit}`));
  lines.push(`    ${pc.green("Sửa:")} ${r.fix}`, `    ${pc.dim(r.doc)}`);
  return lines.join("\n");
}

export function statsBlock(report) {
  const st = report.stats;
  if (!st || report.pagesCrawled <= 1) return "";
  const kv = (o) => Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(" · ");
  const pg = st.pages;
  const top = report.pages.filter((p) => p.indexable && p.ilr != null).sort((a, b) => b.ilr - a.ilr).slice(0, 3);
  const lines = [
    pc.bold("Chỉ số"),
    `  Trang crawl     ${pc.green(`${pg.healthy} ổn`)} · ${pc.yellow(`${pg.issues} có lỗi/cảnh báo`)} · ${pc.red(`${pg.broken} hỏng`)} · ${pg.redirect} redirect · ${pg.blocked} không index${pg.robotsBlocked ? ` · ${pg.robotsBlocked} URL bị robots.txt chặn` : ""}`,
    `  Mã HTTP         ${kv(st.status)}`,
    `  Độ sâu (click)  ${kv(st.depth)}`,
    `  Link vào/trang  ${st.inlinks.map((b) => `${b.label}: ${b.count}`).join(" · ")} ${pc.dim("(trang index được)")}`,
    `  Structured data ${st.schema.withSchema}/${st.schema.indexable} trang index được${st.schema.types.length ? pc.dim(` — ${st.schema.types.slice(0, 6).map((t) => `${t.type} ${t.count}`).join(", ")}`) : ""}`,
    `  Ảnh/CSS/JS      ${st.assets.checked} đã kiểm, ${st.assets.broken ? pc.red(`${st.assets.broken} lỗi`) : "0 lỗi"}`,
  ];
  if (top.length) lines.push(`  Link Rank cao   ${top.map((p) => `${new URL(p.url).pathname} ${p.ilr}`).join(" · ")}`);
  return lines.join("\n");
}

const PURPOSE = { search: "tìm kiếm", user: "người dùng hỏi", training: "huấn luyện" };

export function aiBlock(report, limit = 5) {
  const ai = report.ai;
  if (!ai) return "";
  const s = ai.summary;
  const e = ai.eligible;
  const lines = [
    `${pc.bold("Tìm kiếm AI")} ${pc.dim("(điểm riêng, không tính vào điểm Google)")} ${scoreText(ai.score)}/100 ${bar(ai.score)}  ${pc.red(`${s.error} lỗi`)} · ${pc.yellow(`${s.warning} cảnh báo`)} · ${pc.cyan(`${s.info} gợi ý`)}`,
    `  Đủ điều kiện làm nguồn: AI Overviews/AI Mode ${e.google}/${e.indexable} trang · Copilot ${e.copilot}/${e.indexable} trang${e.dataNosnippet ? pc.dim(` · ${e.dataNosnippet} trang có data-nosnippet`) : ""}`,
  ];
  for (const b of ai.bots) {
    const robots = !b.robots ? pc.dim("robots: không áp dụng") : b.allowed ? pc.green("robots: cho phép") : (b.purpose === "training" ? pc.dim : pc.red)("robots: chặn");
    const http = b.status == null ? "" : b.status === 200 ? pc.green(` · HTTP ${b.status}`) : pc.yellow(` · HTTP ${b.status || "lỗi"}`);
    lines.push(`  ${b.token.padEnd(17)} ${pc.dim(`${b.product} (${PURPOSE[b.purpose]})`.padEnd(52))} ${robots}${http}`);
  }
  if (ai.robots.contentSignal.length) lines.push(`  Content-Signal: ${ai.robots.contentSignal.join(" | ")}`);
  if (ai.robots.aiTraining) lines.push(`  robots.txt __usage_ai-training: ${ai.robots.aiTraining}`);
  const rules = report.rules.filter((r) => r.group === "ai");
  for (const r of rules) lines.push("", ruleBlock(r, limit));
  lines.push("", pc.dim("  Chặn bot huấn luyện (GPTBot, ClaudeBot, Google-Extended) không ảnh hưởng việc xuất hiện trong câu trả lời AI. Không chấm llms.txt: Google nói Search không dùng."));
  return lines.join("\n");
}

export function fullText(report, { limit = 5, cmp } = {}) {
  const stats = statsBlock(report);
  const main = report.rules.filter((r) => r.group !== "ai");
  const out = [header(report, cmp), ...(stats ? ["", stats] : []), "", pc.bold("Việc cần làm (ưu tiên theo ảnh hưởng)")];
  if (!main.length) out.push(pc.green("  Không có vấn đề nào."));
  for (const r of main) out.push("", ruleBlock(r, limit));
  const ai = aiBlock(report, limit);
  if (ai) out.push("", ai);
  if (cmp) {
    if (cmp.fixed.length) out.push("", pc.green(pc.bold("Đã hết so với lần trước")), ...cmp.fixed.map((f) => `  ✓ ${f.title} ${pc.dim(`[${f.id}]`)}`));
    if (cmp.added.length) out.push("", pc.red(pc.bold("Mới xuất hiện")), ...cmp.added.map((f) => `  + ${f.title} ${pc.dim(`[${f.id}]`)}`));
  }
  out.push("", pc.dim(`${report.passed.length} luật đạt. Điểm là heuristic của seo-check, không phải số liệu Google; thứ hạng thật xem Search Console.`));
  return out.join("\n");
}

const RATE = { ok: pc.green, edge: pc.yellow, short: pc.yellow, long: pc.yellow, missing: pc.red };

export function serpBlock(s) {
  if (!s) return pc.dim("(không có dữ liệu)");
  const d = s.desktop;
  const m = s.mobile;
  return [
    pc.dim(s.crumbs),
    pc.blue(pc.bold(d.titleShown || "(không có title)")),
    d.descShown || pc.dim("(không có meta description — Google tự trích đoạn)"),
    pc.dim(`title ${RATE[d.titleRate](`${s.titlePx}px`)} (desktop ≤${s.limits.desktop.title.max}, mobile ≤${s.limits.mobile.title.max}) · description ${RATE[d.descRate](`${s.descPx}px`)} (desktop ≤${s.limits.desktop.description.max}, mobile ≤${s.limits.mobile.description.max})`),
    m.titleShown !== d.titleShown ? pc.dim(`mobile: ${m.titleShown}`) : "",
    pc.dim("Ước lượng theo Arial; Google không giới hạn độ dài, chỉ cắt khi hiển thị."),
  ].filter(Boolean).join("\n");
}

export function pageBlock(p, rulesById) {
  const lines = [
    `${pc.bold(p.url)} ${pc.dim(`HTTP ${p.status}${p.redirect.length ? ` (redirect ${p.redirect.join("→")} → ${p.finalUrl})` : ""} · ${p.ttfb}ms · ${(p.bytes / 1024).toFixed(0)} KB${p.encoding ? ` ${p.encoding}` : ""}`)}`,
    `${p.indexable ? pc.green("index được") : pc.yellow(p.noindex ? "noindex" : p.canonical ? `canonical → ${p.canonical}` : "không index được")}${p.lang ? pc.dim(` · lang=${p.lang}`) : ""}${p.depth != null ? pc.dim(` · độ sâu ${p.depth}`) : ""}`,
    "",
    serpBlock(p.serp),
    "",
  ];
  if (p.headings?.length) {
    lines.push(pc.bold("Heading"));
    for (const h of p.headings.slice(0, 20)) lines.push(`${"  ".repeat(h.level - 1)}${pc.dim(`H${h.level}`)} ${h.text || pc.red("(rỗng)")}`);
    lines.push("");
  }
  if (p.ilr != null) lines.push(`Link nội bộ trỏ vào: ${p.inlinks} trang · Internal Link Rank ${p.ilr}/100`);
  if (p.images) lines.push(`Ảnh: ${p.images.total} (${p.images.noAlt ? pc.yellow(`${p.images.noAlt} thiếu alt`) : "đủ alt"}) · Link: ${p.links.internal} nội bộ, ${p.links.external} ngoài · ${p.words} từ · CSS ${p.resources.css}, JS ${p.resources.js}`);
  if (p.schema?.length) lines.push(`Structured data: ${p.schema.join(", ")}`);
  if (p.hreflang?.length) lines.push(`hreflang: ${p.hreflang.map((h) => h.lang).join(", ")}`);
  if (p.issues?.length) {
    lines.push("", pc.bold("Vấn đề trên trang này"));
    for (const id of p.issues) {
      const r = rulesById.get(id);
      if (r) lines.push(`  ${sevTag(r.sev)} ${r.title} ${pc.dim(`[${id}]`)}`);
    }
  }
  return lines.join("\n");
}
