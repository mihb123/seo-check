# Luật SEO

## Mục tiêu

Mỗi luật kiểm một yêu cầu có trong tài liệu chính thức, trả về danh sách chỗ sai kèm cách sửa và link tài liệu.

## Phạm vi hiện tại

115 luật (27 lỗi, 43 cảnh báo, 45 gợi ý): 102 luật SEO và 13 luật [tìm kiếm AI](ai-search.md). Danh sách đầy đủ: `seo-check rules`.

| Nhóm (`group`) | `cat` trong code | Số luật | Gồm |
|---|---|---|---|
| `meta` Thông tin meta | `appearance`, `keyword` | 12 | title, description, Open Graph, favicon |
| `index` Lập chỉ mục | `index` | 19 | canonical, noindex, trùng lặp, soft 404 |
| `server` Máy chủ & crawl | `crawl`, `security` | 27 | HTTP, redirect, HTTPS, robots.txt, sitemap, charset |
| `structure` Cấu trúc trang & link | `links` | 12 | link nội bộ, anchor, độ sâu |
| `quality` Chất lượng trang | `content`, `images`, `mobile` | 11 | heading, ảnh, viewport, nội dung giả, lỗi PHP lộ ra |
| `i18n` Đa ngôn ngữ | `i18n` | 8 | hreflang, lang |
| `schema` Dữ liệu có cấu trúc | `structured-data` | 8 | JSON-LD, site name, Organization |
| `performance` Hiệu năng | `performance` | 5 | TTFB, dung lượng, nén, ảnh |
| `ai` Tìm kiếm AI | `ai` | 13 | điểm riêng |

Luật chỉ có khi bật tuỳ chọn, không nằm trong 115:

- `--keyword`: `keyword-placement`.
- `--psi`: `cwv-field`, `cwv-lab`, `lighthouse-seo`, `psi-error` ([stats-performance.md](stats-performance.md)).

## Code map

- `src/core/rules/index.mjs` — mọi luật, `prepare()`, `runRules()`, `RULES`.
- `src/core/rules/schema.mjs` — `SCHEMA`: thuộc tính bắt buộc/nên có của từng loại structured data.
- `src/core/rules/util.mjs` — `each`, mã hreflang hợp lệ, anchor chung chung, nhận diện redirect đăng nhập (`isAuthRedirect`).
- `src/core/serp.mjs` — đo bề rộng pixel title/description theo Arial, dựng SERP preview.
- `src/core/keyword.mjs` — từ khoá ở title, description, H1, URL, đoạn đầu (bỏ dấu khi so).
- `src/core/report.mjs` → `CAT_GROUP`, `SITE_RULES` — xếp nhóm, đánh dấu luật cấp site.

## Thêm một luật

```js
rule("id-luat", "index", "warning", "Tiêu đề vấn đề", "Cách sửa", D.canonical, (c) =>
  each(c.indexable, (p) => (p.facts.title ? null : "chi tiết")),
);
```

1. Thêm vào `src/core/rules/index.mjs`; hàm kiểm trả `[{ url, detail }]`, mảng rỗng là đạt.
2. Link tài liệu khai trong hằng `D` (luật AI: `AI_DOC` ở `src/core/ai.mjs`).
3. Luật cho cả site (không theo từng trang) thì thêm id vào `SITE_RULES` trong `src/core/report.mjs`, nếu không điểm sẽ chia theo số trang.
4. Chạy `make audit URL=<site> ARGS="--only=id-luat"` trên site có lỗi và site không lỗi.
5. Cập nhật số luật ở bảng trên và README.

| Dữ liệu trong `c` | Nội dung |
|---|---|
| `c.pages` | mọi trang đã crawl |
| `c.htmlPages` | trang HTML 200, không redirect |
| `c.indexable` | trang index được ([định nghĩa](crawl.md#quy-tắc--lưu-ý)) |
| `c.lookup(url)` | trang đã crawl hoặc đã tải khi kiểm canonical/hreflang |
| `c.inlinks`, `c.linkStatus`, `c.assetStatus` | trang trỏ tới, trạng thái link/asset |
| `c.robots`, `c.sitemap`, `c.variants`, `c.soft404`, `c.favicon` | dữ liệu cấp site |

## Ngưỡng tự đặt

| Luật | Ngưỡng |
|---|---|
| `title-length` | > 580 px desktop, > 540 px mobile (Arial 20 px) |
| `description-length` | < 400 px; > 1000 px desktop, > 920 px mobile (Arial 14 px) |
| `slow-ttfb` | > 800 ms |
| `html-heavy` | > 512 KB (`html-too-large` > 2 MB theo tài liệu Googlebot) |
| `compression-missing` | HTML > 4 KB không nén |
| `thin-raw-html`, `ai-raw-html-thin` | < 30 từ, có script, không có heading |
| `soft-404-suspect` | title/H1 giống trang lỗi, hoặc < 20 từ và không có ảnh |
| `deep-page` | sâu hơn 4 click |
| `title-stuffing` | một từ lặp ≥ 4 lần |
| `url-style` | > 140 ký tự hoặc > 5 thư mục, chữ hoa, gạch dưới, session id… |
| `anchor-quality` | chữ link > 120 ký tự |
| `duplicate-content` | trùng hệt toàn bộ chữ, trang ≥ 20 từ |

## Quy tắc & lưu ý

- Không chấm những thứ Google nói không dùng: số từ tối thiểu, số/thứ tự heading, mật độ từ khoá, meta keywords, `priority`/`changefreq`, `rel=next/prev`, llms.txt.
- Redirect tạm thời sang trang đăng nhập không bị báo ở `redirect-temporary`, `link-to-redirect`.
- `sitemap-orphan` chỉ chạy khi đã crawl ≥ 90% URL có link trỏ tới, tránh báo nhầm do `maxPages`.
- Luật ném lỗi khi chạy thì thành một phát hiện "lỗi khi chạy luật", không làm hỏng cả lượt.
- `--only`, `--skip` nhận id luật hoặc `cat`, không nhận tên nhóm (vd `links`, không phải `structure`).

## Còn để lại

- Cờ `heuristic` trong báo cáo chỉ được bật cho `keyword-placement`; luật trong `RULES` mới ghi "heuristic" bằng chữ ở tiêu đề hoặc cách sửa: [#8](https://github.com/mihb123/seo-check/issues/8).
