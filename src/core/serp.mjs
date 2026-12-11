const ARIAL = {
  " ": 278, "!": 278, '"': 355, "#": 556, $: 556, "%": 889, "&": 667, "'": 191, "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333, ".": 278, "/": 278,
  ":": 278, ";": 278, "<": 584, "=": 584, ">": 584, "?": 556, "@": 1015, "[": 278, "\\": 278, "]": 278, "^": 469, _: 556, "`": 333, "{": 334, "|": 260, "}": 334, "~": 584,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611,
  U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278,
  u: 556, v: 500, w: 722, x: 500, y: 500, z: 500, "–": 556, "—": 1000, "…": 1000, "·": 278, "«": 556, "»": 556, "“": 333, "”": 333, "‘": 222, "’": 222, "•": 350,
  đ: 556, Đ: 722,
};

for (let d = 0; d <= 9; d++) ARIAL[String(d)] = 556;

function charWidth(ch) {
  if (ARIAL[ch] != null) return ARIAL[ch];
  const base = ch.normalize("NFD")[0];
  if (ARIAL[base] != null) return ARIAL[base];
  return /[　-鿿가-힯]/.test(ch) ? 1000 : 556;
}

export function textWidth(text, fontSize) {
  let units = 0;
  for (const ch of text) units += charWidth(ch);
  return Math.round((units / 1000) * fontSize);
}

export const SERP = {
  desktop: { title: { fontSize: 20, min: 200, max: 580 }, description: { fontSize: 14, min: 400, max: 1000 } },
  mobile: { title: { fontSize: 20, min: 200, max: 540 }, description: { fontSize: 14, min: 400, max: 920 } },
};

export function truncate(text, fontSize, max) {
  if (textWidth(text, fontSize) <= max) return text;
  const words = text.split(/(\s+)/);
  let out = "";
  for (const w of words) {
    if (textWidth(`${out}${w} ...`, fontSize) > max) break;
    out += w;
  }
  if (!out.trim()) {
    for (const ch of text) {
      if (textWidth(`${out}${ch}...`, fontSize) > max) break;
      out += ch;
    }
  }
  return `${out.trimEnd().replace(/[\s|_-]+$/, "")} ...`;
}

export function rate(px, { min, max }) {
  if (!px) return "missing";
  if (px > max) return "long";
  if (px < min) return "short";
  if (px + 5 >= max) return "edge";
  return "ok";
}

export function snippet({ url, title, description }) {
  const t = title ?? "";
  const d = description ?? "";
  let crumbs = url;
  try {
    const u = new URL(url);
    crumbs = [u.host, ...u.pathname.split("/").filter(Boolean).map((x) => {
      try {
        return decodeURIComponent(x);
      } catch {
        return x;
      }
    })].join(" › ");
  } catch {
    crumbs = url;
  }
  const titlePx = textWidth(t, 20);
  const descPx = textWidth(d, 14);
  const view = (v) => ({
    titleShown: truncate(t, 20, SERP[v].title.max),
    titleRate: rate(titlePx, SERP[v].title),
    descShown: truncate(d, 14, SERP[v].description.max),
    descRate: rate(descPx, SERP[v].description),
  });
  return { url, crumbs, title: t, description: d, titlePx, descPx, limits: SERP, desktop: view("desktop"), mobile: view("mobile") };
}
