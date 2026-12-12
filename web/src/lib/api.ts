import type { AuditInput, Compare, HistoryItem, Progress, Report } from "./types";

export type AuditResult = { id: string; report: Report; compare: Compare | null };

export async function runAudit(input: AuditInput, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<AuditResult> {
  const res = await fetch("/api/audit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input), signal });
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `Lỗi máy chủ (HTTP ${res.status})`);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let nl = buf.indexOf("\n");
    while (nl >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      nl = buf.indexOf("\n");
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.type === "progress") onProgress(msg);
      if (msg.type === "error") throw new Error(msg.error);
      if (msg.type === "report") return { id: msg.id, report: msg.report, compare: msg.compare };
    }
  }
  throw new Error("Kết nối bị ngắt trước khi có kết quả");
}

export async function fetchHistory(host?: string, signal?: AbortSignal): Promise<HistoryItem[]> {
  const res = await fetch(`/api/history${host ? `?host=${encodeURIComponent(host)}` : ""}`, { signal });
  if (!res.ok) throw new Error(`Không tải được lịch sử (HTTP ${res.status})`);
  return res.json();
}

export async function fetchReport(host: string, id: string, signal?: AbortSignal): Promise<AuditResult> {
  const res = await fetch(`/api/history/${encodeURIComponent(host)}/${encodeURIComponent(id)}`, { signal });
  if (!res.ok) throw new Error(res.status === 404 ? "Không tìm thấy báo cáo" : `Không tải được báo cáo (HTTP ${res.status})`);
  return res.json();
}

export const recheckPath = (url: string, single?: boolean) => `/?url=${encodeURIComponent(url)}${single ? "&mode=page" : ""}&run=1`;

export const markdownUrl = (host: string, id: string) => `/api/history/${encodeURIComponent(host)}/${encodeURIComponent(id)}.md`;
