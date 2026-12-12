# seo-check

Soát SEO một website theo tài liệu Google Search Central: crawl như Googlebot (HTML gốc), chấm điểm theo nhóm, liệt kê việc cần sửa kèm link tài liệu. Có CLI tương tác và web UI chạy local.

## Cài

```bash
cd ~/seo-check && pnpm install && pnpm build      # build web UI vào dist/web
ln -sf ~/seo-check/bin/seo-check.mjs ~/.local/bin/seo-check
```

Cần Node ≥ 20.

## Dùng

```bash
seo-check                          # tương tác: nhập URL → chọn phạm vi/tuỳ chọn → menu xem kết quả
seo-check https://example.com      # kiểm cả site (60 trang + 20 URL mẫu từ sitemap), in báo cáo
seo-check page https://example.com/gia   # một trang: SERP preview, heading, vấn đề
seo-check redirect example.com     # 4 biến thể http/https × www có về một URL không
seo-check web                      # web UI ở http://127.0.0.1:4321
seo-check history [host]           # các lần đã kiểm
seo-check rules                    # danh sách luật
```

Tuỳ chọn hay dùng: `--max-pages=150`, `--psi` (Core Web Vitals qua PageSpeed Insights, đặt `PAGESPEED_API_KEY` để có quota), `--keyword="…"`, `--ua=googlebot`, `--skip=id,nhóm`, `--ignore-url=<regex>`, `--md=báo-cáo.md`, `--json`, `--fail-on=error` (CI), `--no-save`.

- Mỗi lần kiểm được lưu ở `~/.local/state/seo-check/<host>/` (đổi bằng `SEO_CHECK_HOME`); lần sau tự so với lần trước: điểm tăng/giảm, luật đã hết, luật mới.
- `.seo-check.json` ở thư mục hiện tại đặt mặc định: `{ "url", "maxPages", "skip", "ignoreUrls", "psi", "keyword" }`.

## Điểm và nhóm

| Nhóm | Gồm |
|---|---|
| Thông tin meta | title, description (độ rộng pixel desktop/mobile), Open Graph, favicon, site name |
| Lập chỉ mục | canonical, noindex, trùng lặp, soft 404 |
| Máy chủ & crawl | HTTP, redirect, HTTPS, robots.txt, sitemap, nén, charset, dung lượng HTML |
| Cấu trúc trang & link | link nội bộ, anchor, độ sâu, URL |
| Chất lượng trang | heading, ảnh alt, viewport, nội dung giả, lỗi PHP lộ ra |
| Đa ngôn ngữ | hreflang, lang |
| Dữ liệu có cấu trúc | JSON-LD hợp lệ, thuộc tính bắt buộc, loại đã bị Google bỏ |
| Hiệu năng | Core Web Vitals (CrUX), Lighthouse, ảnh lazy/kích thước |
| Tìm kiếm AI (điểm riêng) | bot AI Overviews/AI Mode, Copilot, ChatGPT, Perplexity, Claude: robots.txt, WAF, nosnippet, noarchive/ai-grounding |

