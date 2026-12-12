import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftIcon,
  ChartColumnIcon,
  CheckCircle2Icon,
  DownloadIcon,
  ExternalLinkIcon,
  FilesIcon,
  FileTextIcon,
  GitCompareArrowsIcon,
  GlobeIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  RotateCwIcon,
  SparklesIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "@/components/icons";
import { ScoreRing } from "@/components/score-ring";
import { SEV_LABEL } from "@/components/severity";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fetchReport, markdownUrl, recheckPath, type AuditResult } from "@/lib/api";
import { formatDateTime, formatMs, formatNumber, shortUrl } from "@/lib/format";
import { navigate, useQueryState } from "@/lib/router";
import { cn } from "@/lib/utils";
import { HistoryList } from "@/components/history-list";
import { PageSheet } from "./page-sheet";
import { PagesTable } from "./pages-table";
import { SiteInfo } from "./site-info";
import { StatsView } from "./stats-view";
import { AiView } from "./ai-view";
import { Overview } from "./overview";
import { TaskList } from "./task-list";

const TRIGGER =
  "h-full flex-none gap-2 rounded-none px-3 text-muted-foreground hover:text-foreground data-active:font-semibold data-active:text-foreground group-data-horizontal/tabs:after:bottom-0 after:rounded-full after:bg-primary pointer-coarse:px-4";

const SEV_CHIP = { error: "bg-danger-soft text-danger", warning: "bg-warning-soft text-warning", info: "bg-info-soft text-info" } as const;

