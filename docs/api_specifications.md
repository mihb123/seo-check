# Đặc tả API

Base URL: `http://127.0.0.1:4321` (local), `https://seo-check.mihb.site` (production). Code: `src/server/index.mjs`. Không cần xác thực. Lỗi trả `{ "error": "<thông báo tiếng Việt>" }`.

## 1. Endpoint

| Method | Path | Ghi chú |
|---|---|---|
| POST | `/api/audit` | chạy một lượt kiểm, trả NDJSON |
| GET | `/api/history?host=<host>` | danh sách lần kiểm, mới nhất trước; bỏ `host` để lấy tất cả |
| GET | `/api/history/<host>/<id>` | `{ id, report, compare }`; không có thì 404 |
| GET | `/api/history/<host>/<id>.md` | tải báo cáo Markdown |
| GET | `/api/rules` | `[{ id, cat, sev, title, fix, doc, heuristic }]`; cũng dùng làm health check |

## 2. `POST /api/audit`

```bash
curl -N -X POST http://127.0.0.1:4321/api/audit -d '{"url":"example.com","maxPages":20}'
```

| Trường | Mặc định | Giới hạn |
|---|---|---|
| `url` | bắt buộc | http/https, thiếu giao thức thì thêm `https://` |
| `mode` | `site` | `page`: kiểm đúng một trang, bỏ qua `maxPages` và `sitemapSample` |
| `maxPages` | 60 | 1–500 |
| `sitemapSample` | 20 | tối đa 200 |
| `psi` | `false` | gọi PageSpeed Insights |
| `keyword` | rỗng | 100 ký tự đầu |
| `ua` | `default` | `default` hoặc `googlebot` |

Mỗi dòng phản hồi là một JSON:

| `type` | Nội dung |
|---|---|
| `progress` | `{ phase, message, done?, total?, url? }`; `phase` lần lượt: `robots`, `sitemap`, `pages`, `links`, `assets`, `probes`, `site`, `ttfb` (khi có trang chậm), `rules`, `ai`, `psi`, `done` |
| `report` | `{ id, report, compare }`, dòng cuối khi thành công |
| `error` | `{ error }`, dòng cuối khi lỗi (HTTP vẫn 200 vì đã bắt đầu stream) |

Ngắt kết nối giữa chừng thì server dừng crawl, trả suất chạy và không lưu lịch sử.

Mã lỗi trước khi stream: 400 (body sai, quá 64 KB, URL nội bộ bị chặn), 429 (đang có 2 lượt chạy).

## 3. Báo cáo JSON (version 3)

CLI `--json`/`--out`, API và file lịch sử dùng chung cấu trúc; kiểu đầy đủ ở `web/src/lib/types.ts` → `Report`.

| Trường | Nội dung |
|---|---|
| `version`, `url`, `host`, `at`, `ua`, `options`, `ms` | thông tin lượt kiểm |
| `pagesCrawled`, `pagesIndexable`, `sitemapUrls` | số lượng |
| `score`, `checks` | điểm; `{ total, passed, failed, na }` luật ([scoring](feature/scoring.md)) |
| `groups[]` | `{ id, label, hint, score, total, passed, issues }` |
| `summary` | số luật chưa đạt theo mức `{ error, warning, info }`, không tính AI |
| `rules[]` | luật chưa đạt: `{ id, cat, group, sev, title, fix, doc, heuristic, impact, count, findings[{ url, detail }] }`, xếp theo `impact` giảm dần; gồm cả nhóm `ai` |
| `passed[]` | luật đạt hoặc không áp dụng (`na: true`) |
| `ai` | [tìm kiếm AI](feature/ai-search.md); `null` khi `maxPages` = 1 |
| `site` | robots, sitemap, redirect http→https, soft 404, favicon, canonical trang bắt đầu |
| `stats`, `psi` | [chỉ số và hiệu năng](feature/stats-performance.md); `psi` = `null` khi không bật |
| `pages[]` | từng trang: HTTP, độ sâu, TTFB, title/description + SERP, heading, ảnh, link, hreflang, schema, `inlinks`, `ilr`, `issues` (id luật) |

Báo cáo cũ trong lịch sử giữ nguyên version lúc tạo, nên trường mới (`checks`, `stats.perf`, `psi`…) có thể thiếu.
