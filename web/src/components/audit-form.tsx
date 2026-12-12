import { useEffect, useRef, useState } from "react";
import { LoaderCircleIcon, SearchIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress, ProgressIndicator, ProgressTrack } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchHistory, runAudit, type AuditResult } from "@/lib/api";
import { useQueryState } from "@/lib/router";
import type { AuditInput, Progress as ProgressEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_OPTIONS = [
  { value: "20", label: "20 trang" },
  { value: "60", label: "60 trang" },
  { value: "150", label: "150 trang" },
  { value: "300", label: "300 trang" },
];

const PHASES = ["robots", "sitemap", "pages", "links", "assets", "probes", "site", "ttfb", "ai", "rules", "psi"];

export function toUrl(raw: string) {
  const s = raw.trim().replace(/\s+/g, "");
  if (!s) return "";
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`;
  try {
    const u = new URL(withScheme);
    return u.hostname.includes(".") || u.hostname === "localhost" ? u.href : "";
  } catch {
    return "";
  }
}

function useRecentSites() {
  const [sites, setSites] = useState<{ host: string; url: string }[]>([]);
  useEffect(() => {
    const ctrl = new AbortController();
    fetchHistory(undefined, ctrl.signal)
      .then((items) => {
        const seen = new Map<string, string>();
        for (const x of items) if (!seen.has(x.host)) seen.set(x.host, x.url);
        setSites([...seen].slice(0, 8).map(([host, url]) => ({ host, url })));
      })
      .catch(() => setSites([]));
    return () => ctrl.abort();
  }, []);
  return sites;
}

export function AuditForm({ initialUrl = "", initialMode = "site", autoRun = false, onDone }: { initialUrl?: string; initialMode?: AuditInput["mode"]; autoRun?: boolean; onDone: (r: AuditResult) => void }) {
  const [input, setInput] = useState<AuditInput>({ url: initialUrl, mode: initialMode, maxPages: 60, psi: false, keyword: "", ua: "default" });
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const started = useRef(false);
  const recent = useRecentSites();
  const [, setRun] = useQueryState("run", "");

  const set = <K extends keyof AuditInput>(k: K, v: AuditInput[K]) => setInput((s) => ({ ...s, [k]: v }));

  async function run(raw: string) {
    if (running || !raw.trim()) return;
    const url = toUrl(raw);
    if (!url) {
      setError("Địa chỉ không hợp lệ. Ví dụ: cafef.vn hoặc https://cafef.vn/thi-truong.chn");
      return;
    }
    setInput((s) => ({ ...s, url }));
    setRunning(true);
    setError("");
    setLog([]);
    setProgress(null);
    abort.current = new AbortController();
    try {
      const result = await runAudit(
        { ...input, url },
        (p) => {
          setProgress(p);
          if (p.phase !== "pages") setLog((l) => [...l.slice(-6), p.message]);
        },
        abort.current.signal,
      );
      onDone(result);
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  }

  const phaseIndex = progress ? PHASES.indexOf(progress.phase) : -1;
  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(input.url);
  }

  useEffect(() => {
    if (!autoRun || started.current || !initialUrl) return;
    started.current = true;
    setRun("");
    run(initialUrl);
  });

  const pct = progress?.phase === "pages" && progress.total ? 15 + (65 * (progress.done ?? 0)) / progress.total : phaseIndex < 0 ? 3 : phaseIndex < 2 ? 5 + phaseIndex * 5 : 80 + (phaseIndex - 3) * 3;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="text"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            required
            aria-label="Website cần kiểm"
            placeholder="cafef.vn hoặc https://example.com/trang"
            value={input.url}
            onChange={(e) => set("url", e.target.value)}
            className="h-11 pl-9 text-base md:text-sm"
            disabled={running}
          />
        </div>
        <Button type="submit" size="lg" className="h-11 px-5" disabled={running}>
          {running ? <LoaderCircleIcon className="animate-spin" data-icon="inline-start" /> : <SearchIcon data-icon="inline-start" />}
          {running ? "Đang kiểm tra" : "Kiểm tra SEO"}
        </Button>
      </div>

      {recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-muted-foreground">Kiểm nhanh:</span>
          {recent.map((r) => (
            <Button key={r.host} type="button" variant="outline" size="xs" disabled={running} onClick={() => run(r.url)} title={`Kiểm lại ${r.url}`}>
              {r.host}
            </Button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
        <div className="flex rounded-lg border p-0.5" role="radiogroup" aria-label="Phạm vi">
          {(["site", "page"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={input.mode === m}
              disabled={running}
              onClick={() => set("mode", m)}
              className={cn("rounded-md px-3 py-1 transition-colors pointer-coarse:py-2", input.mode === m ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground")}
            >
              {m === "site" ? "Cả website" : "Một trang"}
            </button>
          ))}
        </div>
        {input.mode === "site" && (
          <Select items={PAGE_OPTIONS} value={String(input.maxPages)} onValueChange={(v) => set("maxPages", Number(v))} disabled={running}>
            <SelectTrigger aria-label="Số trang tối đa" className="min-w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Input aria-label="Từ khoá chính (tuỳ chọn)" placeholder="Từ khoá chính (tuỳ chọn)" value={input.keyword} onChange={(e) => set("keyword", e.target.value)} className="h-8 w-56 text-base md:text-sm" disabled={running} />
        <Label className="gap-2 font-normal">
          <Checkbox checked={input.psi} onCheckedChange={(v) => set("psi", !!v)} disabled={running} />
          Core Web Vitals (PageSpeed)
        </Label>
        <Label className="gap-2 font-normal">
          <Checkbox checked={input.ua === "googlebot"} onCheckedChange={(v) => set("ua", v ? "googlebot" : "default")} disabled={running} />
          Giả Googlebot
        </Label>
      </div>

      {running && (
        <div className="flex flex-col gap-2 rounded-xl border bg-surface p-4" aria-live="polite">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="truncate font-medium">{progress?.message ?? "Bắt đầu…"}</span>
            <Button type="button" size="sm" variant="ghost" onClick={() => abort.current?.abort()}>
              Huỷ
            </Button>
          </div>
          <Progress value={Math.min(99, Math.round(pct))}>
            <ProgressTrack>
              <ProgressIndicator />
            </ProgressTrack>
          </Progress>
          {progress?.url && <div className="truncate text-xs text-muted-foreground">{progress.url}</div>}
          {log.length > 0 && <div className="text-xs text-subtle">{log.join(" · ")}</div>}
        </div>
      )}
      {error && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
