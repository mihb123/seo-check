const DOC = "https://developers.google.com/search/docs/fundamentals/seo-starter-guide";

const fold = (s) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function keywordPlaces(page, keyword) {
  const k = fold(keyword);
  const f = page.facts;
  const has = (s) => !!k && ` ${fold(s)} `.includes(` ${k} `);
  let path = "";
  try {
    path = decodeURIComponent(new URL(page.finalUrl).pathname).replace(/[-_/]+/g, " ");
  } catch {
    path = "";
  }
  return {
    title: has(f.title),
    description: has(f.descriptions[0]?.content),
    h1: f.headings.some((h) => h.level === 1 && has(h.text)),
    url: has(path),
    firstParagraph: has(f.firstParagraph),
    alt: f.images.some((i) => has(i.alt)),
  };
}

const LABEL = { title: "title", description: "meta description", h1: "H1", url: "URL", firstParagraph: "đoạn đầu", alt: "alt ảnh" };

export function keywordCheck(ctx, keyword) {
  const home = ctx.lookup(ctx.start);
  if (!home?.facts) return [];
  const places = keywordPlaces(home, keyword);
  const missing = Object.entries(places).filter(([k, v]) => !v && k !== "alt").map(([k]) => LABEL[k]);
  return [
    {
      id: "keyword-placement",
      cat: "keyword",
      sev: "info",
      heuristic: true,
      title: `Từ khoá "${keyword}" chưa xuất hiện ở vị trí nổi bật của trang bắt đầu`,
      fix: "Dùng đúng từ người dùng hay tìm ở title, H1 và đoạn mở đầu một cách tự nhiên. Google không thưởng cho việc lặp từ khoá; đây chỉ là gợi ý về độ rõ ràng.",
      doc: DOC,
      site: true,
      findings: missing.length ? [{ url: home.url, detail: `thiếu ở: ${missing.join(", ")}` }] : [],
    },
  ];
}
