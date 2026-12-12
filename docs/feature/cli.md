# CLI

## Mục tiêu

Kiểm SEO từ terminal: tương tác cho người, một lệnh cho script/CI/agent.

## Phạm vi hiện tại

| Lệnh | Việc |
|---|---|
| `seo-check` | tương tác: nhập URL, chọn phạm vi và tuỳ chọn, rồi menu xem kết quả, xuất file, mở web |
| `seo-check <url>` | kiểm cả site, in báo cáo |
| `seo-check page <url>` | một trang: SERP preview, heading, vấn đề |
| `seo-check redirect <url>` | 4 biến thể http/https × www có về một URL không |
| `seo-check web [--port=4321] [--no-open]` | mở web UI |
| `seo-check history [host]` | các lần đã kiểm |
| `seo-check rules` | danh sách luật |
| `seo-check help` | trợ giúp |

## Code map

- `bin/seo-check.mjs` — đọc tham số, chạy lệnh.
- `src/cli/interactive.mjs` — chế độ tương tác.
- `src/cli/text.mjs` — in báo cáo (`fullText`, `pageBlock`, `statsBlock`, `aiBlock`).
- `src/cli/web.mjs` — bật server, mở trình duyệt.

## Tuỳ chọn

Dạng `--tên=giá-trị` (không dùng dấu cách).

| Tuỳ chọn | Mặc định | Ý nghĩa |
|---|---|---|
| `--max-pages` | 60 | số trang crawl |
| `--sitemap-sample` | 20 | số URL mẫu từ sitemap |
| `--concurrency` | 4 | request song song |
| `--psi` | tắt | Core Web Vitals qua PageSpeed |
| `--keyword` | — | kiểm vị trí từ khoá ở trang bắt đầu |
| `--ua` | `default` | `googlebot` hoặc chuỗi user-agent bất kỳ |
| `--only`, `--skip` | — | id luật hoặc `cat`, cách nhau dấu phẩy |
| `--ignore-url` | — | regex URL bỏ khỏi phát hiện; lặp lại được |
| `--limit` | 5 | số URL in cho mỗi vấn đề |
| `--json` | — | in báo cáo JSON ra stdout |
| `--out`, `--md` | — | ghi file JSON / Markdown |
| `--baseline` | lần trước | file JSON để so sánh |
| `--no-save` | — | không lưu lịch sử |
| `--fail-on` | — | `error` hoặc `warning`: thoát mã 1 khi còn luật từ mức đó (tính cả luật AI) |

Dùng trong CI:

```bash
seo-check https://example.com --max-pages=80 --no-save --fail-on=error
```

## `.seo-check.json`

Đặt ở thư mục đang đứng để làm mặc định; tham số dòng lệnh được ưu tiên.

```json
{ "url": "https://example.com", "maxPages": 80, "sitemapSample": 20, "skip": ["hsts-missing"], "ignoreUrls": ["/tag/"], "psi": false, "keyword": "" }
```

Có `url` thì `seo-check` không tham số chạy luôn URL đó thay vì vào chế độ tương tác.

## Quy tắc & lưu ý

- `skip` và `ignoreUrls` trong file được **cộng thêm** vào `--skip`, `--ignore-url`.
- Tiến độ in ra stderr và chỉ khi là terminal, nên `--json` luôn sạch để pipe.
- Thiếu URL khi không có terminal: in trợ giúp, thoát mã 2.
