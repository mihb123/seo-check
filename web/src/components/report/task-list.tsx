import { useState } from "react";
import { ChevronDownIcon, ExternalLinkIcon } from "@/components/icons";
import { SEV_LABEL, SeverityBadge } from "@/components/severity";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { shortUrl } from "@/lib/format";
import type { Rule, Severity } from "@/lib/types";
import { cn } from "@/lib/utils";

function RuleCard({ rule, onOpenPage }: { rule: Rule; onOpenPage: (url: string) => void }) {
  const [limit, setLimit] = useState(10);
  return (
    <Collapsible className="group/rule rounded-xl border bg-card">
      <CollapsibleTrigger className="flex w-full items-start gap-3 rounded-xl p-4 text-left hover:bg-surface pointer-coarse:py-5">
        <SeverityBadge sev={rule.sev} className="mt-0.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium">{rule.title}</span>
          <span className="text-xs text-muted-foreground">
            {rule.count} chỗ · <code className="text-subtle">{rule.id}</code>
            {rule.heuristic && " · heuristic"}
          </span>
        </span>
        <ChevronDownIcon className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-data-[open]/rule:rotate-180" aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col gap-3 border-t px-4 py-3 text-sm">
          <p>
            <span className="font-medium text-success">Cách sửa: </span>
            {rule.fix}
          </p>
          <a href={rule.doc} target="_blank" rel="noreferrer" className="inline-flex w-fit items-center gap-1 text-xs text-info hover:underline">
            Tài liệu tham khảo
            <ExternalLinkIcon className="size-3" aria-hidden />
          </a>
          <ul className="flex flex-col divide-y rounded-lg border">
            {rule.findings.slice(0, limit).map((f, i) => (
              <li key={`${f.url}-${i}`} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:items-baseline sm:gap-3">
                {f.url ? (
                  <button type="button" className="min-w-0 truncate text-left text-foreground hover:underline sm:max-w-[50%]" title={f.url} onClick={() => onOpenPage(f.url)}>
                    {shortUrl(f.url)}
                  </button>
                ) : null}
                {f.detail && <span className="min-w-0 break-words text-muted-foreground">{f.detail}</span>}
              </li>
            ))}
          </ul>
          {rule.count > limit && (
            <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => setLimit((l) => l + 50)}>
              Xem thêm {Math.min(50, rule.count - limit)} / còn {rule.count - limit}
            </Button>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function TaskList({ rules, sev, onSev, onOpenPage }: { rules: Rule[]; sev: string; onSev: (s: string) => void; onOpenPage: (url: string) => void }) {
  const counts = { error: 0, warning: 0, info: 0 } as Record<Severity, number>;
  for (const r of rules) counts[r.sev]++;
  const shown = sev === "all" ? rules : rules.filter((r) => r.sev === sev);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Lọc theo mức">
        {(["all", "error", "warning", "info"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={sev === s}
            onClick={() => onSev(s)}
            className={cn("rounded-full border px-3 py-1 text-sm transition-colors pointer-coarse:py-2", sev === s ? "border-primary bg-primary text-primary-foreground" : "hover:bg-surface")}
          >
            {s === "all" ? `Tất cả (${rules.length})` : `${SEV_LABEL[s]} (${counts[s]})`}
          </button>
        ))}
      </div>
      {shown.length ? (
        shown.map((r) => <RuleCard key={r.id} rule={r} onOpenPage={onOpenPage} />)
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Không có vấn đề ở mức này.</p>
      )}
    </div>
  );
}
