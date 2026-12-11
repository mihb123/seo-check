import * as p from "@clack/prompts";
import pc from "picocolors";
import { writeFileSync } from "node:fs";
import { audit, normalizeUrl } from "../core/audit.mjs";
import { compare, GROUPS, SEV, toMarkdown } from "../core/report.mjs";
import * as history from "../node/history.mjs";
import { openWeb } from "./web.mjs";
import { aiBlock, fullText, header, pageBlock, ruleBlock } from "./text.mjs";

const cancelled = (v) => {
  if (p.isCancel(v)) {
    p.cancel("Đã thoát.");
    process.exit(0);
  }
  return v;
};

async function ask(initialUrl) {
  const url = cancelled(
    await p.text({
      message: "URL cần kiểm tra",
      placeholder: "https://example.com",
      initialValue: initialUrl ?? "",
      validate: (v) => {
        try {
          normalizeUrl(v);
        } catch (e) {
          return e.message;
        }
      },
    }),
  );
  const mode = cancelled(
    await p.select({
      message: "Phạm vi",
      options: [
        { value: "site", label: "Cả website", hint: "crawl link nội bộ + mẫu sitemap" },
        { value: "page", label: "Một trang", hint: "nhanh, chỉ URL này + kiểm site cơ bản" },
      ],
    }),
  );
  let maxPages = 1;
  if (mode === "site") {
    maxPages = cancelled(
      await p.select({
        message: "Số trang tối đa",
        initialValue: 60,
        options: [
          { value: 20, label: "20", hint: "nhanh" },
          { value: 60, label: "60" },
          { value: 150, label: "150" },
          { value: 300, label: "300", hint: "site lớn, vài phút" },
        ],
      }),
    );
  }
  const extras = cancelled(
    await p.multiselect({
      message: "Tuỳ chọn thêm (Space để chọn, Enter để tiếp)",
      required: false,
      options: [
        { value: "psi", label: "Core Web Vitals (PageSpeed Insights)", hint: process.env.PAGESPEED_API_KEY ? "có API key" : "không key: quota thấp" },
        { value: "keyword", label: "Kiểm tra từ khoá chính" },
        { value: "googlebot", label: "Giả UA Googlebot" },
      ],
    }),
  );
  let keyword = "";
  if (extras.includes("keyword")) keyword = cancelled(await p.text({ message: "Từ khoá chính", placeholder: "tra cứu số điện thoại lừa đảo" }));
  return { url, opts: { maxPages, sitemapSample: mode === "site" ? 20 : 0, psi: extras.includes("psi"), psiKey: process.env.PAGESPEED_API_KEY, keyword, ua: extras.includes("googlebot") ? "googlebot" : "default" } };
}

async function run(url, opts) {
  const s = p.spinner();
  s.start("Bắt đầu");
  try {
    const report = await audit(url, opts, (e) => s.message(e.message));
    s.stop(`Xong trong ${(report.ms / 1000).toFixed(1)}s`);
    const prev = history.previous(report);
    const id = history.save(report);
    return { report, id, cmp: compare(report, prev) };
  } catch (e) {
    s.stop(pc.red(`Lỗi: ${e.message}`), 1);
    return null;
  }
}

async function browseRules(rules) {
  while (true) {
    const id = cancelled(
      await p.select({
        message: "Chọn vấn đề để xem chi tiết",
        maxItems: 12,
        options: [...rules.map((r) => ({ value: r.id, label: `${SEV[r.sev].label.padEnd(8)} ${r.title}`, hint: `${r.count}` })), { value: "", label: "← Quay lại" }],
      }),
    );
    if (!id) return;
    console.log(`\n${ruleBlock(rules.find((r) => r.id === id), 30)}\n`);
  }
}

