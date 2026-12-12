# Điểm số

## Mục tiêu

Cho một con số 0–100 ổn định và biết sửa luật nào được cộng bao nhiêu điểm. Đây là heuristic của tool, không phải số liệu Google.

## Phạm vi hiện tại

- Điểm tổng, điểm từng nhóm, điểm riêng cho [tìm kiếm AI](ai-search.md) (không cộng vào điểm tổng).
- Mỗi luật chưa đạt có `impact` = số điểm cộng thêm nếu sửa hết.

## Code map

- `src/core/report.mjs` — `score()`, `GROUPS`, `POINTS`, `SITE_RULES`, `band()`, `toMarkdown()`.
- `web/src/lib/format.ts` → `band()` — cùng dải điểm ở web.

## Cách tính

| Mức | Phần điểm |
|---|---|
| Lỗi | 3 |
| Cảnh báo | 2 |
| Gợi ý | 1 |

- Luật đạt: được trọn phần.
- Luật theo trang chưa đạt: `phần × 0,5 × (1 − tỉ lệ trang dính)`.
- Luật cấp site (`SITE_RULES`) chưa đạt: 0.
- Điểm = tổng được / tổng tối đa × 100, làm tròn. Nhóm tính y như vậy trong phạm vi nhóm.

Ví dụ: cảnh báo dính 5/20 trang được 2 × 0,5 × 0,75 = 0,75 phần, mất 1,25 phần.

| Dải | Điểm |
|---|---|
| Tốt | ≥ 80 |
| Cần cải thiện | 40–79 |
| Kém | < 40 |

## Quy tắc & lưu ý

- Không có trang HTML 200 nào (vd trang bắt đầu redirect ra host khác): luật theo trang là "không áp dụng" (`na`), không tính vào điểm.
- Tỉ lệ trang dính tính trên số trang HTML 200, không phải số trang index được.
- Dùng `--only`/`--skip` thì điểm chỉ tính trên các luật còn lại, không so được với lượt chạy đủ.
- Đổi công thức thì tăng `version` trong `src/core/audit.mjs` và ngưỡng ở `compare()` để báo cáo cũ được ghi "cách tính điểm đã đổi" ([history.md](history.md)).
