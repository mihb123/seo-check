# Màn hình

| URL | File |
|---|---|
| `/` | `App.tsx` + `audit-form.tsx` + `history-list.tsx` |
| `/?url=<url>&run=1` | như trên, tự chạy kiểm ngay (nút "Kiểm lại") |
| `/r/<host>/<id>` | `report/report-view.tsx` |

## Trang đầu

| Phần | File | Ghi chú |
|---|---|---|
| Form kiểm | `audit-form.tsx` | tự thêm `https://`; cả website hoặc một trang; 20/60/150/300 trang; từ khoá, PageSpeed, giả Googlebot. Chọn "Một trang" đang vẫn crawl tới 60 trang: [#6](https://github.com/mihb123/seo-check/issues/6) |
| Kiểm nhanh | `audit-form.tsx` → `useRecentSites` | 8 site kiểm gần nhất |
| Lần kiểm gần đây | `history-list.tsx` | 20 dòng, có nút kiểm lại |

## Báo cáo (`?tab=`)

File nằm trong `web/src/components/report/`.

| `tab` | Tên | File | Query khác | Tài liệu |
|---|---|---|---|---|
| `overview` (mặc định) | Tổng quan | `overview.tsx` | | [scoring](../feature/scoring.md) |
| `tasks` | Việc cần làm | `task-list.tsx` | `group`, `sev` (`error`, `warning`, `info`, `passed`), `rule` | [rules](../feature/rules.md) |
| `pages` | Trang | `pages-table.tsx` | `q`, `show` (`issues`, `noindex`, `error`), `sort`, `size`, `p` | [crawl](../feature/crawl.md) |
| `ai` | Tìm kiếm AI | `ai-view.tsx` | `aisev` | [ai-search](../feature/ai-search.md) |
| `stats` | Chỉ số | `stats-view.tsx` | bấm cột để lọc tab Trang | [stats-performance](../feature/stats-performance.md) |
| `site` | Website | `site-info.tsx` | | [crawl](../feature/crawl.md) |
| `compare` | So sánh | `report-view.tsx` | chỉ hiện khi có lần trước | [history](../feature/history.md) |
| `history` | Lịch sử | `history-list.tsx` | chỉ site đang xem | [history](../feature/history.md) |

- `?page=<url>` mở ngăn chi tiết trang (`page-sheet.tsx`, có `serp-preview.tsx`) trên mọi tab.
- Tab Tìm kiếm AI ẩn khi báo cáo chỉ có một trang.
- Thêm tab: `TabsTrigger` + `TabsContent` trong `report-view.tsx`, component mới trong `report/`, rồi cập nhật bảng này.
