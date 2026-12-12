# seo-check

Soát SEO một website theo tài liệu Google Search Central: crawl như Googlebot (HTML gốc), chấm điểm theo nhóm, liệt kê việc cần sửa kèm link tài liệu. Có CLI tương tác và web UI.

- Web: https://seo-check.mihb.site
- Lõi `src/core/` không phụ thuộc Node; CLI và web dùng chung một báo cáo JSON.

## Tính năng chính

- **Crawl**: robots.txt, sitemap, trang nội bộ, link, ảnh/CSS/JS, canonical/hreflang. Xem [crawl](docs/feature/crawl.md).
- **115 luật SEO**, mỗi luật dẫn link tài liệu. Xem [rules](docs/feature/rules.md).
- **Điểm 0–100** theo luật đạt, theo nhóm, kèm số điểm cộng nếu sửa. Xem [scoring](docs/feature/scoring.md).
- **Tìm kiếm AI**: AI Overviews, ChatGPT, Perplexity, Claude, Copilot (điểm riêng). Xem [ai-search](docs/feature/ai-search.md).
- **Chỉ số và hiệu năng**: độ sâu, Internal Link Rank, TTFB, Core Web Vitals. Xem [stats-performance](docs/feature/stats-performance.md).
- **Lịch sử và so sánh** với lần trước. Xem [history](docs/feature/history.md).

## Chạy nhanh

```bash
make setup                         # cài dependency, build web UI, tạo lệnh seo-check
seo-check                          # tương tác
seo-check https://example.com      # kiểm cả site, in báo cáo
seo-check web                      # web UI ở http://127.0.0.1:4321
make dev                           # phát triển: API :4320 + Vite :5180
```

Mọi lệnh và tuỳ chọn CLI: [docs/feature/cli.md](docs/feature/cli.md). Lệnh phát triển: `make help`.

## Cấu trúc

| Thư mục | Vai trò |
|---|---|
| `bin/` | điểm vào CLI |
| `src/core/` | lõi: crawl, luật, điểm, báo cáo |
| `src/node/` | lưu lịch sử trên đĩa |
| `src/cli/` | in ra terminal, chế độ tương tác, mở web |
| `src/server/` | HTTP API, phục vụ `dist/web`, chặn IP nội bộ |
| `web/` | web UI: React 19 + Vite + Tailwind v4 + shadcn (base-ui) |
| `scripts/` | `ship.sh` (PR → merge → deploy), `check.sh` (lint, typecheck, build) |
| `deploy/` | unit systemd của production |

## Tài liệu

**[docs/index.md](docs/index.md)** là mục lục. Quy ước sửa code và quy trình ship: [AGENTS.md](AGENTS.md).