async function menu(state) {
  const { report, id, cmp } = state;
  const rulesById = new Map(report.rules.map((r) => [r.id, r]));
  const main = report.rules.filter((r) => r.group !== "ai");
  console.log(`\n${header(report, cmp)}\n`);
  while (true) {
    const action = cancelled(
      await p.select({
        message: "Làm gì tiếp?",
        options: [
          { value: "tasks", label: `Việc cần làm (${main.length})`, hint: "ưu tiên theo ảnh hưởng" },
          ...(report.ai ? [{ value: "ai", label: `Tìm kiếm AI — ${report.ai.score}`, hint: "AI Overviews, ChatGPT, Perplexity, Claude, Copilot" }] : []),
          { value: "groups", label: "Xem theo nhóm" },
          { value: "page", label: "Xem chi tiết một trang", hint: "SERP preview, heading, vấn đề" },
          ...(cmp ? [{ value: "compare", label: "So với lần trước", hint: `${cmp.delta >= 0 ? "+" : ""}${cmp.delta} điểm` }] : []),
          { value: "all", label: "In toàn bộ báo cáo" },
          { value: "export", label: "Xuất Markdown / JSON" },
          { value: "web", label: "Mở báo cáo trên web" },
          { value: "again", label: "Kiểm tra lại / URL khác" },
          { value: "exit", label: "Thoát" },
        ],
      }),
    );
    if (action === "exit") return "exit";
    if (action === "again") return "again";
    if (action === "tasks") await browseRules(main);
    if (action === "ai") console.log(`\n${aiBlock(report, 10)}\n`);
    if (action === "all") console.log(`\n${fullText(report, { cmp })}\n`);
    if (action === "groups") {
      const g = cancelled(
        await p.select({
          message: "Nhóm",
          options: report.groups.map((x) => ({ value: x.id, label: `${x.label} — ${x.score}`, hint: x.issues ? `${x.issues} vấn đề` : "ổn" })),
        }),
      );
      const rules = report.rules.filter((r) => r.group === g);
      if (!rules.length) p.log.success(`${GROUPS.find((x) => x.id === g).label}: không có vấn đề.`);
      else await browseRules(rules);
    }
    if (action === "page") {
      const url = cancelled(
        await p.select({
          message: "Trang",
          maxItems: 12,
          options: report.pages
            .slice()
            .sort((a, b) => b.issues.length - a.issues.length)
            .map((x) => ({ value: x.url, label: x.url.replace(/^https?:\/\//, ""), hint: `${x.status}${x.issues.length ? ` · ${x.issues.length} vấn đề` : ""}` })),
        }),
      );
      console.log(`\n${pageBlock(report.pages.find((x) => x.url === url), rulesById)}\n`);
    }
    if (action === "compare") {
      const lines = [`Điểm ${cmp.score} → ${report.score} (${cmp.delta >= 0 ? "+" : ""}${cmp.delta}) so với ${cmp.at.slice(0, 16).replace("T", " ")}`];
      for (const f of cmp.fixed) lines.push(pc.green(`  ✓ hết: ${f.title}`));
      for (const f of cmp.added) lines.push(pc.red(`  + mới: ${f.title}`));
      for (const f of cmp.changed) lines.push(pc.dim(`  ~ ${f.title}: ${f.from} → ${f.to}`));
      p.note(lines.join("\n"), "So sánh");
    }
    if (action === "export") {
      const fmt = cancelled(await p.select({ message: "Định dạng", options: [{ value: "md", label: "Markdown" }, { value: "json", label: "JSON" }] }));
      const file = cancelled(await p.text({ message: "Lưu vào", initialValue: `seo-check-${report.host}-${report.at.slice(0, 10)}.${fmt}` }));
      writeFileSync(file, fmt === "md" ? toMarkdown(report) : JSON.stringify(report, null, 2));
      p.log.success(`Đã lưu ${file}`);
    }
    if (action === "web") {
      const url = await openWeb(`/r/${encodeURIComponent(report.host)}/${id}`);
      p.log.info(`Web: ${url} (Ctrl+C để tắt khi xong)`);
    }
  }
}

export async function interactive(initialUrl) {
  p.intro(pc.bgCyan(pc.black(" seo-check ")) + pc.dim(" soát SEO theo tài liệu Google Search Central"));
  let last = initialUrl;
  while (true) {
    const { url, opts } = await ask(last);
    last = url;
    const state = await run(url, opts);
    if (!state) continue;
    const next = await menu(state);
    if (next === "exit") break;
  }
  p.outro("Hẹn gặp lại.");
  process.exit(0);
}
