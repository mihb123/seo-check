# Crawl

## Mục tiêu

Đọc website như Googlebot: lấy HTML gốc (không chạy JavaScript), tôn trọng robots.txt, gom dữ liệu cho các luật.

## Phạm vi hiện tại

- Crawl link nội bộ cùng host (tính cả cổng) từ trang bắt đầu, cộng mẫu URL rải đều từ sitemap.
- Kiểm thêm link chưa crawl, ảnh/CSS/JS, URL canonical/hreflang, soft 404, biến thể URL, favicon.
- Chưa có: render JavaScript, crawl nhiều subdomain, hẹn giờ crawl.

## Code map

- `src/core/crawl.mjs` — `crawl()` điều phối; `canonicalOf`, `noindexOf`, `robotsDirectives`, `imageSize`.
- `src/core/http.mjs` — `createClient()`: fetch, redirect, cache, giới hạn song song; `UA`.
- `src/core/robots.mjs` — `parseRobots`, `isAllowed`.
- `src/core/sitemap.mjs` — `loadSitemaps`, `parseSitemap`.
- `src/core/parse.mjs` — `extract()`: HTML → `facts` (meta, link, heading, ảnh, JSON-LD, số từ…).
- `src/core/rules/index.mjs` → `prepare()` — tính `noindex`, `canonical`, `indexable` cho từng trang.

## Luồng xử lý

1. Đọc `robots.txt`, rồi sitemap khai trong đó (không có thì thử `/sitemap.xml`).
2. Đưa trang bắt đầu và mẫu sitemap vào hàng đợi; crawl theo lô 8 trang, ưu tiên trang nông, tới khi đủ `maxPages`.
3. Tính lại độ sâu bằng BFS từ trang bắt đầu; trang không có đường link tới thì độ sâu = `null`.
4. Kiểm link nội bộ chưa crawl bằng `HEAD` (405/501/lỗi kết nối thì thử `GET`).
5. Kiểm ảnh/CSS/JS cùng domain gốc, gồm subdomain (thêm trường hợp 403 cũng thử `GET`).
6. Tải URL canonical/hreflang chưa crawl.
7. Thử URL ngẫu nhiên (soft 404), bản `http://`, bản www/không-www, thêm/bớt `/` cuối, đường dẫn viết hoa, favicon.
8. Đo lại TTFB tuần tự, mỗi trang 3 lần, cho tối đa 10 trang chậm nhất vượt 800 ms; lấy trung vị. Chưa tới nửa số đó còn chậm thì bỏ qua các trang chậm còn lại (mới đo 1 lần).

## Giới hạn

| Mục | Giá trị |
|---|---|
| Trang crawl | 60 (đổi bằng `maxPages`; API tối đa 500) |
| Mẫu sitemap | 20 URL |
| File sitemap | 30 |
| Link chưa crawl / asset / canonical+hreflang | 200 / 200 / 150 |
| Request song song | 4 (`--concurrency`) |
| Timeout mỗi request | 20 giây |
| Thử lại khi lỗi kết nối | 1 lần (không thử lại khi timeout) |
| Redirect tối đa | 10 bước |
| HTML đọc tối đa | 16 MB |

## Quy tắc & lưu ý

- **Trang index được** = HTTP 200, là HTML, không redirect, không noindex, canonical trống hoặc trỏ chính nó.
- robots.txt: chọn user-agent khớp dài nhất, **gộp mọi nhóm** cùng user-agent đó; đường dẫn khớp dài nhất thắng, bằng nhau thì `Allow` thắng.
- Canonical chỉ tính khi nằm trong `<head>` hợp lệ; thẻ lạ trong `<head>` làm các thẻ sau bị coi là nằm ngoài (luật `head-broken`).
- Trang bắt đầu luôn được tải kể cả khi robots.txt chặn (có luật `robots-blocks-home`).
- `linkStatus`, `assetStatus`, `inlinks`, `blocked` là `Map`/`Set`, chỉ dùng trong lõi, không có trong báo cáo JSON.
- Huỷ giữa chừng: truyền `signal` vào `audit()`; mọi request dừng và `audit()` ném lỗi.
