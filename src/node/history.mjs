import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const stateDir = () => join(process.env.SEO_CHECK_HOME ?? join(process.env.XDG_STATE_HOME ?? join(homedir(), ".local/state"), "seo-check"));

const hostDir = (host) => join(stateDir(), host.replace(/[^a-z0-9.-]/gi, "_").replace(/^\.*$/, "_"));

export function save(report) {
  const dir = hostDir(report.host);
  mkdirSync(dir, { recursive: true });
  const file = `${report.at.replace(/[:.]/g, "-")}.json`;
  writeFileSync(join(dir, file), JSON.stringify(report));
  return file.replace(/\.json$/, "");
}

export function list(host) {
  const hosts = host ? [host] : existsSync(stateDir()) ? readdirSync(stateDir()) : [];
  const out = [];
  for (const h of hosts) {
    const dir = hostDir(h);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      try {
        const r = JSON.parse(readFileSync(join(dir, f), "utf8"));
        out.push({ id: f.replace(/\.json$/, ""), host: r.host ?? h, url: r.url, at: r.at, score: r.score, summary: r.summary, pages: r.pagesCrawled ?? r.pages, single: r.options?.maxPages === 1 });
      } catch {
        continue;
      }
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export function load(host, id) {
  const file = join(hostDir(host), `${id.replace(/[^a-zA-Z0-9-]/g, "")}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

export function previous(report) {
  const items = list(report.host).filter((x) => x.at < report.at && x.url === report.url && x.single === (report.options.maxPages === 1));
  return items.length ? load(report.host, items[0].id) : null;
}
