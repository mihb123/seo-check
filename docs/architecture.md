# Kiến trúc seo-check

## 1. Tổng thể

```mermaid
flowchart LR
  user["Người dùng"] --> cli["CLI<br/>bin/seo-check.mjs"]
  user --> web["Web UI<br/>React, dist/web"]
  web -->|"POST /api/audit"| server["src/server<br/>node:http"]
  cli --> core["src/core<br/>audit()"]
  server --> core
  core -->|"fetch"| site["Website được kiểm"]
  core -.->|"khi bật psi"| psi["PageSpeed Insights"]
  cli --> hist["src/node/history<br/>file JSON"]
  server --> hist
```

- `audit(url, options, onProgress)` trong `src/core/audit.mjs` là cửa vào duy nhất của lõi, trả một báo cáo JSON.
- CLI và web chỉ khác cách hiển thị; cùng báo cáo, cùng thư mục lịch sử.
- Không có database, hàng đợi hay tiến trình nền; mỗi lượt kiểm chạy trong chính request hoặc lệnh đó.

## 2. Ranh giới thư mục

| Thư mục | Được phụ thuộc | Quy tắc |
|---|---|---|
| `src/core/` | chỉ `node-html-parser` và API web chuẩn | không import `node:*`, để sau chạy được trên Cloudflare Worker |
| `src/node/` | `node:fs` | lưu/đọc lịch sử |
| `src/server/` | core, node | HTTP API và file tĩnh |
| `src/cli/` | core, node, server | in terminal, tương tác, mở web |
| `web/src/` | chỉ gọi `/api/*` | không import từ `src/`; kiểu dữ liệu khai báo lại ở `web/src/lib/types.ts` |

## 3. Luồng một lượt kiểm

```mermaid
flowchart TD
  n["normalizeUrl"] --> c["crawl: robots, sitemap, trang, link, ảnh/CSS/JS, canonical/hreflang, soft 404"]
  c --> p["prepare: noindex, canonical, trang index được"]
  p --> a["AI: thử bot, llms.txt (khi maxPages > 1)"]
  a --> r["runRules: 115 luật"]
  r --> k["keyword, PageSpeed (tuỳ chọn)"]
  k --> i["bỏ URL khớp ignore"]
  i --> s["score + linkRank + siteStats"]
  s --> o["báo cáo JSON version 3"]
```

| Bước | File | Tài liệu |
|---|---|---|
| Crawl | `crawl.mjs`, `http.mjs`, `robots.mjs`, `sitemap.mjs`, `parse.mjs` | [feature/crawl.md](feature/crawl.md) |
| Luật | `rules/index.mjs`, `rules/schema.mjs`, `rules/util.mjs`, `keyword.mjs`, `serp.mjs` | [feature/rules.md](feature/rules.md) |
| AI | `ai.mjs` | [feature/ai-search.md](feature/ai-search.md) |
| Điểm, Markdown, so sánh | `report.mjs` | [feature/scoring.md](feature/scoring.md), [feature/history.md](feature/history.md) |
| Chỉ số, PageSpeed | `stats.mjs`, `psi.mjs` | [feature/stats-performance.md](feature/stats-performance.md) |

## 4. Đường đi của request web

| Path | Xử lý |
|---|---|
| `POST /api/audit` | chạy `audit()`, trả tiến độ dạng NDJSON rồi báo cáo |
| `/api/history…`, `/api/rules` | đọc lịch sử, danh sách luật |
| `/api/*` khác | 404 JSON |
| còn lại | file trong `dist/web`; không thấy file thì trả `index.html` (SPA) |

Chi tiết: [api_specifications.md](api_specifications.md).

## 5. Bảo mật

- Server mặc định chỉ nghe `127.0.0.1`; production công khai qua Cloudflare Tunnel.
- **Không có đăng nhập**: ai mở được web đều chạy được lượt kiểm và xem toàn bộ lịch sử.
- `SEO_CHECK_BLOCK_PRIVATE=1` (bật ở production) chặn kiểm/crawl IP nội bộ, `src/server/guard.mjs`:
  - `assertPublicUrl` từ chối URL đầu vào phân giải ra IP nội bộ.
  - `blockPrivateNetworks` đặt dispatcher undici kiểm IP ở **mỗi kết nối**, nên redirect và DNS đổi giữa chừng cũng bị chặn.
- Giới hạn: tối đa 2 lượt kiểm cùng lúc (quá thì 429), body ≤ 64 KB, `maxPages` ≤ 500.
