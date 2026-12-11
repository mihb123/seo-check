import { band } from "@/lib/format";
import { cn } from "@/lib/utils";

const STROKE = { good: "stroke-success", fair: "stroke-warning", poor: "stroke-danger" } as const;
const TEXT = { good: "text-success", fair: "text-warning", poor: "text-danger" } as const;

export function ScoreRing({ score, size = 128, label = "Điểm SEO" }: { score: number; size?: number; label?: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const b = band(score);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${score}/100`}>
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round" className={cn("transition-[stroke-dashoffset] duration-700", STROKE[b])} strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn("text-4xl font-semibold tabular-nums", TEXT[b])}>{score}</span>
        <span className="text-xs text-muted-foreground">/100</span>
      </div>
    </div>
  );
}

export function ScoreBar({ score }: { score: number }) {
  const b = band(score);
  const bg = { good: "bg-success", fair: "bg-warning", poor: "bg-danger" }[b];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full transition-[width] duration-700", bg)} style={{ width: `${score}%` }} />
    </div>
  );
}
