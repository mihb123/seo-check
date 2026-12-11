import { memo, useEffect, useState } from "react";
import { HistoryIcon, RotateCwIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fetchHistory } from "@/lib/api";
import { band, formatDateTime, shortUrl } from "@/lib/format";
import { navigate } from "@/lib/router";
import type { HistoryItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const SCORE = { good: "text-success", fair: "text-warning", poor: "text-danger" } as const;

const HistoryRow = memo(function HistoryRow({ x }: { x: HistoryItem }) {
  const href = `/r/${encodeURIComponent(x.host)}/${x.id}`;
  return (
    <TableRow className="cursor-pointer" onClick={() => navigate(href)}>
      <TableCell className="max-w-0 truncate font-medium">
        <a href={href} onClick={(e) => e.preventDefault()} className="hover:underline">
          {shortUrl(x.url)}
        </a>
        <div className="text-xs font-normal text-muted-foreground sm:hidden">{formatDateTime(x.at)}</div>
      </TableCell>
      <TableCell className="hidden whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">{formatDateTime(x.at)}</TableCell>
      <TableCell className={cn("text-right font-semibold tabular-nums", SCORE[band(x.score)])}>{x.score}</TableCell>
      <TableCell className="hidden text-right tabular-nums md:table-cell">
        <span className="text-danger">{x.summary.error}</span> / <span className="text-warning">{x.summary.warning}</span> / <span className="text-info">{x.summary.info}</span>
      </TableCell>
      <TableCell className="w-12 text-right">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Kiểm lại ${x.host}`}
          title="Kiểm lại ngay"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/?url=${encodeURIComponent(x.url)}&run=1`);
          }}
        >
          <RotateCwIcon />
        </Button>
      </TableCell>
    </TableRow>
  );
});

export function HistoryList({ host, excludeId, limit = 20 }: { host?: string; excludeId?: string; limit?: number }) {
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    fetchHistory(host, ctrl.signal)
      .then(setItems)
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => ctrl.abort();
  }, [host]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!items)
    return (
      <div className="flex flex-col gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  const rows = items.filter((x) => x.id !== excludeId).slice(0, limit);
  if (!rows.length)
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        <HistoryIcon className="size-5" aria-hidden />
        Chưa có lần kiểm tra nào. Nhập URL ở trên để bắt đầu.
      </div>
    );
  return (
    <div className="rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Website</TableHead>
            <TableHead className="hidden sm:table-cell">Thời điểm</TableHead>
            <TableHead className="text-right">Điểm</TableHead>
            <TableHead className="hidden text-right md:table-cell">Lỗi / Cảnh báo / Gợi ý</TableHead>
            <TableHead className="w-12">
              <span className="sr-only">Kiểm lại</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((x) => (
            <HistoryRow key={`${x.host}/${x.id}`} x={x} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
