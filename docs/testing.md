# Kiểm thử

Chưa có test tự động (quy ước: không viết file test trừ khi được yêu cầu). Cổng chất lượng là kiểm tĩnh + build, chạy giống nhau ở local và CI qua `scripts/check.sh`.

| Lớp | Lệnh | Khi nào |
|---|---|---|
| Lint | `make lint` (oxlint `--deny-warnings`) | trong `make check` |
| Typecheck | `make typecheck` (tsc, chỉ phần `web/src`) | trong `make check` |
| Build | `make build` (`vite build`) | trong `make check` |
| Tất cả | `make check` = `scripts/ship.sh check` | bắt buộc trước `ship.sh pr`; CI chạy lại trên PR |
| Soát FE | `fe-check --scan --whole-file web/src` | khi sửa web (công cụ trên máy dev) |
| Chạy thật | `make audit URL=<site>` | khi sửa `src/core/` |
| Sức khoẻ | `make health` | sau deploy (`ship.sh merge` tự làm) |

`check.sh` bỏ qua bước khi không đổi file app (`bin/`, `src/`, `web/`, file cấu hình gốc) và khi cùng nội dung code đã xanh (dấu ở `~/.cache/seo-check-check`). Ép chạy lại: `CHECK_FORCE=1 make check`.

## Kiểm tay sau khi sửa

| Phần | Kịch bản tối thiểu | Tài liệu |
|---|---|---|
| Crawl, luật | `make audit URL=<site có lỗi đó> ARGS="--max-pages=10"` và một site không có lỗi đó | [crawl](feature/crawl.md), [rules](feature/rules.md) |
| Một luật | thêm `--only=<id luật>` vào `ARGS` | [rules](feature/rules.md) |
| Điểm | chạy đủ luật, không bật `--keyword`/`--psi` thì `checks.total` = 102; site không có trang HTML 200 → luật theo trang "không áp dụng" | [scoring](feature/scoring.md) |
| Web | `make dev` → kiểm một site → đi qua từng tab → reload vẫn đúng tab và bộ lọc | [screens](frontend/screens.md) |
| Chặn IP nội bộ | `SEO_CHECK_BLOCK_PRIVATE=1 make web`, kiểm `http://127.0.0.1` → báo lỗi | [architecture](architecture.md#5-bảo-mật) |

Thử mà không đụng lịch sử thật: đặt `SEO_CHECK_HOME=<thư mục tạm>`.