function Count({ n, tone }: { n: number; tone?: "danger" }) {
  return <span className={cn("rounded-full px-1.5 py-px text-xs font-medium tabular-nums", tone === "danger" ? "bg-danger-soft text-danger" : "bg-muted text-muted-foreground")}>{n}</span>;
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
  const [tab, setTab] = useQueryState("tab", "overview");
  const [group, setGroup] = useQueryState("group", "all");
  const [sev, setSev] = useQueryState("sev", "all");
  const [open, setOpen] = useQueryState("page", "");
  const [, setShow] = useQueryState("show", "all");
  const [aiSev, setAiSev] = useQueryState("aisev", "all");
  const [focus, setFocus] = useQueryState("rule", "");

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
  const mainRules = report.rules.filter((r) => r.group !== "ai");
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
          <Button type="button" variant="outline" size="sm" onClick={() => navigate(recheckPath(report.url, report.options.maxPages === 1))}>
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

      <section className="flex flex-col gap-5 rounded-2xl border bg-surface p-5 sm:flex-row sm:items-center">
        <ScoreRing score={report.score} size={104} />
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
            {report.checks && (
              <button type="button" onClick={() => (setTab("tasks"), setGroup("all"), setSev("passed"))} className="inline-flex items-center gap-1 rounded-md bg-success-soft px-2 py-0.5 font-medium text-success hover:underline">
                <CheckCircle2Icon className="size-3.5" aria-hidden />
                Đạt {report.checks.passed}/{report.checks.total} luật
              </button>
            )}
            {(["error", "warning", "info"] as const).map((k) => (
              <button key={k} type="button" onClick={() => (setTab("tasks"), setGroup("all"), setSev(k))} className={cn("rounded-md px-2 py-0.5 hover:underline", SEV_CHIP[k])}>
                {report.summary[k]} {SEV_LABEL[k].toLowerCase()}
              </button>
            ))}
            {report.ai && (
              <button type="button" onClick={() => setTab("ai")} className="rounded-md border bg-background px-2 py-0.5 hover:bg-muted">
                Tìm kiếm AI <span className="font-medium tabular-nums">{report.ai.score}</span>
              </button>
            )}
            {cmp && (
              <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5", cmp.delta >= 0 ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}>
                {cmp.delta >= 0 ? <TrendingUpIcon className="size-3.5" aria-hidden /> : <TrendingDownIcon className="size-3.5" aria-hidden />}
                {cmp.delta >= 0 ? "+" : ""}
                {cmp.delta} so với {formatDateTime(cmp.at)}
                {cmp.rescored && " (cách tính điểm đã đổi)"}
              </span>
            )}
          </div>
        </div>
      </section>

      <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="gap-0">
        <div className="sticky top-14 z-20 -mx-4 border-b bg-background/95 px-4 backdrop-blur">
          <TabsList variant="line" className="w-full justify-start gap-1 overflow-x-auto p-0 group-data-horizontal/tabs:h-12">
            <TabsTrigger value="overview" className={TRIGGER}>
              <LayoutDashboardIcon aria-hidden />
              Tổng quan
            </TabsTrigger>
            <TabsTrigger value="tasks" className={TRIGGER}>
              <ListTodoIcon aria-hidden />
              Việc cần làm
              <Count n={mainRules.length} tone={report.summary.error ? "danger" : undefined} />
            </TabsTrigger>
            <TabsTrigger value="pages" className={TRIGGER}>
              <FilesIcon aria-hidden />
              Trang
              <Count n={report.pages.length} />
            </TabsTrigger>
            {report.ai && (
              <TabsTrigger value="ai" className={TRIGGER}>
                <SparklesIcon aria-hidden />
                Tìm kiếm AI
              </TabsTrigger>
            )}
            <TabsTrigger value="stats" className={TRIGGER}>
              <ChartColumnIcon aria-hidden />
              Chỉ số
            </TabsTrigger>
            <TabsTrigger value="site" className={TRIGGER}>
              <GlobeIcon aria-hidden />
              Website
            </TabsTrigger>
            {cmp && (
              <TabsTrigger value="compare" className={TRIGGER}>
                <GitCompareArrowsIcon aria-hidden />
                So sánh
              </TabsTrigger>
            )}
            <TabsTrigger value="history" className={TRIGGER}>
              <HistoryIcon aria-hidden />
              Lịch sử
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="overview" className="mt-6">
          <Overview
            report={report}
            onRule={(r) => (setTab("tasks"), setGroup("all"), setSev(r.sev), setFocus(r.id))}
            onGroup={(g) => (setTab("tasks"), setGroup(g), setSev("all"), setFocus(""))}
            onTasks={() => (setTab("tasks"), setGroup("all"), setSev("all"), setFocus(""))}
            onPassed={() => (setTab("tasks"), setGroup("all"), setSev("passed"), setFocus(""))}
            onOpenPage={openPage}
          />
        </TabsContent>
        <TabsContent value="tasks" className="mt-6">
          <TaskList rules={mainRules} sev={sev} onSev={(v) => (setSev(v), setFocus(""))} onOpenPage={openPage} passed={report.passed.filter((r) => r.group !== "ai")} groups={report.groups} group={group} onGroup={(g) => (setGroup(g), setFocus(""))} focus={focus} />
        </TabsContent>
        <TabsContent value="pages" className="mt-6">
          <PagesTable pages={report.pages} onOpen={openPage} />
        </TabsContent>
        {report.ai && (
          <TabsContent value="ai" className="mt-6">
            <AiView ai={report.ai} rules={report.rules.filter((r) => r.group === "ai")} sev={aiSev} onSev={setAiSev} onOpenPage={openPage} />
          </TabsContent>
        )}
        <TabsContent value="stats" className="mt-6">
          <StatsView report={report} onFilterPages={(f) => (setShow(f), setTab("pages"))} onOpenPage={openPage} />
        </TabsContent>
        <TabsContent value="site" className="mt-6">
          <SiteInfo report={report} />
        </TabsContent>
        {cmp && (
          <TabsContent value="compare" className="mt-6">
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
        <TabsContent value="history" className="mt-6">
          <HistoryList host={report.host} excludeId={id} />
        </TabsContent>
      </Tabs>

      <p className="text-xs text-subtle">Điểm là heuristic của seo-check dựa trên tài liệu Google Search Central, không phải số liệu của Google. Thứ hạng và trạng thái index thật xem trong Search Console.</p>

      <PageSheet page={pageForSheet} rules={rulesById} onClose={() => setOpen("")} />
    </div>
  );
}
