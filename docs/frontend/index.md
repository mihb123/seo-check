# Frontend

SPA React trong `web/`, build ra `dist/web`, do `src/server` phục vụ. Đọc thêm: [architecture.md](architecture.md) (router, dữ liệu, state), [screens.md](screens.md) (màn hình → file).

## Thư mục

```text
web/index.html                 đặt theme trước khi vẽ để không nháy
web/src/main.tsx, App.tsx      khởi động, header, chọn màn hình theo URL
web/src/components/            form kiểm, lịch sử, vòng điểm, SERP preview, nhãn mức
web/src/components/report/     màn báo cáo, mỗi tab một file
web/src/components/ui/         shadcn (base-ui), thêm bằng CLI
web/src/components/icons.ts    nơi duy nhất import lucide-react
web/src/lib/                   api, router, types, format, utils
web/src/styles/tokens.css      mã màu sáng/tối; index.css nối token vào Tailwind
```

## Quy ước

- Thêm component: `pnpm dlx shadcn@latest add <tên>`. Icon mới: xuất thêm ở `icons.ts`.
- Màu: class theme (`bg-surface`, `text-muted-foreground`, `text-danger`, `bg-warning-soft`…), không mã màu cứng.
- Số, ngày, dung lượng: hàm trong `lib/format.ts` (ngày `dd/mm/yyyy hh:mm`, số theo `vi-VN`).
- Khung nội dung tối đa 1340px; trang đầu `max-w-3xl`.
- Trạng thái người dùng chọn (tab, lọc, sắp xếp, trang) để trên URL bằng `useQueryState`.

## Bẫy

- Nút là link: base-ui dùng `render={<a … />}`, không có `asChild`.
- Trường mới trong báo cáo phải để tuỳ chọn (`?`) ở `lib/types.ts`: báo cáo cũ trong lịch sử không có.
- Đổi cấu trúc báo cáo ở `src/core/` thì sửa `lib/types.ts` bằng tay; tsc không kiểm phần `.mjs`.
