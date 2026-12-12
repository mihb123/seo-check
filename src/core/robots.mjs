export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let cur = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = line.match(/^([a-zA-Z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "sitemap") {
      if (val) sitemaps.push(val);
      continue;
    }
    if (key === "user-agent") {
      if (!lastWasAgent || !cur) groups.push((cur = { agents: [], rules: [] }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "allow" || key === "disallow") cur.rules.push({ allow: key === "allow", path: val });
  }
  return { groups, sitemaps };
}

function pickGroup(groups, agent) {
  const a = agent.toLowerCase();
  let bestLen = -1;
  for (const g of groups) for (const ua of g.agents) if (ua !== "*" && a.startsWith(ua) && ua.length > bestLen) bestLen = ua.length;
  const match = (ua) => (bestLen < 0 ? ua === "*" : ua !== "*" && ua.length === bestLen && a.startsWith(ua));
  const hit = groups.filter((g) => g.agents.some(match));
  return hit.length ? { agents: hit.flatMap((g) => g.agents), rules: hit.flatMap((g) => g.rules) } : null;
}

function toRegex(path) {
  const anchored = path.endsWith("$");
  const body = (anchored ? path.slice(0, -1) : path)
    .split("*")
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

export function isAllowed(robots, url, agent = "googlebot") {
  if (!robots) return true;
  const g = pickGroup(robots.groups, agent);
  if (!g) return true;
  const u = new URL(url);
  const target = decodeSafe(u.pathname) + u.search;
  let verdict = null;
  for (const r of g.rules) {
    if (!r.path) continue;
    if (!toRegex(decodeSafe(r.path)).test(target)) continue;
    const len = r.path.length;
    if (!verdict || len > verdict.len || (len === verdict.len && r.allow)) verdict = { len, allow: r.allow, rule: r.path };
  }
  return verdict ? verdict.allow : true;
}

function decodeSafe(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
