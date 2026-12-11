import { useEffect, useMemo, useState } from "react";
import { ArrowLeftIcon, DownloadIcon, ExternalLinkIcon, FileTextIcon, RotateCwIcon, TrendingDownIcon, TrendingUpIcon } from "@/components/icons";
import { ScoreBar, ScoreRing } from "@/components/score-ring";
import { SeverityBadge } from "@/components/severity";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchReport, markdownUrl, type AuditResult } from "@/lib/api";
import { formatBytes, formatDateTime, formatMs, formatNumber, shortUrl } from "@/lib/format";
import { navigate, useQueryState } from "@/lib/router";
import { cn } from "@/lib/utils";
import { HistoryList } from "@/components/history-list";
import { PageSheet } from "./page-sheet";
import { PagesTable } from "./pages-table";
import { SiteInfo } from "./site-info";
import { StatsView } from "./stats-view";
import { AiView } from "./ai-view";
import { TaskList } from "./task-list";

function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function download(name: string, text: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function ReportView({ host, id, cached }: { host: string; id: string; cached: AuditResult | null }) {
  const [data, setData] = useState<AuditResult | null>(cached);
  const [error, setError] = useState("");
  const [tab, setTab] = useQueryState("tab", "tasks");
  const [group, setGroup] = useQueryState("group", "all");
  const [sev, setSev] = useQueryState("sev", "all");
  const [open, setOpen] = useQueryState("page", "");
  const [, setShow] = useQueryState("show", "all");
  const [aiSev, setAiSev] = useQueryState("aisev", "all");

  useEffect(() => {
    if (cached) return;
    const ctrl = new AbortController();
    fetchReport(host, id, ctrl.signal)
      .then(setData)
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => ctrl.abort();
  }, [host, id, cached]);

  const report = data?.report;
  const rulesById = useMemo(() => new Map((report?.rules ?? []).map((r) => [r.id, r])), [report]);

  if (error)
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
        <Button type="button" variant="outline" onClick={() => navigate("/")}>
          <ArrowLeftIcon data-icon="inline-start" />
          Về trang đầu
        </Button>
      </div>
    );
  if (!report)
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );

  const cmp = data?.compare;
  const okPages = report.pages.filter((p) => p.status === 200);
  const mainRules = report.rules.filter((r) => r.group !== "ai");
  const rules = group === "all" ? mainRules : mainRules.filter((r) => r.group === group);
  const top = mainRules.slice(0, 3);
  const openPage = (url: string) => setOpen(url);
  const pageForSheet = open ? (report.pages.find((p) => p.url === open) ?? null) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate("/")}>
          <ArrowLeftIcon data-icon="inline-start" />
          Kiểm tra khác
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => navigate(`/?url=${encodeURIComponent(report.url)}&run=1`)}>
            <RotateCwIcon data-icon="inline-start" />
            Kiểm lại
          </Button>
          <Button type="button" variant="outline" size="sm" render={<a href={markdownUrl(report.host, id)} />}>
            <FileTextIcon data-icon="inline-start" />
            Markdown
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => download(`seo-check-${report.host}-${report.at.slice(0, 10)}.json`, JSON.stringify(report, null, 2), "application/json")}>
            <DownloadIcon data-icon="inline-start" />
            JSON
          </Button>
        </div>
      </div>

      <section className="flex flex-col gap-6 rounded-2xl border bg-surface p-5 sm:flex-row sm:items-center">
        <ScoreRing score={report.score} />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
              <a href={report.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1.5 hover:underline">
                <span className="truncate">{shortUrl(report.url)}</span>
                <ExternalLinkIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </a>
            </h1>
            <p className="text-sm text-muted-foreground">
              {formatDateTime(report.at)} · {report.pagesCrawled} trang crawl ({report.pagesIndexable} index được) · sitemap {formatNumber(report.sitemapUrls)} URL · {formatMs(report.ms)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-md bg-danger-soft px-2 py-0.5 text-danger">{report.summary.error} lỗi</span>
            <span className="rounded-md bg-warning-soft px-2 py-0.5 text-warning">{report.summary.warning} cảnh báo</span>
            <span className="rounded-md bg-info-soft px-2 py-0.5 text-info">{report.summary.info} gợi ý</span>
            {report.ai && (
              <button type="button" onClick={() => setTab("ai")} className="rounded-md border px-2 py-0.5 hover:bg-surface">
                Tìm kiếm AI <span className="font-medium tabular-nums">{report.ai.score}</span>
              </button>
            )}
            {cmp && (
              <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5", cmp.delta >= 0 ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
                {cmp.delta >= 0 ? <TrendingUpIcon className="size-3.5" aria-hidden /> : <TrendingDownIcon className="size-3.5" aria-hidden />}
                {cmp.delta >= 0 ? "+" : ""}
                {cmp.delta} so với {formatDateTime(cmp.at)}
              </span>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Phản hồi (trung vị)</dt>
              <dd className="tabular-nums">{formatMs(median(okPages.map((p) => p.ttfb)))}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">HTML (trung vị)</dt>
              <dd className="tabular-nums">{formatBytes(median(okPages.map((p) => p.bytes)))}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Số từ (trung vị)</dt>
              <dd className="tabular-nums">{formatNumber(median(okPages.map((p) => p.words)))}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Link nội bộ / trang</dt>
              <dd className="tabular-nums">{median(okPages.map((p) => p.links?.internal ?? 0))}</dd>
            </div>
          </dl>
        </div>
      </section>

      {top.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">Ưu tiên sửa trước</h2>
          <ol className="grid gap-2 md:grid-cols-3">
            {top.map((r, i) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => (setTab("tasks"), setGroup("all"), setSev(r.sev))}
                  className="flex h-full w-full flex-col gap-2 rounded-xl border p-3 text-left text-sm hover:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-subtle tabular-nums">{i + 1}</span>
                    <SeverityBadge sev={r.sev} />
                  </span>
                  <span className="font-medium">{r.title}</span>
                  <span className="text-xs text-muted-foreground">{r.count} chỗ</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {report.groups.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => (setTab("tasks"), setGroup(group === g.id ? "all" : g.id))}
            aria-pressed={group === g.id}
            className={cn("flex flex-col gap-2 rounded-xl border p-3 text-left transition-colors hover:bg-surface", group === g.id && "border-primary bg-surface")}
            title={g.hint}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate text-sm font-medium">{g.label}</span>
              <span className="text-lg font-semibold tabular-nums">{g.score}</span>
            </span>
            <ScoreBar score={g.score} />
            <span className="text-xs text-muted-foreground">{g.issues ? `${g.issues} vấn đề` : "Ổn"}</span>
          </button>
        ))}
      </section>

      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="tasks">Việc cần làm ({rules.length})</TabsTrigger>
          <TabsTrigger value="pages">Trang ({report.pages.length})</TabsTrigger>
          {report.ai && <TabsTrigger value="ai">Tìm kiếm AI</TabsTrigger>}
          <TabsTrigger value="stats">Chỉ số</TabsTrigger>
          <TabsTrigger value="site">Website</TabsTrigger>
          {cmp && <TabsTrigger value="compare">So sánh</TabsTrigger>}
          <TabsTrigger value="history">Lịch sử</TabsTrigger>
        </TabsList>
        <TabsContent value="tasks" className="mt-4">
          {group !== "all" && (
            <div className="mb-3 flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Nhóm:</span>
              <span className="font-medium">{report.groups.find((g) => g.id === group)?.label}</span>
              <Button type="button" variant="ghost" size="xs" onClick={() => setGroup("all")}>
                Bỏ lọc
              </Button>
            </div>
          )}
          <TaskList rules={rules} sev={sev} onSev={setSev} onOpenPage={openPage} />
        </TabsContent>
        <TabsContent value="pages" className="mt-4">
          <PagesTable pages={report.pages} onOpen={openPage} />
        </TabsContent>
        {report.ai && (
          <TabsContent value="ai" className="mt-4">
            <AiView ai={report.ai} rules={report.rules.filter((r) => r.group === "ai")} sev={aiSev} onSev={setAiSev} onOpenPage={openPage} />
          </TabsContent>
        )}
        <TabsContent value="stats" className="mt-4">
          <StatsView report={report} onFilterPages={(f) => (setShow(f), setTab("pages"))} onOpenPage={openPage} />
        </TabsContent>
        <TabsContent value="site" className="mt-4">
          <SiteInfo report={report} />
        </TabsContent>
        {cmp && (
          <TabsContent value="compare" className="mt-4">
            <div className="grid gap-4 text-sm md:grid-cols-3">
              {[
                { title: `Đã hết (${cmp.fixed.length})`, items: cmp.fixed.map((f) => f.title), cls: "text-success" },
                { title: `Mới xuất hiện (${cmp.added.length})`, items: cmp.added.map((f) => f.title), cls: "text-danger" },
                { title: `Thay đổi số chỗ (${cmp.changed.length})`, items: cmp.changed.map((f) => `${f.title}: ${f.from} → ${f.to}`), cls: "" },
              ].map((col) => (
                <div key={col.title} className="flex flex-col gap-2 rounded-xl border p-4">
                  <h3 className={cn("font-medium", col.cls)}>{col.title}</h3>
                  {col.items.length ? (
                    <ul className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
                      {col.items.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">Không có.</p>
                  )}
                </div>
              ))}
            </div>
          </TabsContent>
        )}
        <TabsContent value="history" className="mt-4">
          <HistoryList host={report.host} excludeId={id} />
        </TabsContent>
      </Tabs>

      <p className="text-xs text-subtle">Điểm là heuristic của seo-check dựa trên tài liệu Google Search Central, không phải số liệu của Google. Thứ hạng và trạng thái index thật xem trong Search Console.</p>

      <PageSheet page={pageForSheet} rules={rulesById} onClose={() => setOpen("")} />
    </div>
  );
}
