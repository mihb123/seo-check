import { useState } from "react";
import { MonitorIcon, SmartphoneIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { Rate, Serp } from "@/lib/types";
import { cn } from "@/lib/utils";

const RATE_TEXT: Record<Rate, string> = { ok: "vừa", edge: "sát giới hạn", short: "ngắn", long: "bị cắt", missing: "thiếu" };
const RATE_CLASS: Record<Rate, string> = { ok: "text-success", edge: "text-warning", short: "text-warning", long: "text-warning", missing: "text-danger" };

function Meter({ label, px, min, max, rate }: { label: string; px: number; min: number; max: number; rate: Rate }) {
  const pct = Math.min(100, (px / max) * 100);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className={cn("tabular-nums", RATE_CLASS[rate])}>
          {px} / {max} px · {RATE_TEXT[rate]}
        </span>
      </div>
      <div className="relative h-1.5 rounded-full bg-muted">
        <div className="absolute inset-y-0 w-px bg-border-strong" style={{ left: `${(min / max) * 100}%` }} />
        <div className={cn("h-full rounded-full", rate === "ok" ? "bg-success" : rate === "missing" ? "bg-danger" : "bg-warning")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function SerpPreview({ serp }: { serp: Serp }) {
  const [view, setView] = useState<"desktop" | "mobile">("desktop");
  const v = serp[view];
  const lim = serp.limits[view];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Xem trước trên Google</span>
        <div className="flex gap-1">
          <Button type="button" size="sm" variant={view === "desktop" ? "secondary" : "ghost"} onClick={() => setView("desktop")}>
            <MonitorIcon data-icon="inline-start" />
            Desktop
          </Button>
          <Button type="button" size="sm" variant={view === "mobile" ? "secondary" : "ghost"} onClick={() => setView("mobile")}>
            <SmartphoneIcon data-icon="inline-start" />
            Mobile
          </Button>
        </div>
      </div>
      <div className={cn("rounded-xl border bg-background p-4", view === "mobile" ? "max-w-[400px]" : "max-w-[600px]")} style={{ fontFamily: "Arial, sans-serif" }}>
        <div className="truncate text-xs text-serp-url">{serp.crumbs}</div>
        <div className="mt-1 text-xl leading-snug text-serp-title">{v.titleShown || <span className="italic text-muted-foreground">(không có title)</span>}</div>
        <div className="mt-1 text-sm leading-relaxed text-serp-text">{v.descShown || <span className="italic text-muted-foreground">Không có meta description — Google sẽ tự trích một đoạn trong trang.</span>}</div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Meter label="Độ rộng title" px={serp.titlePx} min={lim.title.min} max={lim.title.max} rate={v.titleRate} />
        <Meter label="Độ rộng description" px={serp.descPx} min={lim.description.min} max={lim.description.max} rate={v.descRate} />
      </div>
      <p className="text-xs text-subtle">Ước lượng theo font Arial. Google không giới hạn độ dài, chỉ cắt khi hiển thị theo bề rộng màn hình.</p>
    </div>
  );
}
