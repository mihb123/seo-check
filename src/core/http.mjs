export const UA = {
  default: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 seo-check/1.0",
  googlebot: "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
};

const MAX_BODY = 16 * 1024 * 1024;

export const timeoutSignal = (ms, signal) => (signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms));

export function createClient({ ua = UA.default, timeout = 20000, concurrency = 4, signal } = {}) {
  let active = 0;
  const queue = [];
  const cache = new Map();
  const slot = () => new Promise((r) => (active < concurrency ? (active++, r()) : queue.push(r)));
  const release = () => (queue.length ? queue.shift()() : active--);

  async function hop(url, method) {
    await slot();
    const t0 = performance.now();
    try {
      signal?.throwIfAborted();
      const res = await fetch(url, {
        method,
        redirect: "manual",
        signal: timeoutSignal(timeout, signal),
        headers: { "user-agent": ua, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "accept-language": "vi,en;q=0.8", "accept-encoding": "gzip, deflate, br" },
      });
      const ttfb = Math.round(performance.now() - t0);
      let body = null;
      let bytes = 0;
      if (method === "GET") {
        const buf = new Uint8Array(await res.arrayBuffer());
        bytes = buf.byteLength;
        body = new TextDecoder().decode(bytes > MAX_BODY ? buf.subarray(0, MAX_BODY) : buf);
      }
      return { status: res.status, headers: res.headers, ttfb, ms: Math.round(performance.now() - t0), body, bytes };
    } catch (e) {
      signal?.throwIfAborted();
      return { status: 0, headers: new Headers(), ttfb: 0, ms: Math.round(performance.now() - t0), body: null, bytes: 0, error: e.cause?.code ?? e.name ?? String(e) };
    } finally {
      release();
    }
  }

  async function get(url, { method = "GET", follow = true } = {}) {
    const key = `${method} ${url}`;
    if (cache.has(key)) return cache.get(key);
    const p = (async () => {
      const chain = [];
      let cur = url;
      for (let i = 0; i < 10; i++) {
        let r = await hop(cur, method);
        if (r.status === 0 && r.error !== "TimeoutError") r = await hop(cur, method);
        const loc = r.headers.get("location");
        if (follow && r.status >= 300 && r.status < 400 && loc) {
          chain.push({ url: cur, status: r.status, ms: r.ms });
          cur = new URL(loc, cur).href;
          if (chain.some((h) => h.url === cur)) return { url, finalUrl: cur, chain, status: 0, headers: new Headers(), ttfb: 0, ms: 0, body: null, bytes: 0, contentType: "", error: "REDIRECT_LOOP" };
          continue;
        }
        return { url, finalUrl: cur, chain, ...r, contentType: (r.headers.get("content-type") ?? "").toLowerCase() };
      }
      return { url, finalUrl: cur, chain, status: 0, headers: new Headers(), ttfb: 0, ms: 0, body: null, bytes: 0, contentType: "", error: "TOO_MANY_REDIRECTS" };
    })();
    cache.set(key, p);
    return p;
  }

  return { get, measure: (url) => hop(url, "GET"), ua, signal };
}
