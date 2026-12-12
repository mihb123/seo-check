import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { audit, normalizeUrl } from "../core/audit.mjs";
import { compare, toMarkdown } from "../core/report.mjs";
import { RULES } from "../core/rules/index.mjs";
import * as history from "../node/history.mjs";
import { assertPublicUrl, blockPrivateNetworks } from "./guard.mjs";

const ROOT = fileURLToPath(new URL("../../dist/web/", import.meta.url));
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".woff2": "font/woff2" };
const MAX_RUNNING = 2;

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 64 * 1024) throw new Error("Body quá lớn");
    chunks.push(c);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
}

function serveStatic(req, res) {
  if (!existsSync(ROOT)) {
    res.writeHead(503, { "content-type": "text/plain; charset=utf-8" });
    res.end("Chưa build web UI: chạy `pnpm build` trong thư mục seo-check.");
    return;
  }
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(ROOT, path);
  if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) file = join(ROOT, "index.html");
  const immutable = file.includes(`${join(ROOT, "assets")}`);
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream", "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-cache" });
  res.end(readFileSync(file));
}

export function startServer({ port = 4321, host = "127.0.0.1" } = {}) {
  let running = 0;
  const guard = process.env.SEO_CHECK_BLOCK_PRIVATE === "1";
  if (guard) blockPrivateNetworks();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
    try {
      if (url.pathname === "/api/audit" && req.method === "POST") {
        if (running >= MAX_RUNNING) return json(res, 429, { error: "Đang chạy tối đa 2 lượt kiểm tra, thử lại sau." });
        running++;
        const ctrl = new AbortController();
        res.on("close", () => ctrl.abort());
        try {
          const body = await readBody(req);
          if (guard) await assertPublicUrl(normalizeUrl(body.url));
          const single = body.mode === "page";
          res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" });
          const send = (obj) => !ctrl.signal.aborted && res.write(`${JSON.stringify(obj)}\n`);
          try {
            const report = await audit(
              body.url,
              {
                maxPages: single ? 1 : Math.min(500, Math.max(1, Number(body.maxPages) || 60)),
                sitemapSample: single ? 0 : Math.min(200, Number(body.sitemapSample ?? 20)),
                psi: !!body.psi,
                psiKey: process.env.PAGESPEED_API_KEY,
                keyword: String(body.keyword ?? "").slice(0, 100),
                ua: body.ua === "googlebot" ? "googlebot" : "default",
                signal: ctrl.signal,
              },
              (e) => send({ type: "progress", ...e }),
            );
            ctrl.signal.throwIfAborted();
            const prev = history.previous(report);
            const id = history.save(report);
            send({ type: "report", id, report, compare: compare(report, prev) });
          } catch (e) {
            send({ type: "error", error: e.message });
          }
          res.end();
        } finally {
          running--;
        }
        return;
      }
      if (url.pathname === "/api/history" && req.method === "GET") return json(res, 200, history.list(url.searchParams.get("host") || undefined));
      const m = url.pathname.match(/^\/api\/history\/([^/]+)\/([^/]+?)(\.md)?$/);
      if (m && req.method === "GET") {
        const report = history.load(decodeURIComponent(m[1]), decodeURIComponent(m[2]));
        if (!report) return json(res, 404, { error: "Không tìm thấy báo cáo" });
        if (m[3]) {
          res.writeHead(200, { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="seo-check-${report.host}-${report.at.slice(0, 10)}.md"` });
          return res.end(toMarkdown(report));
        }
        return json(res, 200, { id: m[2], report, compare: compare(report, history.previous(report)) });
      }
      if (url.pathname === "/api/rules") return json(res, 200, RULES.map(({ id, cat, sev, title, fix, doc, heuristic }) => ({ id, cat, sev, title, fix, doc, heuristic })));
      if (url.pathname.startsWith("/api/")) return json(res, 404, { error: "Không có endpoint này" });
      serveStatic(req, res);
    } catch (e) {
      if (!res.headersSent) json(res, 400, { error: e.message });
      else res.end();
    }
  });
  return new Promise((resolve) => server.listen(port, host, () => resolve({ server, url: `http://${host === "0.0.0.0" ? "localhost" : host}:${port}` })));
}
