# Chỉ số và hiệu năng

## Mục tiêu

Cho số liệu nền của site (cấu trúc link, mã HTTP, tốc độ) bên cạnh danh sách vấn đề.

## Phạm vi hiện tại

- Phân loại trang, mã HTTP, độ sâu click, số trang trỏ link vào, Internal Link Rank, độ phủ structured data, ảnh/CSS/JS lỗi.
- Thời gian tải HTML, TTFB, dung lượng: trung bình, trung vị, p90, nhỏ nhất, lớn nhất, 5 trang đứng đầu.
- PageSpeed Insights (tuỳ chọn): Lighthouse và CrUX cho mobile + desktop, chỉ đo trang bắt đầu.

## Code map

- `src/core/stats.mjs` — `siteStats`, `linkRank`, `perfStats`.
- `src/core/psi.mjs` — `runPsi`, `psiRules`.
- `src/core/report.mjs` — `perfLines`, `statsMarkdown` (CLI và Markdown).
- `web/src/components/report/stats-view.tsx`, `overview.tsx` (`PerfCard`).

## Cách tính

| Chỉ số | Cách tính |
|---|---|
| Trang "ổn" | index được và không dính lỗi/cảnh báo nào (gợi ý không tính) |
| Trang "không index" | 200 nhưng noindex hoặc canonical trỏ nơi khác |
| Internal Link Rank | PageRank trên link nội bộ: hệ số 0,85, 40 vòng, bỏ link `nofollow`, gộp redirect và canonical; chia theo trang cao nhất, thang 1–100 |
| Số trang trỏ link vào | đếm trang nguồn khác nhau, chia bậc 0, 1, 2–5, 6–15, 16+ |
| Hiệu năng | chỉ trang HTML 200 không redirect; dung lượng tính sau giải nén |

Ngưỡng Core Web Vitals (CrUX p75, theo Google):

| Chỉ số | Tốt | Kém |
|---|---|---|
| LCP | ≤ 2,5 s | > 4 s |
| INP | ≤ 200 ms | > 500 ms |
| CLS | ≤ 0,1 | > 0,25 |

## Quy tắc & lưu ý

- `cwv-field` (cảnh báo) dùng dữ liệu người dùng thật; trang không đủ dữ liệu thì lấy của cả origin (`fieldScope: "origin"`). `cwv-lab` chỉ là gợi ý.
- PageSpeed lỗi không làm hỏng lượt kiểm: thành luật `psi-error` (gợi ý). Timeout 120 giây mỗi lần gọi, chạy lần lượt mobile rồi desktop.
- Link Rank chỉ phản ánh phần đã crawl; tăng `maxPages` để chính xác hơn.
- TTFB đo từ máy chạy seo-check, không phải từ người dùng thật.
