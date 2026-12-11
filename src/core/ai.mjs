import { createClient, UA } from "./http.mjs";
import { robotsDirectives } from "./crawl.mjs";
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

export async function probeBots(start, robots, defaultStatus) {
  return Promise.all(
    AI_BOTS.map(async (b) => {
      const allowed = robots ? isAllowed(robots, start, b.token) : true;
      let status = null;
      if (b.ua && b.purpose !== "training") {
        const r = await createClient({ ua: b.ua, concurrency: 1, timeout: 15000 }).get(start);
        status = r.status;
      }
      return { ...b, ua: undefined, allowed, status, defaultStatus };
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
