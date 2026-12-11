import { AlertTriangleIcon, CircleXIcon, InfoIcon } from "@/components/icons";
import type { Severity } from "@/lib/types";
import { cn } from "@/lib/utils";

export const SEV_LABEL: Record<Severity, string> = { error: "Lỗi", warning: "Cảnh báo", info: "Gợi ý" };

const STYLE: Record<Severity, string> = {
  error: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
};

const ICON = { error: CircleXIcon, warning: AlertTriangleIcon, info: InfoIcon };

export function SeverityBadge({ sev, className }: { sev: Severity; className?: string }) {
  const Icon = ICON[sev];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", STYLE[sev], className)}>
      <Icon className="size-3.5" aria-hidden />
      {SEV_LABEL[sev]}
    </span>
  );
}
