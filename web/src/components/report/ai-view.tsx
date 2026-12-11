import { memo } from "react";
import { AlertTriangleIcon, CheckCircle2Icon, CircleXIcon, ExternalLinkIcon } from "@/components/icons";
import { ScoreRing } from "@/components/score-ring";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AiBot, AiContent, AiProvider, AiReport, Rule } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TaskList } from "./task-list";

const PURPOSE: Record<AiBot["purpose"], string> = { search: "Tìm kiếm", user: "Người dùng hỏi", training: "Huấn luyện" };
const STATUS: Record<AiProvider["status"], { label: string; cls: string }> = {
  ok: { label: "Sẵn sàng", cls: "bg-success-soft text-success" },
  limited: { label: "Hạn chế", cls: "bg-warning-soft text-warning" },
  blocked: { label: "Bị chặn", cls: "bg-danger-soft text-danger" },
};

function StateIcon({ state }: { state: "ok" | "warn" | "bad" }) {
  if (state === "ok") return <CheckCircle2Icon className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />;
  if (state === "warn") return <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />;
  return <CircleXIcon className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden />;
}

const ProviderCard = memo(function ProviderCard({ p }: { p: AiProvider }) {
  const st = STATUS[p.status];
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <a href={p.doc} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium hover:underline">
          {p.name}
          <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
        </a>
        <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-xs", st.cls)}>{st.label}</span>
      </div>
      <ul className="flex flex-col gap-1.5 text-sm">
        {p.items.map((i) => (
          <li key={i.label} className="flex items-start gap-2">
            <StateIcon state={i.state} />
            <span className="min-w-0">
              <span>{i.label}</span>
              <span className="block text-xs text-muted-foreground">{i.detail}</span>
            </span>
          </li>
        ))}
      </ul>
      {p.actions.length > 0 && (
        <ul className="flex flex-col gap-1 border-t pt-3 text-xs text-muted-foreground">
          {p.actions.map((a) => (
            <li key={a} className="break-words">
              <span className="font-medium text-success">→ </span>
              {a}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});

function RobotsCell({ b }: { b: AiBot }) {
  const bad = !b.allowed && b.purpose === "search";
  return (
    <span className={cn("inline-flex items-center gap-1", b.allowed ? "text-success" : bad ? "text-danger" : b.purpose === "user" ? "text-warning" : "text-muted-foreground")} title={b.robots ? undefined : "Bot do người dùng kích hoạt, có thể bỏ qua robots.txt"}>
      {b.allowed ? <CheckCircle2Icon className="size-3.5" aria-hidden /> : <CircleXIcon className="size-3.5" aria-hidden />}
      {b.allowed ? "Cho phép" : "Chặn"}
      {!b.robots && <span className="text-subtle">*</span>}
    </span>
  );
}

const BotRow = memo(function BotRow({ b }: { b: AiBot }) {
  const blocked = b.status != null && b.defaultStatus === 200 && (b.status >= 400 || b.status === 0);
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
        {b.status == null ? <span className="text-subtle">—</span> : <span className={cn("tabular-nums", blocked ? "text-warning" : b.status === 200 ? "text-success" : "text-warning")} title={b.ms ? `${b.ms} ms` : undefined}>{b.status || "lỗi"}</span>}
      </TableCell>
    </TableRow>
  );
});

function Metric({ label, value, hint, warn }: { label: string; value: string | number; hint?: string; warn?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("text-lg font-semibold tabular-nums", warn && "text-warning")}>{value}</span>
      {hint && <span className="text-xs text-subtle">{hint}</span>}
    </div>
  );
}

function ContentBlock({ c }: { c: AiContent }) {
  const pct = (n: number) => (c.pages ? `${Math.round((n / c.pages) * 100)}%` : "—");
  const a = c.articles;
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="font-medium">Nội dung sẵn sàng cho AI</h3>
        <p className="text-xs text-muted-foreground">Trên {c.pages} trang index được. Nguồn: hướng dẫn AI của Google (nội dung đọc được, cấu trúc rõ, cập nhật, ảnh/video, tác giả rõ ràng).</p>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Metric label="Chữ trong HTML gốc (trung vị)" value={`${c.rawWords} từ`} hint={`${c.thinRaw} trang < 100 từ`} warn={c.thinRaw > c.pages / 2} />
        <Metric label="Có H1 và H2" value={pct(c.structured)} hint={`${c.structured}/${c.pages} trang`} />
        <Metric label="Có ảnh kèm alt" value={pct(c.withImage)} hint={`video: ${c.withVideo} trang`} />
        <Metric label="Phản hồi máy chủ" value={`${c.ttfb} ms`} hint="TTFB trung vị" warn={c.ttfb > 800} />
        <Metric label="Bài viết có ngày" value={a.total ? `${a.withDate}/${a.total}` : "—"} hint={a.total ? `${a.age["≤ 3 tháng"]} bài cập nhật ≤ 3 tháng` : "không thấy bài viết"} warn={a.total > 0 && a.withDate < a.total} />
        <Metric label="Bài viết có tác giả" value={a.total ? `${a.withAuthor}/${a.total}` : "—"} warn={a.total > 0 && a.withAuthor < a.total} />
        <Metric label="Tổ chức (trang chủ)" value={c.entity ? (c.entity.name ?? c.entity.type) : "Chưa có"} hint={c.entity ? `${c.entity.logo ? "có logo" : "thiếu logo"} · sameAs ${c.entity.sameAs}` : "Organization JSON-LD"} warn={!c.entity || !c.entity.sameAs} />
        <Metric label="Có structured data" value={pct(c.withSchema)} hint="Google: không bắt buộc cho AI" />
      </div>
      {a.total > 0 && (
        <p className="text-xs text-muted-foreground">
          Tuổi bài viết:{" "}
          {Object.entries(a.age)
            .map(([k, v]) => `${k}: ${v}`)
            .join(" · ")}
        </p>
      )}
    </section>
  );
}

export function AiView({ ai, rules, sev, onSev, onOpenPage }: { ai: AiReport; rules: Rule[]; sev: string; onSev: (s: string) => void; onOpenPage: (url: string) => void }) {
  const e = ai.eligible;
  const providers = ai.providers ?? [];
  const ready = providers.filter((p) => p.status === "ok").length;
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-5 rounded-2xl border bg-surface p-5 sm:flex-row sm:items-center">
        <ScoreRing score={ai.score} size={104} label="Điểm tìm kiếm AI" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold">Hiện diện trong câu trả lời AI</h2>
            <p className="text-sm text-muted-foreground">Điểm riêng, không tính vào điểm SEO Google. Chỉ dựa trên tài liệu chính thức của Google, OpenAI, Perplexity, Anthropic, Microsoft.</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Nền tảng sẵn sàng</dt>
              <dd className="tabular-nums">
                {ready}/{providers.length}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Nguồn AI Overviews / AI Mode</dt>
              <dd className="tabular-nums">
                {e.google}/{e.indexable} trang
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Nguồn Copilot</dt>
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

      {providers.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {providers.map((p) => (
            <ProviderCard key={p.id} p={p} />
          ))}
        </div>
      )}

      <section className="flex flex-col gap-2">
        <h3 className="font-medium">Việc cần làm cho tìm kiếm AI ({rules.length})</h3>
        {rules.length ? <TaskList rules={rules} sev={sev} onSev={onSev} onOpenPage={onOpenPage} /> : <p className="text-sm text-muted-foreground">Không có vấn đề nào.</p>}
      </section>

      {ai.content && <ContentBlock c={ai.content} />}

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
        <p className="text-xs text-subtle">
          * ChatGPT-User và Perplexity-User chạy khi người dùng hỏi hoặc dán link; OpenAI và Perplexity nói robots.txt có thể không áp dụng, nên kiểm soát thật nằm ở WAF (cột HTTP). HTTP: tải trang chủ bằng user-agent chính thức của bot; Anthropic không công bố user-agent nên không thử. Chặn bot huấn luyện không ảnh hưởng việc xuất hiện trong câu trả lời AI.
        </p>
      </section>

      <section className="flex flex-col gap-2 text-sm">
        <h3 className="font-medium">Tín hiệu khác (không chấm điểm)</h3>
        <ul className="grid gap-1 text-muted-foreground sm:grid-cols-2">
          {ai.robots.contentSignal.length > 0 && (
            <li>
              Content-Signal (Cloudflare): <code className="text-foreground">{ai.robots.contentSignal.join(" | ")}</code>
            </li>
          )}
          {ai.robots.aiTraining && <li>robots.txt __usage_ai-training: {ai.robots.aiTraining}</li>}
          {ai.signals && (
            <>
              <li>llms.txt: {ai.signals.llmsTxt ? "có" : "không"} — Google nói Search không dùng</li>
              <li>Bản Markdown (Accept: text/markdown): {ai.signals.markdown ? "có" : "không"} — chưa nhà cung cấp nào yêu cầu</li>
              <li>Meta xác minh Search Console: {ai.signals.verify.google ? "có" : "không thấy (có thể xác minh bằng DNS)"}</li>
              <li>Meta xác minh Bing Webmaster Tools: {ai.signals.verify.bing ? "có" : "không thấy (có thể xác minh bằng DNS)"}</li>
            </>
          )}
        </ul>
        <p className="text-xs text-subtle">Số lần được AI trích dẫn (citation) không đo được bằng crawl: xem Search Console → Generative AI performance cho Google; các nền tảng khác cần công cụ truy vấn AI.</p>
      </section>
    </div>
  );
}
