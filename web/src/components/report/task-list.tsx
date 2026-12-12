import { useEffect, useRef, useState } from "react";
import { CheckCircle2Icon, ChevronDownIcon, CircleMinusIcon, ExternalLinkIcon } from "@/components/icons";
import { SEV_LABEL, SeverityBadge } from "@/components/severity";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { shortUrl } from "@/lib/format";
import type { Group, PassedRule, Rule, Severity } from "@/lib/types";
import { cn } from "@/lib/utils";

function RuleCard({ rule, focused, onOpenPage }: { rule: Rule; focused: boolean; onOpenPage: (url: string) => void }) {
  const [limit, setLimit] = useState(10);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focused]);
  return (
    <Collapsible ref={ref} defaultOpen={focused} className={cn("group/rule rounded-xl border bg-card", focused && "border-primary")}>
      <CollapsibleTrigger className="flex w-full items-start gap-3 rounded-xl p-4 text-left hover:bg-surface pointer-coarse:py-5">
        <SeverityBadge sev={rule.sev} className="mt-0.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium">{rule.title}</span>
          <span className="text-xs text-muted-foreground">
            {rule.count} chỗ · <code className="text-subtle">{rule.id}</code>
            {rule.heuristic && " · heuristic"}
          </span>
        </span>
        {rule.impact > 0 && <span className="mt-0.5 shrink-0 rounded-md bg-success-soft px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-success tabular-nums">+{rule.impact} điểm</span>}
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

function PassedList({ passed, groups }: { passed: PassedRule[]; groups?: Group[] }) {
  const label = new Map(groups?.map((g) => [g.id, g.label]));
  const ok = passed.filter((r) => !r.na);
  const na = passed.filter((r) => r.na);
  const row = (r: PassedRule) => (
    <li key={r.id} className="flex items-start gap-2.5 px-3 py-2.5">
      {r.na ? <CircleMinusIcon className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden /> : <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={cn(r.na && "text-muted-foreground")}>{r.title}</span>
        <span className="text-xs text-muted-foreground">
          {[label.get(r.group), r.sev && `mức ${SEV_LABEL[r.sev].toLowerCase()} nếu vi phạm`, r.heuristic && "heuristic"].filter(Boolean).join(" · ")}
        </span>
      </span>
      {r.doc && (
        <a href={r.doc} target="_blank" rel="noreferrer" aria-label={`Tài liệu: ${r.title}`} className="mt-0.5 shrink-0 text-muted-foreground hover:text-info">
          <ExternalLinkIcon className="size-3.5" aria-hidden />
        </a>
      )}
    </li>
  );
  return (
    <div className="flex flex-col gap-4 text-sm">
      {ok.length ? <ul className="flex flex-col divide-y rounded-xl border bg-card">{ok.map(row)}</ul> : <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">Chưa có luật nào đạt ở nhóm này.</p>}
      {na.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-muted-foreground">Không áp dụng ({na.length}) — không có trang HTML 200 nào để kiểm</h3>
          <ul className="flex flex-col divide-y rounded-xl border">{na.map(row)}</ul>
        </section>
      )}
    </div>
  );
}

type Props = {
  rules: Rule[];
  sev: string;
  onSev: (s: string) => void;
  onOpenPage: (url: string) => void;
  passed?: PassedRule[];
  groups?: Group[];
  group?: string;
  onGroup?: (g: string) => void;
  focus?: string;
};

const chip = (active: boolean) => cn("rounded-full border px-3 py-1 text-sm whitespace-nowrap transition-colors pointer-coarse:py-2", active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-surface");

export function TaskList({ rules, sev, onSev, onOpenPage, passed, groups, group = "all", onGroup, focus = "" }: Props) {
  const inGroup = <T extends { group: string }>(xs: T[]) => (group === "all" ? xs : xs.filter((r) => r.group === group));
  const scoped = inGroup(rules);
  const scopedPassed = passed ? inGroup(passed) : [];
  const counts = { error: 0, warning: 0, info: 0 } as Record<Severity, number>;
  for (const r of scoped) counts[r.sev]++;
  const passedCount = scopedPassed.filter((r) => !r.na).length;
  const shown = sev === "all" || sev === "passed" ? scoped : scoped.filter((r) => r.sev === sev);
  return (
    <div className="flex flex-col gap-3">
      {groups && onGroup && (
        <div className="flex gap-1.5 overflow-x-auto pb-1" role="radiogroup" aria-label="Lọc theo nhóm">
          {[{ id: "all", label: "Mọi nhóm" }, ...groups.filter((g) => g.total !== 0)].map((g) => (
            <button key={g.id} type="button" role="radio" aria-checked={group === g.id} onClick={() => onGroup(g.id)} className={chip(group === g.id)}>
              {g.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Lọc theo mức">
        {(["all", "error", "warning", "info"] as const).map((s) => (
          <button key={s} type="button" role="radio" aria-checked={sev === s} onClick={() => onSev(s)} className={chip(sev === s)}>
            {s === "all" ? `Chưa đạt (${scoped.length})` : `${SEV_LABEL[s]} (${counts[s]})`}
          </button>
        ))}
        {passed && (
          <button type="button" role="radio" aria-checked={sev === "passed"} onClick={() => onSev("passed")} className={cn(chip(sev === "passed"), sev !== "passed" && "text-success")}>
            Đã đạt ({passedCount})
          </button>
        )}
      </div>
      {sev === "passed" && passed ? (
        <PassedList passed={scopedPassed} groups={groups} />
      ) : shown.length ? (
        shown.map((r) => <RuleCard key={r.id} rule={r} focused={r.id === focus} onOpenPage={onOpenPage} />)
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Không có vấn đề ở mức này.</p>
      )}
    </div>
  );
}
