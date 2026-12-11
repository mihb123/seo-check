import type { Report } from "@/lib/types";
import { cn } from "@/lib/utils";

type Bar = { label: string; count: number; tone?: string; filter?: string };

function Bars({ title, hint, bars, onFilter }: { title: string; hint?: string; bars: Bar[]; onFilter: (f: string) => void }) {
  const max = Math.max(1, ...bars.map((b) => b.count));
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <div>
        <h3 className="font-medium">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <ul className="flex flex-col gap-1.5">
        {bars.map((b) => {
          const row = (
            <>
              <span className="w-36 shrink-0 truncate text-left text-muted-foreground">{b.label}</span>
              <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                <span className={cn("block h-full rounded-full", b.tone ?? "bg-info")} style={{ width: `${(b.count / max) * 100}%` }} />
              </span>
              <span className="w-10 shrink-0 text-right tabular-nums">{b.count}</span>
            </>
          );
          return (
            <li key={b.label}>
              {b.filter && b.count ? (
                <button type="button" onClick={() => onFilter(b.filter as string)} className="flex w-full items-center gap-3 rounded-md text-sm hover:bg-surface">
                  {row}
                </button>
              ) : (
                <div className="flex items-center gap-3 text-sm">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function StatsView({ report, onFilterPages, onOpenPage }: { report: Report; onFilterPages: (f: string) => void; onOpenPage: (url: string) => void }) {
  const st = report.stats;
  if (!st) return <p className="text-sm text-muted-foreground">Báo cáo này được tạo trước khi có phần chỉ số. Kiểm lại để xem.</p>;
  const pg = st.pages;
  const top = report.pages
    .filter((p) => p.indexable && p.ilr != null)
    .sort((a, b) => (b.ilr ?? 0) - (a.ilr ?? 0))
    .slice(0, 10);
  const pct = st.schema.indexable ? Math.round((st.schema.withSchema / st.schema.indexable) * 100) : 0;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Bars
        title="Trang đã crawl"
        hint="Bấm một dòng để lọc danh sách trang"
        onFilter={onFilterPages}
        bars={[
          { label: "Ổn", count: pg.healthy, tone: "bg-success" },
          { label: "Có lỗi/cảnh báo", count: pg.issues, tone: "bg-warning", filter: "issues" },
          { label: "Hỏng (4xx/5xx)", count: pg.broken, tone: "bg-danger", filter: "error" },
          { label: "Redirect", count: pg.redirect, tone: "bg-warning", filter: "error" },
          { label: "Không index được", count: pg.blocked, tone: "bg-subtle", filter: "noindex" },
          ...(pg.robotsBlocked ? [{ label: "Bị robots.txt chặn", count: pg.robotsBlocked, tone: "bg-subtle" }] : []),
        ]}
      />
      <Bars
        title="Độ sâu click"
        hint="Số click từ trang bắt đầu tới trang (trang trả 200)"
        onFilter={onFilterPages}
        bars={Object.entries(st.depth).map(([label, count]) => ({ label, count, tone: label === "4+" || label === "không có link tới" ? "bg-warning" : "bg-info" }))}
      />
      <Bars
        title="Số trang trỏ link vào"
        hint="Trang index được, đếm số trang nội bộ có link tới nó"
        onFilter={onFilterPages}
        bars={st.inlinks.map((b) => ({ label: `${b.label} trang`, count: b.count, tone: b.label === "0" || b.label === "1" ? "bg-warning" : "bg-info" }))}
      />
      <Bars
        title="Mã HTTP"
        hint="Theo phản hồi đầu tiên của mỗi URL"
        onFilter={onFilterPages}
        bars={Object.entries(st.status).map(([label, count]) => ({ label, count, tone: label.startsWith("2") ? "bg-success" : label.startsWith("3") ? "bg-warning" : "bg-danger", filter: label.startsWith("2") ? undefined : "error" }))}
      />
      <section className="flex flex-col gap-3 rounded-xl border p-4">
        <div>
          <h3 className="font-medium">Internal Link Rank cao nhất</h3>
          <p className="text-xs text-muted-foreground">0–100, so với trang mạnh nhất; tính kiểu PageRank trên link nội bộ, link tới bản trùng dồn về canonical</p>
        </div>
        <ul className="flex flex-col gap-1.5 text-sm">
          {top.map((p) => (
            <li key={p.url}>
              <button type="button" onClick={() => onOpenPage(p.url)} className="flex w-full items-center gap-3 rounded-md text-left hover:bg-surface">
                <span className="min-w-0 flex-1 truncate" title={p.url}>
                  {p.url.replace(/^https?:\/\/[^/]+/, "") || "/"}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{p.inlinks} link vào</span>
                <span className="w-10 shrink-0 text-right font-medium tabular-nums">{p.ilr}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="flex flex-col gap-4">
        <Bars
          title={`Structured data: ${st.schema.withSchema}/${st.schema.indexable} trang (${pct}%)`}
          hint="Loại cấp cao nhất trên trang index được"
          onFilter={onFilterPages}
          bars={st.schema.types.slice(0, 8).map((t) => ({ label: t.type, count: t.count }))}
        />
        <section className="flex items-center justify-between gap-3 rounded-xl border p-4 text-sm">
          <span className="font-medium">Ảnh/CSS/JS nội bộ</span>
          <span className={cn("tabular-nums", st.assets.broken ? "text-danger" : "text-muted-foreground")}>
            {st.assets.checked} đã kiểm · {st.assets.broken} lỗi
          </span>
        </section>
      </div>
    </div>
  );
}
