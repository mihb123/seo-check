# Kiến trúc frontend

## 1. Router

`web/src/lib/router.ts` tự viết trên History API, không dùng thư viện.

| Hàm | Dùng để |
|---|---|
| `useLocation()` | `{ pathname, params }`, tự cập nhật khi URL đổi |
| `navigate(to, { replace })` | chuyển trang; không `replace` thì cuộn lên đầu |
| `useQueryState(key, fallback)` | state nằm trên query string; bằng giá trị mặc định thì bỏ khỏi URL |

## 2. Dữ liệu

`web/src/lib/api.ts` gọi `/api/*` cùng origin; dev thì Vite proxy sang `:4320`.

```mermaid
sequenceDiagram
  participant F as AuditForm
  participant S as Server
  participant A as App
  participant R as ReportView
  F->>S: POST /api/audit
  S-->>F: NDJSON progress (nhiều dòng)
  S-->>F: report + compare
  F->>A: onDone, lưu vào cache
  A->>R: mở /r/host/id bằng cache
  Note over R: mở thẳng link thì tải GET /api/history/host/id
```

- Báo cáo nằm trọn trong một JSON (tối đa 500 trang), nên lọc, sắp xếp, phân trang đều làm ở client.
- Cache báo cáo chỉ ở state của `App`, mất khi reload và được tải lại từ lịch sử.

## 3. Trạng thái

| Trạng thái | Ở đâu |
|---|---|
| Tab, nhóm, mức, luật đang chọn, trang đang mở | query string ([screens.md](screens.md)) |
| Tìm, sắp xếp, phân trang bảng Trang | query string; ô tìm debounce 500 ms |
| Sáng/tối | `localStorage["seo-check-theme"]`, mặc định theo hệ điều hành |
| Tuỳ chọn form kiểm | state của `AuditForm`, không lưu |

## 4. Build

- `pnpm build` → `dist/web`; file trong `assets/` được cache 1 năm, `index.html` không cache.
- Không có đăng nhập, PWA hay service worker.
