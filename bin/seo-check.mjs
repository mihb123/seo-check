#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import pc from "picocolors";
import { audit, normalizeUrl } from "../src/core/audit.mjs";
import { createClient } from "../src/core/http.mjs";
import { compare, toMarkdown } from "../src/core/report.mjs";
import { RULES } from "../src/core/rules/index.mjs";
import { interactive } from "../src/cli/interactive.mjs";
import { fullText, pageBlock } from "../src/cli/text.mjs";
import { openWeb } from "../src/cli/web.mjs";
import * as history from "../src/node/history.mjs";

const HELP = `seo-check — soát SEO website theo tài liệu Google Search Central

  seo-check                        chế độ tương tác (hỏi URL, tuỳ chọn, rồi menu xem kết quả)
  seo-check <url> [tuỳ chọn]       kiểm cả site, in báo cáo
  seo-check page <url>             kiểm một trang: SERP preview, heading, vấn đề
  seo-check redirect <url>         xem chuỗi redirect
  seo-check web [--port=4321]      mở web UI (http://127.0.0.1:4321)
  seo-check history [host]         các lần kiểm đã lưu
  seo-check rules                  danh sách luật

Tuỳ chọn:
  --max-pages=60  --sitemap-sample=20  --psi  --keyword=<từ khoá>
  --ua=default|googlebot|<chuỗi>  --only=id,nhóm  --skip=id,nhóm  --ignore-url=<regex>
  --limit=5  --json  --out=<file.json>  --md=<file.md>  --baseline=<file.json>
  --no-save (không lưu lịch sử)  --fail-on=error|warning  --concurrency=4

Lịch sử lưu ở ~/.local/state/seo-check/<host>/ (đổi bằng SEO_CHECK_HOME); lần sau tự so với lần trước.
Cấu hình mặc định: .seo-check.json ở thư mục hiện tại { "url", "maxPages", "skip", "ignoreUrls", "psi", "keyword" }.`;

function parseArgs(argv) {
  const o = { _: [], ignoreUrl: [] };
  for (const a of argv) {
    const m = a.match(/^--([\w-]+)(?:=(.*))?$/);
    if (!m) o._.push(a);
    else if (m[1] === "ignore-url") o.ignoreUrl.push(m[2]);
    else if (m[1].startsWith("no-")) o[m[1].slice(3).replace(/-(\w)/g, (_, x) => x.toUpperCase())] = false;
    else o[m[1].replace(/-(\w)/g, (_, x) => x.toUpperCase())] = m[2] ?? true;
  }
  return o;
}

const a = parseArgs(process.argv.slice(2));
const cfg = existsSync(".seo-check.json") ? JSON.parse(readFileSync(".seo-check.json", "utf8")) : {};
const list = (v) => (v && v !== true ? String(v).split(",").map((s) => s.trim()).filter(Boolean) : []);
const cmd = a._[0];

if (a.help || a.h || cmd === "help") {
  console.log(HELP);
  process.exit(0);
}

if (cmd === "rules") {
  for (const r of RULES) console.log(`${r.sev.padEnd(7)} ${r.cat.padEnd(15)} ${r.id.padEnd(26)} ${r.title}${r.heuristic ? pc.dim(" · heuristic") : ""}`);
  process.exit(0);
}

if (cmd === "history") {
  const items = history.list(a._[1]);
  if (!items.length) console.log(pc.dim("Chưa có lần kiểm nào."));
  for (const x of items) console.log(`${x.at.slice(0, 16).replace("T", " ")}  ${String(x.score).padStart(3)}  ${pc.red(x.summary.error)}/${pc.yellow(x.summary.warning)}/${pc.cyan(x.summary.info)}  ${x.url}  ${pc.dim(x.id)}`);
  process.exit(0);
}

if (cmd === "web") {
  const url = await openWeb("/", { port: Number(a.port ?? process.env.SEO_CHECK_PORT ?? 4321), open: a.open !== false });
  console.log(`seo-check web: ${url}  ${pc.dim("(Ctrl+C để tắt)")}`);
} else if (cmd === "redirect") {
  const client = createClient();
  const u = new URL(normalizeUrl(a._[1] ?? ""));
  const bare = u.hostname.replace(/^www\./, "");
  const port = u.port ? `:${u.port}` : "";
  const variants = ["https://", "http://"].flatMap((s) => [`${s}${bare}${port}${u.pathname}${u.search}`, `${s}www.${bare}${port}${u.pathname}${u.search}`]);
  const results = await Promise.all(variants.map((v) => client.get(v)));
  const finals = new Set();
  for (const [i, r] of results.entries()) {
    const hops = r.chain.map((h) => pc.yellow(h.status)).join(" → ");
    const end = r.status >= 400 || r.status === 0 ? pc.red(r.status || r.error) : pc.green(r.status);
    console.log(`${variants[i].padEnd(48)} ${hops ? `${hops} → ` : ""}${end} ${pc.dim(r.finalUrl)}`);
    if (r.status === 200) finals.add(r.finalUrl);
    if (r.chain.some((h) => h.status === 302 || h.status === 307)) console.log(pc.dim("    redirect tạm thời (302/307): nên dùng 301/308"));
  }
  console.log(finals.size === 1 ? pc.green(`\n✓ Mọi biến thể về một URL: ${[...finals][0]}`) : pc.yellow(`\n! ${finals.size} URL khác nhau cùng trả 200 — chọn một bản chính và redirect 301 các bản còn lại`));
  process.exit(0);
} else if (!cmd && !cfg.url && process.stdin.isTTY && !a.json) {
  await interactive();
} else {
  const isPage = cmd === "page";
  const target = isPage ? a._[1] : (cmd ?? cfg.url);
  if (!target) {
    console.error(HELP);
    process.exit(2);
  }
  const opts = {
    maxPages: isPage ? 1 : Number(a.maxPages ?? cfg.maxPages ?? 60),
    sitemapSample: isPage ? 0 : Number(a.sitemapSample ?? cfg.sitemapSample ?? 20),
    psi: a.psi ?? cfg.psi ?? false,
    psiKey: process.env.PAGESPEED_API_KEY,
    keyword: a.keyword ?? cfg.keyword ?? "",
    ua: a.ua ?? "default",
    only: list(a.only),
    skip: [...list(a.skip), ...(cfg.skip ?? [])],
    ignore: [...a.ignoreUrl, ...(cfg.ignoreUrls ?? [])],
    concurrency: Number(a.concurrency ?? 4),
  };
  const tty = process.stderr.isTTY && !a.json;
  const report = await audit(target, opts, (e) => tty && process.stderr.write(`\r\x1b[2K${pc.dim(`… ${e.message}`)}`));
  if (tty) process.stderr.write("\r\x1b[2K");
  const baseline = a.baseline && existsSync(a.baseline) ? JSON.parse(readFileSync(a.baseline, "utf8")) : history.previous(report);
  const cmp = compare(report, baseline);
  if (a.save !== false) history.save(report);
  if (a.out) writeFileSync(a.out, JSON.stringify(report, null, 2));
  if (a.md) writeFileSync(a.md, toMarkdown(report));
  if (a.json) console.log(JSON.stringify(report, null, 2));
  else if (isPage) console.log(`${pageBlock(report.pages[0], new Map(report.rules.map((r) => [r.id, r])))}\n\n${fullText(report, { limit: Number(a.limit ?? 5), cmp })}`);
  else console.log(fullText(report, { limit: Number(a.limit ?? 5), cmp }));
  if (a.failOn) process.exit(report.rules.some((r) => r.sev === "error" || (a.failOn === "warning" && r.sev === "warning")) ? 1 : 0);
}