- Tab **Chỉ số**: phân loại trang crawl, mã HTTP, độ sâu click, số trang trỏ link vào, Internal Link Rank (PageRank nội bộ 0–100), độ phủ structured data, ảnh/CSS/JS lỗi.
- Tab **Tìm kiếm AI**: thẻ trạng thái từng nền tảng (Google AI Overviews/AI Mode, Gemini app, ChatGPT, Perplexity, Claude, Copilot) kèm việc cần làm, chỉ số nội dung (chữ trong HTML gốc, ngày/tác giả bài viết, Organization), bảng bot. Luật chỉ dựa trên tài liệu chính thức (`src/core/ai.mjs` → `AI_DOC`); không cộng vào điểm SEO Google. Không chấm llms.txt (Google: Search không dùng). Số lần AI trích dẫn cần dữ liệu ngoài, chưa có.
- Web: nhập `cafef.vn` rồi Enter là kiểm (tự thêm https://); nút **Kiểm nhanh** cho các site đã kiểm và nút kiểm lại trong Lịch sử.

- Mỗi luật có phần điểm cố định theo mức: Lỗi 3, Cảnh báo 2, Gợi ý 1. Luật đạt được trọn phần; chưa đạt được `phần × 0.5 × (1 − tỉ lệ trang dính)` (luật cấp site: 0). Điểm = Σ được / Σ tối đa × 100, nhóm và Tìm kiếm AI tính y như vậy. Báo cáo ghi `checks` (đạt/tổng luật), mỗi luật chưa đạt có `impact` = số điểm cộng thêm nếu sửa. Không có trang HTML 200 nào (vd trang bắt đầu redirect ra host khác) thì luật theo trang là "không áp dụng", không tính. Dải: ≥ 80 tốt, 40–79 cần cải thiện, < 40 kém.
- Tab **Tổng quan** (mặc định): luật đạt X/Y, việc cần làm ngay (xếp theo điểm cộng), thẻ từng nhóm kèm số liệu, hiệu năng chi tiết (tải HTML/TTFB/dung lượng: TB, trung vị, p90, nhỏ nhất, lớn nhất, trang chậm nhất; PageSpeed nếu bật).
- Điểm là heuristic của tool, không phải số liệu Google. Luật nào Google không đưa ngưỡng thì ghi "heuristic" và để mức Gợi ý.
- Không chấm những thứ Google nói không dùng: số từ tối thiểu, số/thứ tự heading, mật độ từ khoá, meta keywords, `priority`/`changefreq`, `rel=next/prev`, llms.txt.

## Cấu trúc

| Thư mục | Vai trò |
|---|---|
| `src/core/` | lõi, không phụ thuộc Node (chạy được trong Worker): `http` fetch + chuỗi redirect, `robots`, `sitemap`, `parse` (HTML → dữ liệu trang), `crawl`, `rules/` (luật + structured data), `serp` (độ rộng pixel), `keyword`, `psi`, `report` (điểm, nhóm, so sánh, markdown), `stats` (chỉ số, Internal Link Rank), `ai` (bot AI, tín hiệu AI), `audit` (điều phối, trả báo cáo JSON) |
| `src/node/history.mjs` | lưu/đọc lịch sử trên đĩa |
| `src/cli/` | text output, chế độ tương tác (`@clack/prompts`), mở web |
| `src/server/` | HTTP server: `POST /api/audit` (NDJSON tiến độ + báo cáo), `/api/history…`, `.md`, phục vụ `dist/web` |
| `web/` | web UI: React 19 + Vite + Tailwind v4 + shadcn (base-ui) |

## Phát triển

```bash
pnpm dev      # API ở :4320 (tự reload) + Vite ở :5180 (proxy /api)
pnpm check    # oxlint + tsc + vite build
```

Thêm luật: `src/core/rules/index.mjs`, mẫu `rule(id, cat, sev, title, fix, docUrl, (ctx) => findings)`; `ctx.indexable` là trang 200 không noindex và canonical tự trỏ, `ctx.lookup(url)` lấy trang đã crawl/probe. Chỉ thêm luật có căn cứ trong tài liệu Google.

## Deploy

Push lên `main` → `.github/workflows/deploy.yml` chạy trên runner tự host (`~/actions-runner-seo-check`, nhãn `seo-check`): `pnpm check` → chép sang `~/seo-check-prod` → restart `systemctl --user` unit `seo-check-web` (`deploy/seo-check-web.service`, cổng `38417`). Công khai qua cloudflared: `https://seo-check.mihb.site` → `http://127.0.0.1:38417`. Unit bật `SEO_CHECK_BLOCK_PRIVATE=1`: chặn kiểm/crawl IP nội bộ (localhost, LAN, cả khi qua redirect hay DNS). Biến môi trường thêm (vd `PAGESPEED_API_KEY`) đặt trong `~/.config/seo-check.env`.
