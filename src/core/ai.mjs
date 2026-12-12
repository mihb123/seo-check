import { createClient, timeoutSignal, UA } from "./http.mjs";
import { robotsDirectives } from "./crawl.mjs";
import { walk } from "./rules/schema.mjs";
import { isAllowed } from "./robots.mjs";

export const AI_DOC = {
  google: "https://developers.google.com/search/docs/fundamentals/ai-optimization-guide",
  googleControls: "https://developers.google.com/search/docs/fundamentals/gen-ai-controls",
  googleExtended: "https://developers.google.com/crawling/docs/google-extended",
  openai: "https://developers.openai.com/api/docs/bots",
  perplexity: "https://docs.perplexity.ai/docs/resources/perplexity-crawlers",
  anthropic: "https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler",
  bingMeta: "https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240",
  bingAiPref: "https://www.bing.com/webmasters/help/new-ai-preferences-2t1cc16d",
  googleSearchGenAi: "https://support.google.com/webmasters/answer/16908024",
  openaiUserIps: "https://openai.com/chatgpt-user.json",
  openaiSearchIps: "https://openai.com/searchbot.json",
  perplexityIps: "https://www.perplexity.ai/perplexitybot.json",
  perplexityUserIps: "https://www.perplexity.ai/perplexity-user.json",
  publicationDates: "https://developers.google.com/search/docs/appearance/publication-dates",
  helpful: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
  organization: "https://developers.google.com/search/docs/appearance/structured-data/organization",
};

