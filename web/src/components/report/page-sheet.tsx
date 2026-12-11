import { ExternalLinkIcon } from "@/components/icons";
import { SerpPreview } from "@/components/serp-preview";
import { SeverityBadge } from "@/components/severity";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatBytes, formatMs, shortUrl } from "@/lib/format";
import type { PageSummary, Rule } from "@/lib/types";
import { cn } from "@/lib/utils";

function Stat({ label, value, warn }: { label: string; value: React.ReactNode; warn?: boolean }) {
  return (
    <div className="flex flex-col rounded-lg border px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn("font-medium tabular-nums", warn && "text-warning")}>{value}</span>
    </div>
  );
}

export function PageSheet({ page, rules, onClose }: { page: PageSummary | null; rules: Map<string, Rule>; onClose: () => void }) {
  return (
    <Sheet open={!!page} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-2xl">
        {page && (
          <>
            <SheetHeader className="pr-10">
              <SheetTitle className="break-all">{shortUrl(page.url)}</SheetTitle>
              <SheetDescription>
                <a href={page.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                  Mở trang
                  <ExternalLinkIcon className="size-3" aria-hidden />
                </a>
                {" · "}
                {page.indexable ? <span className="text-success">index được</span> : <span className="text-warning">{page.noindex ? "noindex" : page.canonical ? "canonical trỏ trang khác" : "không index được"}</span>}
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 px-4 pb-8">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label="HTTP" value={page.redirect.length ? `${page.redirect.join("→")} → ${page.status}` : page.status || page.error} warn={page.status !== 200 || page.redirect.length > 0} />
                <Stat label="Phản hồi" value={formatMs(page.ttfb)} warn={page.ttfb > 800} />
                <Stat label="Dung lượng" value={`${formatBytes(page.bytes)}${page.encoding ? ` · ${page.encoding}` : ""}`} warn={!page.encoding && page.bytes > 4096} />
                <Stat label="Số từ" value={page.words} />
                {page.images && <Stat label="Ảnh / thiếu alt" value={`${page.images.total} / ${page.images.noAlt}`} warn={page.images.noAlt > 0} />}
                {page.links && <Stat label="Link nội bộ / ngoài" value={`${page.links.internal} / ${page.links.external}`} warn={page.links.internal === 0} />}
                {page.resources && <Stat label="File CSS / JS" value={`${page.resources.css} / ${page.resources.js}`} />}
                <Stat label="Độ sâu click" value={page.depth ?? "—"} />
                {page.ilr != null && <Stat label="Trang trỏ link vào" value={page.inlinks ?? 0} warn={page.indexable && !page.inlinks} />}
                {page.ilr != null && <Stat label="Internal Link Rank" value={`${page.ilr}/100`} />}
              </div>

              {page.serp && <SerpPreview serp={page.serp} />}

              {page.issues.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">Vấn đề trên trang này</h3>
                  <ul className="flex flex-col gap-2">
                    {page.issues.map((id) => {
                      const r = rules.get(id);
                      if (!r) return null;
                      const detail = r.findings.find((f) => f.url === page.url)?.detail;
                      return (
                        <li key={id} className="flex flex-col gap-1 rounded-lg border p-3 text-sm">
                          <div className="flex items-start gap-2">
                            <SeverityBadge sev={r.sev} />
                            <span className="font-medium">{r.title}</span>
                          </div>
                          {detail && <span className="break-words text-muted-foreground">{detail}</span>}
                          <span className="text-muted-foreground">{r.fix}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              <section className="flex flex-col gap-2 text-sm">
                <h3 className="font-medium">Thẻ meta</h3>
                <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5">
                  <dt className="text-muted-foreground">Canonical</dt>
                  <dd className="break-all">{page.canonical ?? "—"}</dd>
                  <dt className="text-muted-foreground">lang</dt>
                  <dd>{page.lang ?? "—"}</dd>
                  <dt className="text-muted-foreground">hreflang</dt>
                  <dd>{page.hreflang.length ? page.hreflang.map((h) => h.lang).join(", ") : "—"}</dd>
                  <dt className="text-muted-foreground">Structured data</dt>
                  <dd>{page.schema.length ? page.schema.join(", ") : "—"}</dd>
                  <dt className="text-muted-foreground">og:image</dt>
                  <dd className="break-all">{page.og?.image ?? "—"}</dd>
                </dl>
              </section>

              {page.headings.length > 0 && (
                <section className="flex flex-col gap-2 text-sm">
                  <h3 className="font-medium">Cấu trúc heading</h3>
                  <ul className="flex flex-col gap-1 rounded-lg border p-3">
                    {page.headings.map((h, i) => (
                      <li key={i} className="flex gap-2" style={{ paddingLeft: `${(h.level - 1) * 1}rem` }}>
                        <span className="w-6 shrink-0 text-xs text-subtle">H{h.level}</span>
                        <span className={cn("min-w-0 break-words", !h.text && "italic text-danger")}>{h.text || "(rỗng)"}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
