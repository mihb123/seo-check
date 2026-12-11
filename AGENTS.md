# seo-check — quy ước cho agent

Đọc `README.md` trước (lệnh, cấu trúc, cách chấm điểm).

- Lõi `src/core/` không import `node:*` (để sau chạy được trên Cloudflare Worker); thứ cần đĩa/tiến trình đặt ở `src/node/`, `src/cli/`, `src/server/`.
- Luật mới phải dẫn link tài liệu Google Search Central; ngưỡng Google không công bố thì đánh dấu heuristic, mức `info`. Không chấm điểm các mục Google nói không dùng (README → "Điểm và nhóm").
- Web UI: shadcn (base-ui) trong `web/src/components/ui` (`pnpm dlx shadcn@latest add <tên>`), icon qua `@/components/icons`, màu chỉ dùng token trong `web/src/styles/tokens.css` (mỗi nhóm token một dòng chú thích vai trò). Chuỗi giao diện tiếng Việt.
- Không thêm comment/docstring trong code. Không viết file test trừ khi được yêu cầu.
- Kiểm trước khi bàn giao: `pnpm check` và `fe-check --scan --whole-file web/src` khi sửa web; chạy thật `seo-check <url>` khi sửa lõi.