export const AI_BOTS = [
  { token: "Googlebot", owner: "Google", product: "Google Search, AI Overviews, AI Mode", purpose: "search", robots: true, ua: UA.googlebot, doc: AI_DOC.googleControls },
  { token: "Bingbot", owner: "Microsoft", product: "Bing, Copilot", purpose: "search", robots: true, ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36", doc: AI_DOC.bingMeta },
  { token: "OAI-SearchBot", owner: "OpenAI", product: "ChatGPT search", purpose: "search", robots: true, ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot", doc: AI_DOC.openai },
  { token: "ChatGPT-User", owner: "OpenAI", product: "ChatGPT khi người dùng hỏi", purpose: "user", robots: false, ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot", doc: AI_DOC.openai },
  { token: "PerplexityBot", owner: "Perplexity", product: "Perplexity search", purpose: "search", robots: true, ua: "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)", doc: AI_DOC.perplexity },
  { token: "Perplexity-User", owner: "Perplexity", product: "Perplexity khi người dùng hỏi", purpose: "user", robots: false, ua: "Mozilla/5.0 (compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)", doc: AI_DOC.perplexity },
  { token: "Claude-SearchBot", owner: "Anthropic", product: "Claude search", purpose: "search", robots: true, ua: null, doc: AI_DOC.anthropic },
  { token: "Claude-User", owner: "Anthropic", product: "Claude chat khi người dùng hỏi", purpose: "user", robots: true, ua: null, doc: AI_DOC.anthropic },
  { token: "Google-Extended", owner: "Google", product: "Huấn luyện Gemini, grounding ngoài Search", purpose: "training", robots: true, ua: null, doc: AI_DOC.googleExtended },
  { token: "GPTBot", owner: "OpenAI", product: "Huấn luyện mô hình OpenAI", purpose: "training", robots: true, ua: null, doc: AI_DOC.openai },
  { token: "ClaudeBot", owner: "Anthropic", product: "Huấn luyện mô hình Anthropic", purpose: "training", robots: true, ua: null, doc: AI_DOC.anthropic },
];

export async function probeBots(start, robots, defaultStatus, signal) {
  return Promise.all(
    AI_BOTS.map(async (b) => {
      const allowed = robots ? isAllowed(robots, start, b.token) : true;
      let status = null;
      let ms = null;
      if (b.ua && b.purpose !== "training") {
        const r = await createClient({ ua: b.ua, concurrency: 1, timeout: 15000, signal }).get(start);
        status = r.status;
        ms = r.ttfb || null;
      }
      return { ...b, ua: undefined, allowed, status, ms, defaultStatus };
    }),
  );
}

export function robotsAiSignals(body) {
  if (!body) return { contentSignal: [], aiTraining: null };
  const lines = body.split(/\r?\n/).map((l) => l.replace(/#.*/, "").trim());
  const contentSignal = lines.filter((l) => /^content-signal\s*:/i.test(l)).map((l) => l.replace(/^content-signal\s*:\s*/i, ""));
  let inTraining = false;
  let aiTraining = null;
  for (const l of lines) {
    if (/^user-agent\s*:/i.test(l)) inTraining = /:\s*__usage_ai-training\s*$/i.test(l);
    else if (inTraining && /^disallow\s*:\s*\/\s*$/i.test(l)) aiTraining = "disallow";
    else if (inTraining && /^allow\s*:\s*\/\s*$/i.test(l) && !aiTraining) aiTraining = "allow";
  }
  return { contentSignal, aiTraining };
}

export const bingDirectives = (page) => robotsDirectives(page, "bingbot");

const isBlocked = (b) => b?.status != null && b.defaultStatus === 200 && (b.status >= 400 || b.status === 0);
export const snippetBlocked = (p) => robotsDirectives(p).some((d) => d === "nosnippet" || /^max-snippet\s*:\s*0$/.test(d));
export function copilotBlocked(p) {
  const d = bingDirectives(p);
  return d.includes("noindex") || d.some((x) => /^ai-grounding\s*:\s*disallow$/.test(x)) || (d.includes("noarchive") && !d.includes("nocache"));
}

function coverage(ctx, token) {
  const robots = ctx.robots.parsed;
  const total = ctx.indexable.length;
  const ok = robots ? ctx.indexable.filter((p) => isAllowed(robots, p.url, token)).length : total;
  return { ok, total };
}

function botItems(ctx, b, { search }) {
  const items = [];
  if (b.robots) {
    const cov = coverage(ctx, b.token);
    const state = !b.allowed ? (search ? "bad" : "warn") : cov.ok < cov.total ? "warn" : "ok";
    items.push({ label: `robots.txt cho ${b.token}`, state, detail: !b.allowed ? "chặn trang bắt đầu" : `crawl được ${cov.ok}/${cov.total} trang index được` });
  } else {
    const note = b.allowed ? "cho phép (bot do người dùng kích hoạt, có thể bỏ qua robots.txt)" : "chặn, nhưng bot do người dùng kích hoạt có thể bỏ qua robots.txt";
    items.push({ label: `robots.txt cho ${b.token}`, state: b.allowed ? "ok" : "warn", detail: note });
  }
  if (b.status != null) items.push({ label: `${b.token} tải trang chủ`, state: isBlocked(b) ? "warn" : b.status === 200 ? "ok" : "warn", detail: `HTTP ${b.status || "lỗi kết nối"}${b.ms ? ` · ${b.ms} ms` : ""}` });
  return items;
}

const statusOf = (items) => (items.some((i) => i.state === "bad") ? "blocked" : items.some((i) => i.state === "warn") ? "limited" : "ok");

export function aiProviders(ctx) {
  const by = (t) => ctx.aiBots.find((b) => b.token === t);
  const total = ctx.indexable.length;
  const googleOk = ctx.indexable.filter((p) => !snippetBlocked(p)).length;
  const copilotOk = ctx.indexable.filter((p) => !copilotBlocked(p)).length;
  const out = [];

  const g = [...botItems(ctx, by("Googlebot"), { search: true }), { label: "Trang đủ điều kiện (index được, cho hiện snippet)", state: googleOk < total ? "warn" : "ok", detail: `${googleOk}/${total} trang` }];
  out.push({ id: "google", name: "Google AI Overviews / AI Mode", items: g, status: statusOf(g), doc: AI_DOC.google, actions: [
    ...(googleOk < total ? ["Bỏ nosnippet / max-snippet:0 ở trang muốn làm nguồn; giấu từng đoạn bằng data-nosnippet."] : []),
    "Kiểm Search Console → Cài đặt → Search generative AI control: site phải được bật (không kiểm được từ bên ngoài).",
    "Theo dõi báo cáo Generative AI performance và Insights trong Search Console.",
  ] });

  const ext = by("Google-Extended");
  const gm = [...botItems(ctx, by("Googlebot"), { search: true }), { label: "robots.txt cho Google-Extended", state: ext?.allowed ? "ok" : "warn", detail: ext?.allowed ? "cho phép" : "chặn: Gemini app không dùng nội dung để grounding và huấn luyện" }];
  out.push({ id: "gemini", name: "Gemini app", items: gm, status: statusOf(gm), doc: AI_DOC.googleControls, actions: ext?.allowed ? [] : ["Nếu muốn nội dung được Gemini app trích dẫn: gỡ Disallow cho Google-Extended (không ảnh hưởng Google Search, AI Overviews)."] });

  const oai = by("OAI-SearchBot");
  const cu = by("ChatGPT-User");
  const c = [...botItems(ctx, oai, { search: true }), ...botItems(ctx, cu, { search: false })];
  out.push({ id: "chatgpt", name: "ChatGPT", items: c, status: statusOf(c), doc: AI_DOC.openai, actions: [
    ...(!oai?.allowed ? ["Cho phép OAI-SearchBot trong robots.txt; site chặn bot này không hiện trong câu trả lời ChatGPT search (chỉ còn link điều hướng)."] : []),
    ...(isBlocked(oai) ? [`Cho phép dải IP của OAI-SearchBot trên WAF/CDN: ${AI_DOC.openaiSearchIps}`] : []),
    ...(isBlocked(cu) ? [`ChatGPT không đọc được trang khi người dùng hỏi hoặc dán link: cho phép dải IP ChatGPT-User trên WAF/CDN: ${AI_DOC.openaiUserIps}`] : []),
    ...(!cu?.allowed ? ["robots.txt chặn ChatGPT-User nhưng OpenAI nói robots.txt có thể không áp dụng cho bot này; muốn chặn thật phải chặn ở WAF, muốn xuất hiện thì gỡ chặn."] : []),
    "Thay đổi robots.txt mất khoảng 24 giờ để ChatGPT search cập nhật.",
  ] });

  const pb = by("PerplexityBot");
  const pu = by("Perplexity-User");
  const px = [...botItems(ctx, pb, { search: true }), ...botItems(ctx, pu, { search: false })];
  out.push({ id: "perplexity", name: "Perplexity", items: px, status: statusOf(px), doc: AI_DOC.perplexity, actions: [
    ...(!pb?.allowed ? ["Cho phép PerplexityBot trong robots.txt để site xuất hiện trong kết quả Perplexity."] : []),
    ...(isBlocked(pb) ? [`WAF/CDN đang chặn PerplexityBot: cho phép theo user-agent + dải IP ${AI_DOC.perplexityIps}. Cloudflare: tạo rule Skip; Bot Fight Mode vẫn có thể chặn.`] : []),
    ...(isBlocked(pu) ? [`Perplexity không đọc được trang khi người dùng hỏi: cho phép dải IP Perplexity-User ${AI_DOC.perplexityUserIps}.`] : []),
    ...(!pu?.allowed ? ["robots.txt chặn Perplexity-User nhưng bot này thường bỏ qua robots.txt (do người dùng yêu cầu); kiểm soát thật ở WAF."] : []),
  ] });

  const cs = by("Claude-SearchBot");
  const cl = by("Claude-User");
  const cc = [...botItems(ctx, cs, { search: true }), ...botItems(ctx, cl, { search: false })];
  out.push({ id: "claude", name: "Claude", items: cc, status: statusOf(cc), doc: AI_DOC.anthropic, actions: [
    ...(!cs?.allowed ? ["Cho phép Claude-SearchBot để nội dung được index cho tìm kiếm của Claude."] : []),
    ...(!cl?.allowed ? ["Cho phép Claude-User để Claude đọc được trang khi người dùng hỏi trong Claude chat."] : []),
    "Anthropic không công bố chuỗi user-agent và dải IP: nếu dùng WAF chặn bot, kiểm log xem Claude-SearchBot / Claude-User có bị chặn không.",
  ] });

  const bb = by("Bingbot");
  const cp = [...botItems(ctx, bb, { search: true }), { label: "Trang đủ điều kiện cho Copilot (không noindex/noarchive/ai-grounding:disallow)", state: copilotOk < total ? "warn" : "ok", detail: `${copilotOk}/${total} trang` }];
  out.push({ id: "copilot", name: "Microsoft Copilot / Bing", items: cp, status: statusOf(cp), doc: AI_DOC.bingAiPref, actions: [
    ...(copilotOk < total ? ["Bỏ noarchive hoặc ai-grounding:disallow ở trang muốn được Copilot trích dẫn; chỉ muốn chặn huấn luyện thì dùng ai-training:disallow."] : []),
    "Xác minh site và gửi sitemap trong Bing Webmaster Tools (Copilot dùng chỉ mục Bing).",
  ] });
  return out;
}

const median = (xs) => {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const ARTICLE = new Set(["Article", "NewsArticle", "BlogPosting", "TechArticle", "Report", "ScholarlyArticle", "LiveBlogPosting"]);

export function articleInfo(p, now = Date.now()) {
  const nodes = p.facts.jsonld.filter((j) => j.ok).flatMap((j) => walk(j.data)).map((n) => n.node);
  const art = nodes.find((n) => [].concat(n["@type"]).some((t) => ARTICLE.has(String(t))));
  const isArticle = !!art || p.facts.og["og:type"] === "article";
  const dates = [art?.dateModified, art?.datePublished, p.facts.metaDates.modified, p.facts.metaDates.published, ...p.facts.timeTags]
    .map((d) => (d ? Date.parse(String(d)) : NaN))
    .filter((t) => Number.isFinite(t) && t <= now + 86400000);
  const author = [].concat(art?.author ?? []).map((a) => (typeof a === "string" ? a : a?.name)).find(Boolean) ?? p.facts.author ?? null;
  return { isArticle, date: dates.length ? Math.max(...dates) : null, author };
}

export function aiContent(ctx, now = Date.now()) {
  const pages = ctx.indexable;
  const words = pages.map((p) => p.facts.words);
  const arts = pages.map((p) => ({ p, ...articleInfo(p, now) })).filter((a) => a.isArticle);
  const age = { "≤ 3 tháng": 0, "3–12 tháng": 0, "> 12 tháng": 0, "không có ngày": 0 };
  for (const a of arts) {
    if (!a.date) age["không có ngày"]++;
    else {
      const days = (now - a.date) / 86400000;
      age[days <= 92 ? "≤ 3 tháng" : days <= 366 ? "3–12 tháng" : "> 12 tháng"]++;
    }
  }
  const home = ctx.lookup(ctx.start);
  const orgNode = (home?.facts?.jsonld ?? []).filter((j) => j.ok).flatMap((j) => walk(j.data)).map((n) => n.node).find((n) => [].concat(n["@type"]).some((t) => /Organization|LocalBusiness|Corporation|Store|Restaurant/.test(String(t))));
  return {
    pages: pages.length,
    rawWords: median(words),
    thinRaw: pages.filter((p) => p.facts.words < 100).length,
    structured: pages.filter((p) => p.facts.headings.some((h) => h.level === 1 && h.text) && p.facts.headings.some((h) => h.level === 2 && h.text)).length,
    withImage: pages.filter((p) => p.facts.images.some((i) => i.alt && i.alt.trim())).length,
    withVideo: pages.filter((p) => p.facts.videos > 0).length,
    withSchema: pages.filter((p) => p.facts.jsonld.some((j) => j.ok)).length,
    ttfb: median(pages.map((p) => p.ttfb).filter(Boolean)),
    articles: { total: arts.length, withDate: arts.filter((a) => a.date).length, withAuthor: arts.filter((a) => a.author).length, age, noDate: arts.filter((a) => !a.date).map((a) => a.p.url).slice(0, 50) },
    entity: orgNode ? { type: [].concat(orgNode["@type"]).join(", "), name: orgNode.name ?? null, logo: !!orgNode.logo, sameAs: [].concat(orgNode.sameAs ?? []).length } : null,
  };
}

export async function aiSignals(start, ua, home, signal) {
  const origin = new URL(start).origin;
  const get = (url, accept) => fetch(url, { headers: { "user-agent": ua, accept }, redirect: "follow", signal: timeoutSignal(15000, signal) }).catch(() => null);
  const [llms, md] = await Promise.all([get(`${origin}/llms.txt`, "text/plain,text/markdown,*/*"), get(start, "text/markdown")]);
  const llmsType = llms?.headers.get("content-type") ?? "";
  const mdType = md?.headers.get("content-type") ?? "";
  await Promise.all([llms?.body?.cancel(), md?.body?.cancel()].filter(Boolean));
  return {
    llmsTxt: llms?.ok && !/html/i.test(llmsType),
    markdown: !!md?.ok && /markdown/i.test(mdType),
    verify: { google: !!home?.facts?.verify?.google, bing: !!home?.facts?.verify?.bing },
  };
}
