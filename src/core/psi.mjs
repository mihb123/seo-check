import { timeoutSignal } from "./http.mjs";

const API = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
const CWV = "https://developers.google.com/search/docs/appearance/core-web-vitals";

const FIELD = [
  ["LARGEST_CONTENTFUL_PAINT_MS", "LCP", 2500, 4000, (v) => `${(v / 1000).toFixed(1)}s`],
  ["INTERACTION_TO_NEXT_PAINT", "INP", 200, 500, (v) => `${v}ms`],
  ["CUMULATIVE_LAYOUT_SHIFT_SCORE", "CLS", 10, 25, (v) => (v / 100).toFixed(2)],
];

export async function runPsi(url, { key = process.env.PAGESPEED_API_KEY, strategies = ["mobile", "desktop"], signal } = {}) {
  const out = [];
  for (const strategy of strategies) {
    const q = new URLSearchParams({ url, strategy });
    for (const c of ["performance", "seo", "accessibility", "best-practices"]) q.append("category", c);
    if (key) q.set("key", key);
    try {
      const res = await fetch(`${API}?${q}`, { signal: timeoutSignal(120000, signal) });
      const j = await res.json();
      if (!res.ok) {
        out.push({ strategy, error: j.error?.message ?? `HTTP ${res.status}` });
        continue;
      }
      const lh = j.lighthouseResult;
      const audits = lh.audits;
      const scores = Object.fromEntries(Object.entries(lh.categories).map(([k, v]) => [k, Math.round((v.score ?? 0) * 100)]));
      const lab = { lcp: audits["largest-contentful-paint"]?.numericValue, cls: audits["cumulative-layout-shift"]?.numericValue, tbt: audits["total-blocking-time"]?.numericValue };
      const field = (le) =>
        le?.metrics
          ? Object.fromEntries(FIELD.filter(([k]) => le.metrics[k]).map(([k, name, good, poor, fmt]) => {
              const v = le.metrics[k].percentile;
              return [name, { v, text: fmt(v), rating: v <= good ? "good" : v <= poor ? "needs-improvement" : "poor" }];
            }))
          : null;
      const seoFails = lh.categories.seo.auditRefs
        .map((r) => audits[r.id])
        .filter((a) => a && a.score !== null && a.score < 1 && a.scoreDisplayMode !== "notApplicable" && a.scoreDisplayMode !== "manual")
        .map((a) => a.title);
      out.push({ strategy, scores, lab, field: field(j.loadingExperience), origin: field(j.originLoadingExperience), seoFails });
    } catch (e) {
      signal?.throwIfAborted();
      out.push({ strategy, error: e.message });
    }
  }
  return out;
}

export function psiRules(url, psi) {
  const rules = [];
  const mk = (id, sev, title, fix, findings, doc = CWV) => rules.push({ id, cat: "performance", sev, title, fix, doc, findings });
  const field = [];
  const lab = [];
  const seo = [];
  const errs = [];
  for (const r of psi) {
    if (r.error) {
      errs.push({ url, detail: `${r.strategy}: ${r.error}` });
      continue;
    }
    const f = r.field ?? r.origin;
    if (f) {
      const bad = Object.entries(f).filter(([, m]) => m.rating !== "good");
      if (bad.length) field.push({ url, detail: `${r.strategy}${r.field ? "" : " (cả origin)"}: ${bad.map(([k, m]) => `${k} ${m.text} (${m.rating === "poor" ? "kém" : "cần cải thiện"})`).join(", ")}` });
    }
    const l = [];
    if (r.lab.lcp > 2500) l.push(`LCP ${(r.lab.lcp / 1000).toFixed(1)}s`);
    if (r.lab.cls > 0.1) l.push(`CLS ${r.lab.cls.toFixed(2)}`);
    if (r.lab.tbt > 200) l.push(`TBT ${Math.round(r.lab.tbt)}ms`);
    if (l.length || r.scores.performance < 90) lab.push({ url, detail: `${r.strategy}: performance ${r.scores.performance}${l.length ? `, ${l.join(", ")}` : ""}` });
    for (const t of r.seoFails) seo.push({ url, detail: `${r.strategy}: ${t}` });
  }
  mk("cwv-field", "warning", "Core Web Vitals thực tế (CrUX p75) chưa đạt", "Ngưỡng tốt: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1. Đây là phần trải nghiệm trang Google dùng trực tiếp khi xếp hạng.", field);
  mk("cwv-lab", "info", "Đo lab (Lighthouse) chậm", "Số lab chỉ để chẩn đoán; Google xếp hạng theo dữ liệu thực tế (CrUX). Ưu tiên giảm LCP (ảnh/HTML đầu trang), TBT (JS).", lab);
  mk("lighthouse-seo", "info", "Lighthouse SEO audit chưa đạt", "Xem chi tiết trong PageSpeed Insights.", seo, "https://developer.chrome.com/docs/lighthouse/seo");
  if (errs.length) mk("psi-error", "info", "Không gọi được PageSpeed Insights", "Đặt PAGESPEED_API_KEY hoặc thử lại sau (quota không key rất thấp).", errs, "https://developers.google.com/speed/docs/insights/v5/get-started");
  return rules;
}
