# Công nghệ

## Lõi, CLI, server

| Công nghệ | Phiên bản | Dùng để |
|---|---|---|
| Node.js | `engines` ≥ 20; CI và production dùng 24 | chạy CLI và server, ESM thuần (`.mjs`), không bước build |
| pnpm | 11.6.0 (`packageManager`) | quản lý gói |
| node-html-parser | 7 | đọc HTML trong `src/core/parse.mjs` |
| undici | 7 | dispatcher chặn IP nội bộ trong `src/server/guard.mjs` |
| @clack/prompts | 0.11 | CLI tương tác |
| picocolors | 1 | màu terminal |

`src/core/` chỉ dùng API web chuẩn (`fetch`, `URL`, `DecompressionStream`…). HTTP server dùng `node:http`, không framework.

## Web UI

| Công nghệ | Phiên bản | Dùng để |
|---|---|---|
| React | 19 | giao diện (SPA) |
| Vite | 8 | dev server, build ra `dist/web` |
| Tailwind CSS | 4 | style, token màu trong `web/src/styles/tokens.css` |
| shadcn (style `base-nova`) + @base-ui/react | 4 / 1.9 | component trong `web/src/components/ui` |
| lucide-react | 1 | icon, xuất lại qua `web/src/components/icons.ts` |
| TypeScript | 7 | chỉ kiểm kiểu phần `web/src` và `vite.config.ts` |

## Dịch vụ ngoài

| Dịch vụ | Dùng để | Bắt buộc |
|---|---|---|
| PageSpeed Insights API v5 | Lighthouse + CrUX khi bật `psi` | không; có `PAGESPEED_API_KEY` thì quota cao hơn |

## Hạ tầng

- Production: máy chủ riêng, service `systemd --user`, công khai qua Cloudflare Tunnel.
- CI: GitHub Actions `ubuntu-latest`; deploy qua runner tự host. Xem [deployment_guide.md](deployment_guide.md).
- Kiểm tĩnh: oxlint, tsc. Chưa có test tự động, xem [testing.md](testing.md).
