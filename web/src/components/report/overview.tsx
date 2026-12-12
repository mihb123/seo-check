import { memo } from "react";
import { ArrowRightIcon, CheckCircle2Icon, ZapIcon } from "@/components/icons";
import { ScoreBar } from "@/components/score-ring";
import { SeverityBadge } from "@/components/severity";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBytes, formatNumber, shortUrl } from "@/lib/format";
import type { CwvMetric, Dist, Group, PageSummary, Report, Rule } from "@/lib/types";
import { cn } from "@/lib/utils";

type Metric = { label: string; value: string; tone?: "bad" | "warn" | "good" };

const ms = (n: number) => `${formatNumber(Math.round(n))} ms`;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const ratio = (a: number, b: number) => `${formatNumber(a)}/${formatNumber(b)} (${pct(a, b)})`;
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((n, x) => n + x, 0) / xs.length) : 0);
const TONE = { bad: "text-danger", warn: "text-warning", good: "text-success" } as const;

function groupMetrics(id: string, r: Report, html: PageSummary[]): Metric[] {
  const n = html.length;
  const pf = r.stats?.perf;
  const st = r.stats;
  const count = (f: (p: PageSummary) => boolean) => html.filter(f).length;
  const missTone = (miss: number): Metric["tone"] => (miss ? "warn" : "good");
  switch (id) {
    case "meta": {
      const t = count((p) => !!p.title?.trim());
      const d = count((p) => !!p.description);
      const og = count((p) => !!p.og?.image);
      return [
        { label: "Có title", value: ratio(t, n), tone: missTone(n - t) },
        { label: "Có meta description", value: ratio(d, n), tone: missTone(n - d) },
        { label: "Có og:image", value: ratio(og, n) },
      ];
    }
    case "index": {
      const noindex = r.pages.filter((p) => p.noindex).length;
      const canon = count((p) => !!p.canonical && p.canonical !== p.finalUrl);
      return [
        { label: "Index được", value: ratio(r.pagesIndexable, r.pagesCrawled) },
        { label: "noindex", value: `${noindex} trang`, tone: noindex ? "warn" : undefined },
        { label: "Canonical trỏ URL khác", value: `${canon} trang` },
      ];
    }
    case "server": {
      const broken = st?.pages.broken ?? 0;
      return [
        { label: "robots.txt", value: `HTTP ${r.site.robots.status}`, tone: [200, 404].includes(r.site.robots.status) ? "good" : "bad" },
        { label: "Sitemap", value: `${formatNumber(r.sitemapUrls)} URL`, tone: r.sitemapUrls ? undefined : "warn" },
        { label: "Nén gzip/br", value: pf ? ratio(pf.compressed, pf.pages) : "—" },
        { label: "Trang lỗi 4xx/5xx", value: `${broken}`, tone: broken ? "bad" : "good" },
      ];
    }
    case "structure": {
      const depths = html.map((p) => p.depth).filter((d): d is number => d != null);
      const weak = (st?.inlinks ?? []).filter((b) => b.label === "0" || b.label === "1").reduce((s, b) => s + b.count, 0);
      return [
        { label: "Link nội bộ TB/trang", value: formatNumber(avg(html.map((p) => p.links?.internal ?? 0))) },
        { label: "Độ sâu click lớn nhất", value: depths.length ? `${Math.max(...depths)}` : "—" },
        { label: "Trang ≤ 1 link trỏ vào", value: `${weak}`, tone: weak ? "warn" : undefined },
      ];
    }
    case "quality": {
      const noH1 = count((p) => !p.h1.length);
      const imgs = html.reduce((s, p) => s + (p.images?.total ?? 0), 0);
      const noAlt = html.reduce((s, p) => s + (p.images?.noAlt ?? 0), 0);
      return [
        { label: "Trang thiếu H1", value: `${noH1}/${n}`, tone: missTone(noH1) },
        { label: "Ảnh thiếu alt", value: `${formatNumber(noAlt)}/${formatNumber(imgs)}`, tone: missTone(noAlt) },
        { label: "Số từ TB/trang", value: formatNumber(avg(html.map((p) => p.words))) },
      ];
    }
    case "i18n": {
      const lang = count((p) => !!p.lang);
      return [
        { label: "Khai báo lang", value: ratio(lang, n), tone: missTone(n - lang) },
        { label: "Có hreflang", value: `${count((p) => p.hreflang.length > 0)} trang` },
      ];
    }
    case "schema": {
      const s = st?.schema;
      return [
        { label: "Trang có structured data", value: s ? ratio(s.withSchema, s.indexable) : "—" },
        { label: "Loại", value: s?.types.slice(0, 3).map((t) => t.type).join(", ") || "—" },
      ];
    }
    case "performance": {
      if (!pf?.load) return [];
      return [
        { label: "Tải HTML TB", value: ms(pf.load.avg), tone: pf.load.avg > 1000 ? "warn" : "good" },
        { label: "Nhanh nhất / chậm nhất", value: `${ms(pf.load.min.v)} / ${ms(pf.load.max.v)}`, tone: pf.load.max.v > 3000 ? "bad" : undefined },
        { label: "HTML TB", value: pf.bytes ? formatBytes(pf.bytes.avg) : "—" },
      ];
    }
  }
  return [];
}

