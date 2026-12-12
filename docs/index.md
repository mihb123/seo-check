# Tài liệu seo-check

seo-check crawl một website như Googlebot, chấm theo tài liệu Google Search Central rồi trả danh sách việc cần sửa. Cùng một lõi phục vụ CLI và web UI (https://seo-check.mihb.site); báo cáo lưu thành file JSON, không dùng database.

## Bắt đầu từ đâu

| Bạn cần | Đọc |
|---|---|
| Quy tắc bắt buộc khi sửa code, quy trình ship | [AGENTS.md](../AGENTS.md) (CLAUDE.md là symlink) |
| Hiểu hệ thống trong 10 phút | [architecture.md](architecture.md) |
| Chạy local, biến môi trường, deploy | [deployment_guide.md](deployment_guide.md) |
| Thêm hoặc sửa một luật | [feature/rules.md](feature/rules.md) |
| Hiểu điểm số | [feature/scoring.md](feature/scoring.md) |
| Dùng CLI | [feature/cli.md](feature/cli.md) |
| Sửa giao diện | [frontend/index.md](frontend/index.md), [frontend/screens.md](frontend/screens.md) |
| Gọi API, cấu trúc báo cáo JSON | [api_specifications.md](api_specifications.md) |
| Kiểm trước khi PR | [testing.md](testing.md) |

## Sơ đồ tài liệu

### Nền tảng

1. **[techstack.md](techstack.md)** — công nghệ và phiên bản.
2. **[architecture.md](architecture.md)** — tổng thể, ranh giới thư mục, luồng một lượt kiểm, bảo mật.
3. **[api_specifications.md](api_specifications.md)** — endpoint, NDJSON tiến độ, cấu trúc báo cáo.
4. **[deployment_guide.md](deployment_guide.md)** — dev, biến môi trường, CI, deploy, quay lui.
5. **[testing.md](testing.md)** — lint/typecheck/build, kịch bản kiểm tay.

### Tính năng

| File | Nội dung |
|---|---|
| [feature/crawl.md](feature/crawl.md) | HTTP client, robots.txt, sitemap, crawl trang, kiểm link/ảnh/canonical |
| [feature/rules.md](feature/rules.md) | 115 luật theo nhóm, structured data, cách thêm luật |
| [feature/scoring.md](feature/scoring.md) | công thức điểm, nhóm, điểm cộng, dải điểm |
| [feature/ai-search.md](feature/ai-search.md) | bot AI, trạng thái từng nền tảng, chỉ số nội dung |
| [feature/stats-performance.md](feature/stats-performance.md) | chỉ số crawl, Internal Link Rank, hiệu năng, PageSpeed |
| [feature/history.md](feature/history.md) | lưu báo cáo, so với lần trước |
| [feature/cli.md](feature/cli.md) | lệnh, tuỳ chọn, chế độ tương tác, `.seo-check.json` |

### Frontend

- [frontend/index.md](frontend/index.md) — thư mục, quy ước, bẫy.
- [frontend/architecture.md](frontend/architecture.md) — router, dữ liệu, state.
- [frontend/screens.md](frontend/screens.md) — URL → component, từng tab báo cáo.

## Trạng thái tính năng (2026-12-12)

| Nhóm | Trạng thái |
|---|---|
| CLI (tương tác, một lệnh, CI `--fail-on`) | Xong |
| Web UI, lịch sử, so sánh | Xong, đang chạy production |
| Luật SEO + structured data | Xong (115 luật) |
| Tab Tổng quan, điểm theo luật đạt (báo cáo version 3) | Xong |
| Tìm kiếm AI | Xong; số lần AI trích dẫn cần dữ liệu ngoài, chưa có |
| PageSpeed / Core Web Vitals | Xong; production chưa đặt `PAGESPEED_API_KEY` nên quota thấp |
| Chạy lõi trên Cloudflare Worker | Chưa làm (lõi đã giữ không phụ thuộc Node) |
| Test tự động | Chưa có (theo quy ước) |

## Quy ước viết tài liệu

- Tiếng Việt, ngắn, bảng và gạch đầu dòng; code là nguồn đúng, con số phải khớp code.
- Mỗi điều nằm ở một file, chỗ khác link sang. Link luôn tương đối.
- File `feature/*.md` theo khung: Mục tiêu → Phạm vi hiện tại → Code map → Luồng xử lý → Dữ liệu & API → Quy tắc & lưu ý → Còn để lại.
- Thêm luật thì sửa [feature/rules.md](feature/rules.md); đổi endpoint hoặc trường báo cáo thì sửa [api_specifications.md](api_specifications.md); thêm màn hình/tab thì sửa [frontend/screens.md](frontend/screens.md).
- Sơ đồ mermaid phải render được; cập nhật bảng trạng thái khi xong một nhóm việc.
