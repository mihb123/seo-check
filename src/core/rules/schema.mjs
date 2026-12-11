const SD = "https://developers.google.com/search/docs/appearance/structured-data";

const has = (o, k) => o[k] != null && o[k] !== "" && !(Array.isArray(o[k]) && o[k].length === 0);
const anyOf = (...keys) => (o) => keys.some((k) => has(o, k)) ? null : `cần ít nhất một trong: ${keys.join(", ")}`;
const req = (...keys) => (o) => {
  const miss = keys.filter((k) => !has(o, k));
  return miss.length ? `thiếu thuộc tính bắt buộc: ${miss.join(", ")}` : null;
};
const rec = (...keys) => (o) => {
  const miss = keys.filter((k) => !has(o, k));
  return miss.length ? { level: "rec", msg: `nên có: ${miss.join(", ")}` } : null;
};

const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const dates = (...keys) => (o) => {
  const bad = keys.filter((k) => has(o, k) && typeof o[k] === "string" && !ISO.test(o[k]));
  return bad.length ? `ngày không đúng ISO 8601: ${bad.map((k) => `${k}=${o[k]}`).join(", ")}` : null;
};

const dateOrder = (o) => {
  const now = Date.now() + 86400000;
  const pub = Date.parse(o.datePublished ?? "");
  const mod = Date.parse(o.dateModified ?? "");
  if (pub > now) return `datePublished ở tương lai (${o.datePublished})`;
  if (pub && mod && mod < pub) return "dateModified sớm hơn datePublished";
  return null;
};

const breadcrumb = (o) => {
  const items = [].concat(o.itemListElement ?? []);
  if (items.length < 2) return "cần ít nhất 2 ListItem";
  const errs = [];
  items.forEach((it, i) => {
    if (!has(it, "position")) errs.push(`mục ${i + 1} thiếu position`);
    const name = it.name ?? it.item?.name;
    if (!name) errs.push(`mục ${i + 1} thiếu name`);
    if (i < items.length - 1 && !it.item) errs.push(`mục ${i + 1} thiếu item (chỉ mục cuối được bỏ)`);
  });
  return errs.length ? errs.join("; ") : null;
};

const faq = (o) => {
  const qs = [].concat(o.mainEntity ?? []);
  if (!qs.length) return "thiếu mainEntity (Question)";
  const bad = qs.filter((q) => !q.name || !q.acceptedAnswer?.text).length;
  return bad ? `${bad} câu hỏi thiếu name hoặc acceptedAnswer.text` : null;
};

export const SCHEMA = {
  Article: { doc: `${SD}/article`, checks: [rec("headline", "image", "datePublished", "author"), dates("datePublished", "dateModified"), dateOrder] },
  NewsArticle: { alias: "Article" },
  BlogPosting: { alias: "Article" },
  BreadcrumbList: { doc: `${SD}/breadcrumb`, checks: [breadcrumb] },
  Organization: { doc: `${SD}/organization`, checks: [rec("name", "url", "logo")] },
  WebSite: { doc: "https://developers.google.com/search/docs/appearance/site-names", checks: [req("name", "url")] },
  Product: { doc: `${SD}/product`, checks: [req("name"), anyOf("offers", "review", "aggregateRating")] },
  Offer: { doc: `${SD}/merchant-listing`, checks: [anyOf("price", "priceSpecification")] },
  AggregateRating: { doc: `${SD}/review-snippet`, checks: [req("ratingValue"), anyOf("ratingCount", "reviewCount")] },
  Review: { doc: `${SD}/review-snippet`, checks: [req("author"), rec("reviewRating")] },
  Event: { doc: `${SD}/event`, checks: [req("name", "startDate", "location"), dates("startDate", "endDate")] },
  LocalBusiness: { doc: `${SD}/local-business`, checks: [req("name", "address")] },
  Recipe: { doc: `${SD}/recipe`, checks: [req("name", "image")] },
  VideoObject: { doc: `${SD}/video`, checks: [req("name", "thumbnailUrl", "uploadDate"), dates("uploadDate")] },
  JobPosting: { doc: `${SD}/job-posting`, checks: [req("datePosted", "description", "hiringOrganization", "title"), anyOf("jobLocation", "jobLocationType"), dates("datePosted", "validThrough")] },
  DiscussionForumPosting: { doc: `${SD}/discussion-forum`, checks: [req("author", "datePublished"), anyOf("text", "image", "video"), dates("datePublished", "dateModified")] },
  QAPage: { doc: `${SD}/qapage`, checks: [req("mainEntity")] },
  ProfilePage: { doc: `${SD}/profile-page`, checks: [req("mainEntity")] },
  Dataset: { doc: `${SD}/dataset`, checks: [req("name", "description")] },
  SoftwareApplication: { doc: `${SD}/software-app`, checks: [req("name"), anyOf("aggregateRating", "review")] },
  ImageObject: { doc: "https://developers.google.com/search/docs/appearance/structured-data/image-license-metadata", checks: [req("contentUrl")] },
  FAQPage: { doc: "https://developers.google.com/search/updates", checks: [faq], note: "Google đã bỏ rich result FAQ (từ 7/5/2026); markup không còn hiện trên Search." },
  HowTo: { doc: `${SD}/sd-policies`, note: "Rich result HowTo đã bị Google bỏ (9/2023); markup không còn hiện trên Search." },
  ClaimReview: { doc: `${SD}/sd-policies`, note: "Google đã ngừng hiện ClaimReview (6/2025)." },
  SpecialAnnouncement: { doc: `${SD}/sd-policies`, note: "Google đã ngừng hiện SpecialAnnouncement (6/2025)." },
};

const typesOf = (n) => [].concat(n["@type"] ?? []).map(String);

export function walk(data, out = [], depth = 0) {
  if (depth > 12 || data == null || typeof data !== "object") return out;
  if (Array.isArray(data)) {
    for (const d of data) walk(d, out, depth + 1);
    return out;
  }
  if (data["@type"]) out.push({ node: data, depth });
  for (const [k, v] of Object.entries(data)) if (k !== "@context" && typeof v === "object") walk(v, out, depth + 1);
  return out;
}

export function checkNode(node) {
  const findings = [];
  for (const t of typesOf(node)) {
    let spec = SCHEMA[t];
    if (spec?.alias) spec = SCHEMA[spec.alias];
    if (!spec) continue;
    if (spec.note) findings.push({ level: "note", type: t, msg: spec.note, doc: spec.doc });
    for (const c of spec.checks ?? []) {
      const r = c(node);
      if (!r) continue;
      if (typeof r === "string") findings.push({ level: "error", type: t, msg: r, doc: spec.doc });
      else findings.push({ level: r.level, type: t, msg: r.msg, doc: spec.doc });
    }
  }
  return findings;
}

export function hasSearchAction(node) {
  return [].concat(node.potentialAction ?? []).some((a) => typesOf(a).includes("SearchAction"));
}

export function contextOk(block) {
  const roots = Array.isArray(block) ? block : [block];
  return roots.every((r) => {
    const c = JSON.stringify(r?.["@context"] ?? "");
    return /schema\.org/i.test(c);
  });
}