function ChecksCard({ report, onPassed }: { report: Report; onPassed: () => void }) {
  const c = report.checks;
  const s = report.summary;
  const total = c?.total ?? report.passed.length + report.rules.filter((r) => r.group !== "ai").length;
  const passed = c?.passed ?? report.passed.length;
  const seg = [
    { n: passed, cls: "bg-success", label: "đạt" },
    { n: s.error, cls: "bg-danger", label: "lỗi" },
    { n: s.warning, cls: "bg-warning", label: "cảnh báo" },
    { n: s.info, cls: "bg-info", label: "gợi ý" },
  ];
  return (
    <section className="flex flex-col gap-4 rounded-xl border p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-medium">Luật đã đạt</h2>
        <span className="text-xs text-muted-foreground">{pct(passed, total)}</span>
      </div>
      <p className="text-4xl font-semibold tabular-nums">
        {passed}
        <span className="text-xl text-muted-foreground">/{total} luật</span>
      </p>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`Đạt ${passed}/${total} luật`}>
        {seg.map((x) => x.n > 0 && <span key={x.label} className={x.cls} style={{ width: `${(x.n / Math.max(1, total)) * 100}%` }} />)}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        {seg.map((x) => (
          <li key={x.label} className="flex items-center gap-2">
            <span className={cn("size-2.5 shrink-0 rounded-full", x.cls)} aria-hidden />
            <span className="text-muted-foreground">{x.label === "đạt" ? "Đạt" : `Chưa đạt — ${x.label}`}</span>
            <span className="ml-auto font-medium tabular-nums">{x.n}</span>
          </li>
        ))}
      </ul>
      {!!c?.na && <p className="text-xs text-muted-foreground">{c.na} luật theo trang không áp dụng vì không có trang HTML 200 nào để kiểm (trang bắt đầu redirect ra ngoài?).</p>}
      <p className="text-xs text-muted-foreground">Mỗi luật có phần điểm cố định (lỗi 3, cảnh báo 2, gợi ý 1). Đạt được trọn phần; chưa đạt mất ít nhất một nửa, dính càng nhiều trang càng mất nhiều.</p>
      <Button type="button" variant="outline" size="sm" className="mt-auto w-fit" onClick={onPassed}>
        <CheckCircle2Icon data-icon="inline-start" />
        Xem luật đã đạt
      </Button>
    </section>
  );
}

function ActionCard({ rules, onRule, onAll }: { rules: Rule[]; onRule: (r: Rule) => void; onAll: () => void }) {
  const urgent = rules.filter((r) => r.sev !== "info");
  const list = (urgent.length ? urgent : rules).slice().sort((a, b) => b.impact - a.impact).slice(0, 6);
  const gain = Math.round(rules.reduce((s, r) => s + r.impact, 0));
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-medium">
          <ZapIcon className="size-4 text-warning" aria-hidden />
          Cần hành động ngay
        </h2>
        {rules.length > 0 && <span className="text-xs text-muted-foreground">Sửa hết {rules.length} luật chưa đạt: +{gain} điểm</span>}
      </div>
      {list.length ? (
        <ol className="flex flex-col divide-y rounded-lg border">
          {list.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onRule(r)} className="flex w-full items-start gap-3 px-3 py-2.5 text-left text-sm hover:bg-surface pointer-coarse:py-3.5">
                <SeverityBadge sev={r.sev} className="mt-0.5" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-medium">{r.title}</span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">
                    {r.count} chỗ · {r.fix}
                  </span>
                </span>
                {r.impact > 0 && <span className="shrink-0 rounded-md bg-success-soft px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-success tabular-nums">+{r.impact} điểm</span>}
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="flex items-center gap-2 rounded-lg bg-success-soft px-3 py-3 text-sm text-success">
          <CheckCircle2Icon className="size-4 shrink-0" aria-hidden />
          Không còn luật nào chưa đạt.
        </p>
      )}
      {rules.length > list.length && (
        <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={onAll}>
          Xem cả {rules.length} việc cần làm
          <ArrowRightIcon data-icon="inline-end" />
        </Button>
      )}
    </section>
  );
}

