import { CheckCircle2Icon } from "@/components/icons";
import type { Report } from "@/lib/types";
import { cn } from "@/lib/utils";

function Row({ label, ok, children }: { label: string; ok: boolean | null; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b py-3 last:border-0 sm:flex-row sm:gap-4">
      <dt className="w-48 shrink-0 text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 break-words", ok === false && "text-warning", ok === true && "text-success")}>{children}</dd>
    </div>
  );
}

export function SiteInfo({ report }: { report: Report }) {
  const s = report.site;
  const https = s.httpsRedirect;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <dl className="rounded-xl border px-4 text-sm">
        <Row label="robots.txt" ok={s.robots.status === 200 || s.robots.status === 404}>
          HTTP {s.robots.status}
          {s.robots.sitemaps.length ? ` · khai báo ${s.robots.sitemaps.length} sitemap` : " · không khai báo sitemap"}
        </Row>
        <Row label="http:// → https://" ok={https ? https.chain.length > 0 && https.finalUrl.startsWith("https:") : null}>
          {https ? (https.chain.length ? `${https.chain.join("→")} → ${https.finalUrl}` : `trả ${https.status}, không redirect`) : "không kiểm được"}
        </Row>
        <Row label="URL không tồn tại" ok={s.soft404 === 404 || s.soft404 === 410}>
          trả HTTP {s.soft404}
          {s.soft404 === 200 && " (soft 404)"}
        </Row>
        <Row label="Canonical trang chủ" ok={null}>
          {s.canonical ?? "—"}
        </Row>
        <Row label="Favicon" ok={s.favicon.some((f) => f.status === 200)}>
          {s.favicon.length ? s.favicon.map((f) => `${f.size?.w ?? "?"}×${f.size?.h ?? "?"} ${f.type || ""}`).join(", ") : "không khai báo"}
        </Row>
      </dl>
      <div className="flex flex-col gap-2 text-sm">
        <h3 className="font-medium">Sitemap</h3>
        {s.sitemaps.length ? (
          <ul className="flex flex-col divide-y rounded-xl border">
            {s.sitemaps.map((f) => (
              <li key={f.url} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="min-w-0 truncate" title={f.url}>
                  {f.url.replace(/^https?:\/\/[^/]+/, "")}
                </span>
                <span className={cn("shrink-0 tabular-nums", f.status === 200 ? "text-muted-foreground" : "text-danger")}>
                  {f.status === 200 ? `${f.kind === "index" ? "index" : `${f.count} URL`}` : `HTTP ${f.status}`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Không tìm thấy sitemap.</p>
        )}
        <h3 className="mt-4 font-medium">Luật đã đạt ({report.passed.length})</h3>
        <ul className="grid gap-1 sm:grid-cols-2">
          {report.passed.map((r) => (
            <li key={r.id} className="flex items-start gap-1.5 text-muted-foreground">
              <CheckCircle2Icon className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
              <span>{r.title}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
