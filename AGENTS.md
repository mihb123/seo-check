# seo-check — quy ước cho agent

Mục lục tài liệu: `docs/index.md` (kiến trúc, API, từng tính năng trong `docs/feature/`). Chạy local, biến môi trường, deploy: `docs/deployment_guide.md`. Lệnh thường dùng: `make help`.

## Quy trình mỗi yêu cầu (bắt buộc, tự làm không cần hỏi)

```bash
scripts/ship.sh new feat/<tên-ngắn>   # branch mới từ origin/main; đang ở branch khác main thì làm tiếp trên đó
scripts/ship.sh check                  # lint (oxlint) + typecheck (tsc) + build (vite build)
scripts/ship.sh pr "feat(rules): ..." "type:feature,area:rules" "Closes #12 ..." <file của mình…>
scripts/ship.sh merge                  # chờ CI xanh, squash merge, chờ workflow deploy rồi kiểm production
```

- Không push thẳng `main`. Không tạo worktree riêng cho từng yêu cầu; hai session cùng làm thì sửa chung branch, ai xong trước ship phần mình trước (chỉ đưa file của mình vào `ship.sh pr`). Không commit/revert/stash thay đổi của session khác.
- CI đỏ thì sửa trên branch đó rồi `ship.sh merge` lại; không merge khi đỏ.
- CI chạy GitHub-hosted `ubuntu-latest`. Không cho workflow `pull_request` chạy trên runner tự host (repo public).
- Đổi luật, cách tính điểm, endpoint, màn hình thì cập nhật tài liệu tương ứng trong `docs/` (quy ước ở cuối `docs/index.md`).

## Quy ước code

- Lõi `src/core/` không import `node:*` (để sau chạy được trên Cloudflare Worker); thứ cần đĩa/tiến trình đặt ở `src/node/`, `src/cli/`, `src/server/`.
- Luật mới phải dẫn link tài liệu Google Search Central (luật AI: tài liệu chính thức của nền tảng); ngưỡng Google không công bố thì thêm vào `HEURISTIC`, mức `info`. Không chấm điểm các mục Google nói không dùng (`docs/feature/rules.md`).
- Web UI: shadcn (base-ui) trong `web/src/components/ui` (`pnpm dlx shadcn@latest add <tên>`), icon qua `@/components/icons`, màu chỉ dùng token trong `web/src/styles/tokens.css` (mỗi nhóm token một dòng chú thích vai trò). Chuỗi giao diện tiếng Việt.
- Không thêm comment/docstring trong code. Không viết file test trừ khi được yêu cầu. Commit, PR, docs viết tiếng Việt.
- Kiểm trước khi ship: `make check`; thêm `fe-check --scan --whole-file web/src` khi sửa web; chạy thật `make audit URL=<site>` khi sửa lõi.

## Issue và label

Phát hiện lỗi ngoài phạm vi thì tạo issue, không sửa lan man:

```bash
scripts/ship.sh issue "[bug] <mô tả ngắn>" "type:bug,area:<phần>,P2" "<tái hiện, mong đợi, thực tế, file:dòng>"
```

- Luôn gắn 1 `type:*` (bug, feature, enhancement, perf, refactor, docs, test, chore) + ≥1 `area:*` (crawl, rules, report, ai, cli, server, ui, infra) + `P0`/`P1`/`P2` nếu là bug.
- Chọn việc theo `P0` → `P1` → `P2`. Issue có `status:needs-user` hoặc `status:blocked`: không tự làm.
- PR gắn label như issue và ghi `Closes #<n>`.