function GroupCard({ g, metrics, rules, onClick }: { g: Group; metrics: Metric[]; rules: Rule[]; onClick: () => void }) {
  const na = g.total === 0;
  const bySev = { error: 0, warning: 0, info: 0 };
  for (const r of rules) bySev[r.sev]++;
  return (
    <button type="button" onClick={onClick} disabled={na} title={g.hint} className="flex flex-col gap-2.5 rounded-xl border p-4 text-left transition-colors hover:bg-surface disabled:cursor-default disabled:hover:bg-transparent">
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate font-medium">{g.label}</span>
        <span className="text-xl font-semibold tabular-nums">{na ? "—" : g.score}</span>
      </span>
      {na ? <span className="h-1.5 w-full rounded-full bg-muted" /> : <ScoreBar score={g.score} />}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {na ? (
          <span className="text-muted-foreground">Không áp dụng</span>
        ) : g.total == null ? (
          <span className="text-muted-foreground">{g.issues ? `${g.issues} vấn đề` : "Ổn"}</span>
        ) : (
          <span className="font-medium">
            Đạt {g.passed}/{g.total} luật
          </span>
        )}
        {bySev.error > 0 && <span className="text-danger">{bySev.error} lỗi</span>}
        {bySev.warning > 0 && <span className="text-warning">{bySev.warning} cảnh báo</span>}
        {bySev.info > 0 && <span className="text-info">{bySev.info} gợi ý</span>}
      </span>
      {metrics.length > 0 && (
        <dl className="flex flex-col gap-1 border-t pt-2.5 text-xs">
          {metrics.map((m) => (
            <div key={m.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-muted-foreground">{m.label}</dt>
              <dd className={cn("text-right font-medium tabular-nums", m.tone && TONE[m.tone])}>{m.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </button>
  );
}

const RATING: Record<CwvMetric["rating"], string> = { good: "text-success", "needs-improvement": "text-warning", poor: "text-danger" };
const scoreTone = (n: number) => (n >= 90 ? "text-success" : n >= 50 ? "text-warning" : "text-danger");

const PerfRow = memo(function PerfRow({ label, hint, d, f, onOpenPage }: { label: string; hint: string; d: Dist; f: (n: number) => string; onOpenPage: (url: string) => void }) {
  const at = (u: string, text: string) => (
    <button type="button" onClick={() => onOpenPage(u)} title={u} className="hover:underline">
      {text}
    </button>
  );
  return (
    <TableRow>
      <TableCell>
        <span className="flex flex-col">
          <span className="font-medium">{label}</span>
          <span className="text-xs text-muted-foreground">{hint}</span>
        </span>
      </TableCell>
      <TableCell className="text-right font-medium tabular-nums">{f(d.avg)}</TableCell>
      <TableCell className="text-right tabular-nums">{f(d.median)}</TableCell>
      <TableCell className="text-right tabular-nums">{f(d.p90)}</TableCell>
      <TableCell className="text-right tabular-nums text-success">{at(d.min.url, f(d.min.v))}</TableCell>
      <TableCell className="text-right tabular-nums text-warning">{at(d.max.url, f(d.max.v))}</TableCell>
    </TableRow>
  );
});

function PerfCard({ report, onOpenPage }: { report: Report; onOpenPage: (url: string) => void }) {
  const pf = report.stats?.perf;
  if (!pf?.load) return null;
  const rows: { label: string; hint: string; d: Dist | null; f: (n: number) => string }[] = [
    { label: "Tải HTML", hint: "Từ lúc gửi yêu cầu tới khi nhận đủ HTML", d: pf.load, f: ms },
    { label: "Phản hồi (TTFB)", hint: "Tới byte đầu tiên", d: pf.ttfb, f: ms },
    { label: "Dung lượng HTML", hint: "Sau giải nén", d: pf.bytes, f: formatBytes },
  ];
  return (
    <section className="flex flex-col gap-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-medium">Hiệu năng chi tiết</h2>
        <span className="text-xs text-muted-foreground">
          {pf.pages} trang HTML 200 · nén gzip/br {ratio(pf.compressed, pf.pages)} · tải &gt; 1 s: {pf.slow.over1s} trang · &gt; 3 s: {pf.slow.over3s} trang
        </span>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Chỉ số</TableHead>
            <TableHead className="text-right">Trung bình</TableHead>
            <TableHead className="text-right">Trung vị</TableHead>
            <TableHead className="text-right">p90</TableHead>
            <TableHead className="text-right">Nhỏ nhất</TableHead>
            <TableHead className="text-right">Lớn nhất</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => r.d && <PerfRow key={r.label} label={r.label} hint={r.hint} d={r.d} f={r.f} onOpenPage={onOpenPage} />)}
        </TableBody>
      </Table>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Trang tải chậm nhất</h3>
          <ol className="flex flex-col divide-y rounded-lg border text-sm">
            {pf.load.top.map((x) => (
              <li key={x.url}>
                <button type="button" onClick={() => onOpenPage(x.url)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface">
                  <span className="min-w-0 flex-1 truncate" title={x.url}>
                    {shortUrl(x.url)}
                  </span>
                  <span className={cn("shrink-0 font-medium tabular-nums", x.v > 3000 ? "text-danger" : x.v > 1000 ? "text-warning" : "")}>{ms(x.v)}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">PageSpeed Insights (Core Web Vitals)</h3>
          {report.psi?.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {report.psi.map((p) => (
                <dl key={p.strategy} className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
                  <dt className="mb-1 font-medium">{p.strategy === "mobile" ? "Di động" : "Máy tính"}</dt>
                  {p.error || !p.scores || !p.lab ? (
                    <dd className="text-danger">{p.error ?? "không có dữ liệu"}</dd>
                  ) : (
                    <>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">Performance</dt>
                        <dd className={cn("font-medium tabular-nums", scoreTone(p.scores.performance))}>{p.scores.performance}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">LCP (lab)</dt>
                        <dd className="tabular-nums">{ms(p.lab.lcp ?? 0)}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">CLS (lab)</dt>
                        <dd className="tabular-nums">{(p.lab.cls ?? 0).toFixed(3)}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">TBT (lab)</dt>
                        <dd className="tabular-nums">{ms(p.lab.tbt ?? 0)}</dd>
                      </div>
                      {p.field ? (
                        Object.entries(p.field).map(([k, m]) => (
                          <div key={k} className="flex justify-between gap-2">
                            <dt className="text-muted-foreground">
                              {k} thực tế{p.fieldScope === "origin" ? " (cả site)" : ""}
                            </dt>
                            <dd className={cn("font-medium tabular-nums", RATING[m.rating])}>{m.text}</dd>
                          </div>
                        ))
                      ) : (
                        <dd className="text-xs text-muted-foreground">Chưa có dữ liệu thực tế (CrUX).</dd>
                      )}
                    </>
                  )}
                </dl>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">Chưa đo. Bật tuỳ chọn PageSpeed khi kiểm để có LCP, INP, CLS thực tế và điểm Lighthouse.</p>
          )}
        </div>
      </div>
    </section>
  );
}

type Props = {
  report: Report;
  onRule: (r: Rule) => void;
  onGroup: (id: string) => void;
  onTasks: () => void;
  onPassed: () => void;
  onOpenPage: (url: string) => void;
};

export function Overview({ report, onRule, onGroup, onTasks, onPassed, onOpenPage }: Props) {
  const main = report.rules.filter((r) => r.group !== "ai");
  const html = report.pages.filter((p) => p.status === 200 && !p.redirect.length && p.serp);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <ChecksCard report={report} onPassed={onPassed} />
        <ActionCard rules={main} onRule={onRule} onAll={onTasks} />
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">Theo nhóm — bấm để xem việc cần làm của nhóm</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {report.groups.map((g) => (
            <GroupCard key={g.id} g={g} metrics={groupMetrics(g.id, report, html)} rules={main.filter((r) => r.group === g.id)} onClick={() => onGroup(g.id)} />
          ))}
        </div>
      </section>
      <PerfCard report={report} onOpenPage={onOpenPage} />
    </div>
  );
}
