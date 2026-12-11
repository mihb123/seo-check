import { memo } from "react";
import { CheckCircle2Icon, CircleXIcon, ExternalLinkIcon } from "@/components/icons";
import { ScoreRing } from "@/components/score-ring";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AiBot, AiReport, Rule } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TaskList } from "./task-list";

const PURPOSE: Record<AiBot["purpose"], string> = { search: "Tìm kiếm", user: "Người dùng hỏi", training: "Huấn luyện" };

function RobotsCell({ b }: { b: AiBot }) {
  if (!b.robots) return <span className="text-muted-foreground">Không áp dụng</span>;
  const bad = !b.allowed && b.purpose !== "training";
  return (
    <span className={cn("inline-flex items-center gap-1", b.allowed ? "text-success" : bad ? "text-danger" : "text-muted-foreground")}>
      {b.allowed ? <CheckCircle2Icon className="size-3.5" aria-hidden /> : <CircleXIcon className="size-3.5" aria-hidden />}
      {b.allowed ? "Cho phép" : "Chặn"}
    </span>
  );
}

function HttpCell({ b }: { b: AiBot }) {
  if (b.status == null) return <span className="text-subtle">—</span>;
  return <span className={cn("tabular-nums", b.status === 200 ? "text-success" : "text-warning")}>{b.status || "lỗi"}</span>;
}

const BotRow = memo(function BotRow({ b }: { b: AiBot }) {
  return (
    <TableRow>
      <TableCell className="truncate">
        <a href={b.doc} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 font-medium hover:underline">
          <span className="truncate">{b.token}</span>
          <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
        </a>
        <div className="truncate text-xs text-muted-foreground">
          {b.owner} · {b.product}
          <span className="md:hidden"> · {PURPOSE[b.purpose]}</span>
        </div>
      </TableCell>
      <TableCell className="hidden md:table-cell">{PURPOSE[b.purpose]}</TableCell>
      <TableCell>
        <RobotsCell b={b} />
      </TableCell>
      <TableCell className="text-right">
        <HttpCell b={b} />
      </TableCell>
    </TableRow>
  );
});

export function AiView({ ai, rules, sev, onSev, onOpenPage }: { ai: AiReport; rules: Rule[]; sev: string; onSev: (s: string) => void; onOpenPage: (url: string) => void }) {
  const e = ai.eligible;
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-5 rounded-2xl border bg-surface p-5 sm:flex-row sm:items-center">
        <ScoreRing score={ai.score} size={104} label="Điểm tìm kiếm AI" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold">Hiện diện trong câu trả lời AI</h2>
            <p className="text-sm text-muted-foreground">Google AI Overviews, AI Mode, Copilot, ChatGPT search, Perplexity, Claude. Điểm riêng, không tính vào điểm SEO Google.</p>
          </div>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">Làm nguồn AI Overviews / AI Mode</dt>
              <dd className="tabular-nums">
                {e.google}/{e.indexable} trang index được
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Làm nguồn Copilot</dt>
              <dd className="tabular-nums">
                {e.copilot}/{e.indexable} trang
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Trang có data-nosnippet</dt>
              <dd className="tabular-nums">{e.dataNosnippet}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-medium">Bot AI truy cập trang chủ</h3>
        <div className="rounded-xl border">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead>Bot</TableHead>
                <TableHead className="hidden w-32 md:table-cell">Mục đích</TableHead>
                <TableHead className="w-28">robots.txt</TableHead>
                <TableHead className="w-16 text-right">HTTP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ai.bots.map((b) => (
                <BotRow key={b.token} b={b} />
              ))}
            </TableBody>
          </Table>
        </div>
        {ai.robots.contentSignal.length > 0 && <p className="text-sm text-muted-foreground">Content-Signal trong robots.txt: <code className="text-foreground">{ai.robots.contentSignal.join(" | ")}</code></p>}
        <p className="text-xs text-subtle">
          HTTP: tải trang chủ bằng user-agent chính thức của bot (Anthropic không công bố chuỗi user-agent nên không thử). Bot “người dùng hỏi” của OpenAI và Perplexity có thể không theo robots.txt. Chặn bot huấn luyện không ảnh hưởng việc xuất hiện trong câu trả lời AI.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="font-medium">Việc cần làm cho tìm kiếm AI ({rules.length})</h3>
        {rules.length ? <TaskList rules={rules} sev={sev} onSev={onSev} onOpenPage={onOpenPage} /> : <p className="text-sm text-muted-foreground">Không có vấn đề nào.</p>}
      </section>

      <p className="text-xs text-subtle">
        Không chấm llms.txt, “chunking” nội dung hay schema riêng cho AI: Google nói Search không dùng những thứ này; nhà cung cấp khác chưa công bố yêu cầu tương tự. Nền tảng vẫn là SEO thông thường: được crawl, được index, được hiện snippet, nội dung hữu ích.
      </p>
    </div>
  );
}
