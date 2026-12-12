# Lịch sử và so sánh

## Mục tiêu

Theo dõi điểm theo thời gian và thấy ngay luật nào đã hết, luật nào mới xuất hiện.

## Phạm vi hiện tại

- Mỗi lượt kiểm lưu một file JSON; CLI và web dùng chung.
- Tự so với lần gần nhất **cùng URL và cùng phạm vi** (một trang hoặc cả site).
- Chưa có: xoá, giới hạn số lượng, backup, biểu đồ điểm.

## Code map

- `src/node/history.mjs` — `save`, `list`, `load`, `previous`, `stateDir`.
- `src/core/report.mjs` → `compare()`.
- `src/server/index.mjs` — `/api/history…` ([API](../api_specifications.md)).
- `web/src/components/history-list.tsx` — danh sách; tab So sánh nằm trong `report-view.tsx`.

## Luồng xử lý

1. Kiểm xong, `previous(report)` tìm lần gần nhất cùng host, cùng URL, cùng phạm vi.
2. `compare()` trả điểm cũ, `delta`, `fixed` (đã hết), `added` (mới), `changed` (đổi số chỗ).
3. `save()` ghi `<thư mục lịch sử>/<host>/<thời điểm>.json`, vd `2026-12-12T03-19-03-787Z.json`; tên file bỏ đuôi là `id`.

## Quy tắc & lưu ý

- Thư mục: `~/.local/state/seo-check`, đổi bằng `SEO_CHECK_HOME` ([biến môi trường](../deployment_guide.md#2-biến-môi-trường)).
- So với báo cáo version < 3 thì có cờ `rescored`, giao diện ghi "cách tính điểm đã đổi".
- CLI: `--no-save` không lưu; `--baseline=<file.json>` so với file chỉ định thay vì lần trước.
- `list()` đọc và parse toàn bộ file JSON mỗi lần gọi, sẽ chậm dần khi lịch sử nhiều.
- Trên production, lịch sử của mọi người dùng là chung và công khai.
