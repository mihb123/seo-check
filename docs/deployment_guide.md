# Cài đặt và triển khai

## Yêu cầu

- Node 24 + pnpm (`make install` tự `corepack enable pnpm` nếu thiếu).
- Ship PR: `gh` đã đăng nhập.

## 1. Môi trường dev

```bash
make setup        # pnpm install + build web UI + lệnh seo-check trong ~/.local/bin
make dev          # API http://127.0.0.1:4320 (tự reload) + Vite http://localhost:5180 (proxy /api)
```

| Lệnh | Việc |
|---|---|
| `make audit URL=example.com ARGS="--max-pages=10"` | kiểm một site bằng code đang sửa, không lưu lịch sử |
| `make web` | build rồi chạy như production ở :4321 (`PORT=` để đổi) |
| `make check` | lint + typecheck + build như CI ([testing.md](testing.md)) |
| `make health` | kiểm production; `HEALTH_URL=http://127.0.0.1:4321` cho local |
| `make ps`, `make logs` | trạng thái, log service (chạy trên máy chủ) |
| `make deploy` | deploy lại `main` |

## 2. Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PAGESPEED_API_KEY` | — | key Google cho PageSpeed Insights; thiếu thì quota rất thấp |
| `SEO_CHECK_PORT` | `4321` | cổng web UI (cờ `--port` được ưu tiên) |
| `SEO_CHECK_BLOCK_PRIVATE` | tắt | `1`: chặn kiểm/crawl IP nội bộ. **Bắt buộc bật khi công khai web** ([architecture.md](architecture.md#5-bảo-mật)) |
| `SEO_CHECK_HOME` | `$XDG_STATE_HOME/seo-check`, thường là `~/.local/state/seo-check` | thư mục lịch sử |

Biến của script: `SITE_URL` (`ship.sh`, mặc định `https://seo-check.mihb.site`); `CHECK_ALL=1`, `CHECK_FORCE=1`, `CHECK_FILES` (`check.sh`, xem [testing.md](testing.md)).

## 3. CI và production

```mermaid
flowchart LR
  pr["ship.sh pr<br/>commit + push + gh pr create"] --> ci["ci.yml trên ubuntu-latest<br/>check.sh lint, typecheck, build"]
  ci -->|"xanh"| merge["ship.sh merge<br/>squash merge"]
  merge --> dep["deploy.yml trên runner tự host"]
  dep --> chk["pnpm check"]
  chk --> cp["rsync sang ~/seo-check-prod"]
  cp --> sv["restart seo-check-web.service"]
  sv --> hz["health /api/rules"]
```

| Thành phần | Giá trị |
|---|---|
| Runner | `~/actions-runner-seo-check`, nhãn `seo-check`, lấy Node mới nhất trong `~/.nvm` |
| Thư mục chạy | `~/seo-check-prod` (đổi bằng biến Actions `PROD_DIR`); bị ghi đè mỗi lần deploy |
| Service | `systemd --user` unit `seo-check-web`, mẫu `deploy/seo-check-web.service`, cổng `38417` |
| Biến môi trường thêm | `~/.config/seo-check.env` (không bắt buộc; hiện chưa tạo) |
| Công khai | cloudflared: `https://seo-check.mihb.site` → `http://127.0.0.1:38417` |

- `deploy.yml` chạy khi push `main`; commit chỉ đổi file `.md` thì không deploy.
- Đặt key PageSpeed: ghi `PAGESPEED_API_KEY=…` vào `~/.config/seo-check.env`, `chmod 600`, rồi `systemctl --user restart seo-check-web`.
- Lịch sử nằm ngoài thư mục deploy nên không mất khi deploy; chưa có backup.
- Quay lui: revert commit trên branch mới rồi `ship.sh pr` + `ship.sh merge`.
