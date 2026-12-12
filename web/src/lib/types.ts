export type Severity = "error" | "warning" | "info";
export type Rate = "ok" | "edge" | "short" | "long" | "missing";

export type Finding = { url: string; detail: string };

export type Rule = {
  id: string;
  cat: string;
  group: string;
  sev: Severity;
  title: string;
  fix: string;
  doc: string;
  heuristic: boolean;
  impact: number;
  count: number;
  findings: Finding[];
};

export type Group = { id: string; label: string; hint: string; score: number; issues: number; total?: number; passed?: number };

export type Checks = { total: number; passed: number; failed: number; na: number };

export type PassedRule = { id: string; title: string; group: string; sev?: Severity; doc?: string; heuristic?: boolean; na?: boolean };

export type Dist = { n: number; avg: number; median: number; p90: number; min: { url: string; v: number }; max: { url: string; v: number }; top: { url: string; v: number }[] };

export type Perf = { pages: number; ttfb: Dist | null; load: Dist | null; bytes: Dist | null; compressed: number; slow: { over1s: number; over3s: number } };

export type CwvMetric = { v: number; text: string; rating: "good" | "needs-improvement" | "poor" };

export type PsiResult = { strategy: "mobile" | "desktop"; error: string | null; scores: Record<string, number> | null; lab: { lcp?: number; cls?: number; tbt?: number } | null; field: Record<string, CwvMetric> | null; fieldScope: "url" | "origin" | null };

type SerpView = { titleShown: string; titleRate: Rate; descShown: string; descRate: Rate };
type Limit = { fontSize: number; min: number; max: number };

export type Serp = {
  url: string;
  crumbs: string;
  title: string;
  description: string;
  titlePx: number;
  descPx: number;
  limits: Record<"desktop" | "mobile", { title: Limit; description: Limit }>;
  desktop: SerpView;
  mobile: SerpView;
};

export type PageSummary = {
  url: string;
  finalUrl: string;
  status: number;
  error: string | null;
  redirect: number[];
  depth: number | null;
  ttfb: number;
  ms?: number;
  bytes: number;
  encoding: string | null;
  indexable: boolean;
  noindex: boolean;
  canonical: string | null;
  title: string | null;
  description: string | null;
  serp: Serp | null;
  lang: string | null;
  h1: string[];
  headings: { level: number; text: string }[];
  words: number;
  images: { total: number; noAlt: number } | null;
  links: { internal: number; external: number } | null;
  hreflang: { lang: string; href: string }[];
  schema: string[];
  og: { title: string | null; description: string | null; image: string | null } | null;
  resources: { css: number; js: number } | null;
  inlinks?: number;
  ilr?: number | null;
  issues: string[];
};

export type AiBot = {
  token: string;
  owner: string;
  product: string;
  purpose: "search" | "user" | "training";
  robots: boolean;
  allowed: boolean;
  status: number | null;
  ms?: number | null;
  defaultStatus: number | null;
  doc: string;
};

export type AiProvider = {
  id: string;
  name: string;
  status: "ok" | "limited" | "blocked";
  items: { label: string; state: "ok" | "warn" | "bad"; detail: string }[];
  actions: string[];
  doc: string;
};

export type AiContent = {
  pages: number;
  rawWords: number;
  thinRaw: number;
  structured: number;
  withImage: number;
  withVideo: number;
  withSchema: number;
  ttfb: number;
  articles: { total: number; withDate: number; withAuthor: number; age: Record<string, number>; noDate: string[] };
  entity: { type: string; name: string | null; logo: boolean; sameAs: number } | null;
};

export type AiReport = {
  score: number;
  checks?: Checks;
  summary: Record<Severity, number>;
  bots: AiBot[];
  eligible: { indexable: number; google: number; copilot: number; dataNosnippet: number };
  robots: { contentSignal: string[]; aiTraining: string | null };
  providers?: AiProvider[];
  content?: AiContent;
  signals?: { llmsTxt: boolean; markdown: boolean; verify: { google: boolean; bing: boolean } };
  docs: Record<string, string>;
};

export type Stats = {
  pages: { healthy: number; issues: number; broken: number; redirect: number; blocked: number; robotsBlocked: number };
  status: Record<string, number>;
  depth: Record<string, number>;
  inlinks: { label: string; count: number }[];
  schema: { indexable: number; withSchema: number; types: { type: string; count: number }[] };
  assets: { checked: number; broken: number };
  perf?: Perf;
};

export type Report = {
  version: number;
  url: string;
  host: string;
  at: string;
  ms: number;
  options: { maxPages: number; sitemapSample: number; psi: boolean; keyword: string | null };
  pagesCrawled: number;
  pagesIndexable: number;
  sitemapUrls: number;
  score: number;
  checks?: Checks;
  groups: Group[];
  summary: Record<Severity, number>;
  rules: Rule[];
  passed: PassedRule[];
  site: {
    robots: { status: number; sitemaps: string[] };
    sitemaps: { url: string; status: number; kind: string; count: number }[];
    httpsRedirect: { status: number; chain: number[]; finalUrl: string } | null;
    soft404: number;
    favicon: { href: string; status: number; type: string; size: { w?: number; h?: number; svg?: boolean } | null }[];
    canonical: string | null;
  };
  stats?: Stats;
  ai?: AiReport | null;
  psi?: PsiResult[] | null;
  pages: PageSummary[];
};

export type Compare = {
  at: string;
  score: number;
  delta: number;
  rescored?: boolean;
  fixed: { id: string; title: string; sev: Severity }[];
  added: { id: string; title: string; sev: Severity }[];
  changed: { id: string; title: string; from: number; to: number }[];
};

export type HistoryItem = { id: string; host: string; url: string; at: string; score: number; summary: Record<Severity, number>; pages: number; single?: boolean };

export type Progress = { phase: string; message: string; done?: number; total?: number; url?: string };

export type AuditInput = { url: string; mode: "site" | "page"; maxPages: number; psi: boolean; keyword: string; ua: "default" | "googlebot" };
