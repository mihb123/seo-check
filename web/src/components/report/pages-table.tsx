import { memo, useEffect, useMemo, useState } from "react";
import { ArrowUpDownIcon, ChevronLeftIcon, ChevronRightIcon, SearchIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBytes, formatMs, shortUrl } from "@/lib/format";
import { useQueryState } from "@/lib/router";
import type { PageSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

type Key = "url" | "status" | "issues" | "ilr" | "words" | "ttfb" | "bytes";
const COLS: { key: Key; label: string; className?: string }[] = [
  { key: "url", label: "Trang" },
  { key: "status", label: "HTTP", className: "w-20" },
  { key: "issues", label: "Vấn đề", className: "w-24 text-right" },
  { key: "ilr", label: "Link Rank", className: "hidden w-28 text-right sm:table-cell" },
  { key: "words", label: "Số từ", className: "hidden w-20 text-right lg:table-cell" },
  { key: "ttfb", label: "Phản hồi", className: "hidden w-24 text-right md:table-cell" },
  { key: "bytes", label: "Dung lượng", className: "hidden w-28 text-right lg:table-cell" },
];
const SIZES = [
  { value: "25", label: "25 / trang" },
  { value: "50", label: "50 / trang" },
  { value: "100", label: "100 / trang" },
];

const value = (p: PageSummary, k: Key) => (k === "url" ? p.url : k === "issues" ? p.issues.length : k === "ilr" ? (p.ilr ?? 0) : p[k]);

function StatusCell({ p }: { p: PageSummary }) {
  const color = p.status >= 400 || p.status === 0 ? "text-danger" : p.redirect.length ? "text-warning" : "text-success";
  return <span className={cn("tabular-nums", color)}>{p.redirect.length ? `${p.redirect[0]}→${p.status}` : p.status || "lỗi"}</span>;
}

const PageRow = memo(function PageRow({ p, onOpen }: { p: PageSummary; onOpen: (url: string) => void }) {
  return (
    <TableRow className="cursor-pointer" onClick={() => onOpen(p.url)}>
      <TableCell className="truncate">
        <div className="truncate font-medium" title={p.url}>
          {shortUrl(p.url)}
        </div>
        <div className="truncate text-xs text-muted-foreground">{p.title || (p.status === 200 ? "(không có title)" : p.error ?? "")}</div>
      </TableCell>
      <TableCell>
        <StatusCell p={p} />
      </TableCell>
      <TableCell className={cn("text-right tabular-nums", p.issues.length ? "text-warning" : "text-muted-foreground")}>{p.issues.length}</TableCell>
      <TableCell className="hidden text-right tabular-nums sm:table-cell" title={p.inlinks != null ? `${p.inlinks} trang trỏ link vào` : undefined}>
        {p.ilr ?? "—"}
      </TableCell>
      <TableCell className="hidden text-right tabular-nums lg:table-cell">{p.words}</TableCell>
      <TableCell className={cn("hidden text-right tabular-nums md:table-cell", p.ttfb > 800 && "text-warning")}>{formatMs(p.ttfb)}</TableCell>
      <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatBytes(p.bytes)}</TableCell>
    </TableRow>
  );
});

export function PagesTable({ pages, onOpen }: { pages: PageSummary[]; onOpen: (url: string) => void }) {
  const [q, setQ] = useQueryState("q", "");
  const [query, setQuery] = useState(q);
  const [sort, setSort] = useQueryState("sort", "issues-desc");
  const [size, setSize] = useQueryState("size", "25");
  const [page, setPage] = useQueryState("p", "1");
  const [filter, setFilter] = useQueryState("show", "all");

  useEffect(() => {
    const t = setTimeout(() => {
      if (query !== q) {
        setQ(query);
        setPage("1");
      }
    }, 500);
    return () => clearTimeout(t);
  }, [query, q, setQ, setPage]);

  const [key, dir] = sort.split("-") as [Key, "asc" | "desc"];
  const rows = useMemo(() => {
    const needle = q.toLowerCase();
    const list = pages.filter((p) => {
      if (filter === "issues" && !p.issues.length) return false;
      if (filter === "noindex" && p.indexable) return false;
      if (filter === "error" && p.status === 200 && !p.redirect.length) return false;
      return !needle || p.url.toLowerCase().includes(needle) || (p.title ?? "").toLowerCase().includes(needle);
    });
    return list.sort((a, b) => {
      const x = value(a, key);
      const y = value(b, key);
      const c = typeof x === "string" ? x.localeCompare(String(y)) : Number(x) - Number(y);
      return dir === "asc" ? c : -c;
    });
  }, [pages, q, filter, key, dir]);

  const perPage = Number(size);
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(pageCount, Math.max(1, Number(page) || 1));
  // fe-check-ignore server-pagination -- báo cáo đã chứa toàn bộ trang (≤ 500) trong một JSON, không có API phân trang
  const slice = rows.slice((current - 1) * perPage, current * perPage);
  const toggle = (k: Key) => setSort(`${k}-${key === k && dir === "desc" ? "asc" : "desc"}`);

  const FILTERS = [
    { value: "all", label: `Tất cả (${pages.length})` },
    { value: "issues", label: `Có vấn đề (${pages.filter((p) => p.issues.length).length})` },
    { value: "noindex", label: `Không index được (${pages.filter((p) => !p.indexable).length})` },
    { value: "error", label: `Lỗi / redirect (${pages.filter((p) => p.status !== 200 || p.redirect.length).length})` },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Tìm theo URL hoặc title" placeholder="Tìm URL hoặc title" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-8 text-base md:text-sm" />
        </div>
        <Select items={FILTERS} value={filter} onValueChange={(v) => (setFilter(String(v)), setPage("1"))}>
          <SelectTrigger aria-label="Lọc trang" className="min-w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="rounded-xl border">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow>
              {COLS.map((c) => (
                <TableHead key={c.key} className={c.className}>
                  <button type="button" onClick={() => toggle(c.key)} className={cn("inline-flex items-center gap-1 hover:text-foreground", key === c.key && "text-foreground")}>
                    {c.label}
                    <ArrowUpDownIcon className="size-3" aria-hidden />
                  </button>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {slice.map((p) => (
              <PageRow key={p.url} p={p} onOpen={onOpen} />
            ))}
            {!slice.length && (
              <TableRow>
                <TableCell colSpan={COLS.length} className="py-8 text-center text-muted-foreground">
                  Không có trang nào khớp.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {rows.length > 25 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground tabular-nums">
            {(current - 1) * perPage + 1}–{Math.min(rows.length, current * perPage)} / {rows.length}
          </span>
          <div className="flex items-center gap-2">
            <Select items={SIZES} value={size} onValueChange={(v) => (setSize(String(v)), setPage("1"))}>
              <SelectTrigger aria-label="Số dòng mỗi trang" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SIZES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {pageCount > 1 && (
              <>
                <Button type="button" variant="outline" size="icon-sm" aria-label="Trang trước" disabled={current <= 1} onClick={() => setPage(String(current - 1))}>
                  <ChevronLeftIcon />
                </Button>
                <span className="tabular-nums">
                  {current}/{pageCount}
                </span>
                <Button type="button" variant="outline" size="icon-sm" aria-label="Trang sau" disabled={current >= pageCount} onClick={() => setPage(String(current + 1))}>
                  <ChevronRightIcon />
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
