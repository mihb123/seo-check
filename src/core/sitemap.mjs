import { timeoutSignal } from "./http.mjs";

const W3C = /^\d{4}(-\d{2}(-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?)?)?$/;

const unxml = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();

export function parseSitemap(xml) {
  const problems = [];
  const isIndex = /<sitemapindex[\s>]/i.test(xml);
  const isSet = /<urlset[\s>]/i.test(xml);
  if (!isIndex && !isSet) problems.push("không có thẻ gốc <urlset> hoặc <sitemapindex>");
  if (isSet && !/<\/urlset>\s*$/i.test(xml.trim())) problems.push("thiếu </urlset> ở cuối (file bị cắt hoặc sai cú pháp)");
  if (isIndex && !/<\/sitemapindex>\s*$/i.test(xml.trim())) problems.push("thiếu </sitemapindex> ở cuối");
  if (/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-f]+;)/i.test(xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ""))) problems.push("có ký tự & chưa escape thành &amp;");
  const tag = isIndex ? "sitemap" : "url";
  const entries = [];
  for (const m of xml.matchAll(new RegExp(`<${tag}[\\s>]([\\s\\S]*?)</${tag}>`, "gi"))) {
    const block = m[1];
    const loc = block.match(/<loc>([\s\S]*?)<\/loc>/i);
    if (!loc) continue;
    const lastmod = block.match(/<lastmod>([\s\S]*?)<\/lastmod>/i);
    const alternates = [];
    for (const a of block.matchAll(/<xhtml:link\s+([^>]*?)\/?>/gi)) {
      const attrs = Object.fromEntries([...a[1].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map((x) => [x[1].toLowerCase(), unxml(x[2])]));
      if (attrs.rel === "alternate" && attrs.hreflang && attrs.href) alternates.push({ hreflang: attrs.hreflang, href: attrs.href });
    }
    entries.push({ loc: unxml(loc[1]), lastmod: lastmod ? unxml(lastmod[1]) : null, alternates });
  }
  return { kind: isIndex ? "index" : isSet ? "urlset" : "unknown", entries, problems };
}

export const validLastmod = (s) => W3C.test(s);

export async function loadSitemaps(client, roots, { maxFiles = 30 } = {}) {
  const files = [];
  const urls = new Map();
  const seen = new Set();
  const queue = [...roots];
  while (queue.length && files.length < maxFiles) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    const res = await client.get(url);
    const file = { url, status: res.status, bytes: res.bytes, ms: res.ms, chain: res.chain, contentType: res.contentType, kind: "unknown", count: 0, problems: [], error: res.error };
    files.push(file);
    if (res.status !== 200 || res.body == null) continue;
    let xml = res.body;
    if (url.endsWith(".gz") || xml.charCodeAt(0) === 0x1f) {
      try {
        const raw = await fetch(res.finalUrl, { headers: { "user-agent": client.ua }, signal: timeoutSignal(20000, client.signal) }).then((r) => r.body);
        xml = await new Response(raw.pipeThrough(new DecompressionStream("gzip"))).text();
      } catch {
        file.problems.push("không giải nén được file .gz");
        continue;
      }
    }
    const parsed = parseSitemap(xml);
    file.kind = parsed.kind;
    file.count = parsed.entries.length;
    file.problems.push(...parsed.problems);
    if (parsed.kind === "index") {
      for (const e of parsed.entries) queue.push(e.loc);
      file.children = parsed.entries.map((e) => e.loc);
    } else {
      for (const e of parsed.entries) if (!urls.has(e.loc)) urls.set(e.loc, { ...e, file: url });
    }
  }
  return { files, urls, truncated: queue.length > 0 };
}
