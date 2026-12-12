import { useState } from "react";
import { GaugeIcon, MoonIcon, SunIcon } from "@/components/icons";
import { AuditForm } from "@/components/audit-form";
import { HistoryList } from "@/components/history-list";
import { ReportView } from "@/components/report/report-view";
import { Button } from "@/components/ui/button";
import type { AuditResult } from "@/lib/api";
import { navigate, useLocation } from "@/lib/router";

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("seo-check-theme", next ? "dark" : "light");
    } catch {
      return setDark(next);
    }
    setDark(next);
  };
  return { dark, toggle };
}

export function App() {
  const { pathname, params } = useLocation();
  const { dark, toggle } = useTheme();
  const [cache, setCache] = useState<Record<string, AuditResult>>({});
  const m = pathname.match(/^\/r\/([^/]+)\/([^/]+)$/);

  const done = (r: AuditResult) => {
    setCache((c) => ({ ...c, [`${r.report.host}/${r.id}`]: r }));
    navigate(`/r/${encodeURIComponent(r.report.host)}/${r.id}`);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1340px] items-center justify-between gap-3 px-4">
          <a href="/" onClick={(e) => (e.preventDefault(), navigate("/"))} className="flex items-center gap-2 font-semibold">
            <GaugeIcon className="size-5" aria-hidden />
            seo-check
          </a>
          <Button type="button" variant="ghost" size="icon" aria-label={dark ? "Chuyển giao diện sáng" : "Chuyển giao diện tối"} onClick={toggle}>
            {dark ? <SunIcon /> : <MoonIcon />}
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1340px] flex-1 px-4 py-8">
        {m ? (
          <ReportView key={`${m[1]}/${m[2]}`} host={decodeURIComponent(m[1])} id={m[2]} cached={cache[`${decodeURIComponent(m[1])}/${m[2]}`] ?? null} />
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-10">
            <section className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Soát SEO website theo tài liệu Google</h1>
                <p className="text-muted-foreground">Crawl website như Googlebot, chấm điểm theo nhóm và liệt kê việc cần sửa, mỗi mục kèm link tài liệu Google Search Central.</p>
              </div>
              <AuditForm key={`${params.get("url")}|${params.get("mode")}`} initialUrl={params.get("url") ?? ""} initialMode={params.get("mode") === "page" ? "page" : "site"} autoRun={params.get("run") === "1"} onDone={done} />
            </section>
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">Lần kiểm gần đây</h2>
              <HistoryList />
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
