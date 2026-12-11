const pad = (n: number) => String(n).padStart(2, "0");

export function formatDateTime(iso: string) {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const formatNumber = (n: number) => new Intl.NumberFormat("vi-VN").format(n);

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${formatNumber(Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export const formatMs = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(".", ",")} s` : `${n} ms`);

export const shortUrl = (u: string) => u.replace(/^https?:\/\//, "");

export type Band = "good" | "fair" | "poor";
export const band = (n: number): Band => (n >= 80 ? "good" : n >= 40 ? "fair" : "poor");
