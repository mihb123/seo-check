# Tìm kiếm AI

## Mục tiêu

Cho biết nội dung site có được dùng làm nguồn trong câu trả lời AI hay không và cần mở gì. Điểm riêng, không cộng vào điểm SEO.

## Phạm vi hiện tại

- 6 nền tảng: Google AI Overviews/AI Mode, Gemini app, ChatGPT, Perplexity, Claude, Copilot; mỗi nền tảng có trạng thái (sẵn sàng / hạn chế / bị chặn) và việc cần làm.
- 11 bot: robots.txt cho phép hay chặn, và HTTP nhận được khi giả user-agent của bot.
- Chỉ số nội dung: số từ trong HTML gốc, H1+H2, ảnh có alt, video, structured data, ngày/tác giả bài viết, Organization.
- Chỉ chạy khi kiểm nhiều trang (`maxPages` > 1).
- Chưa có: số lần AI trích dẫn (cần dữ liệu ngoài).

## Code map

- `src/core/ai.mjs` — `AI_BOTS`, `AI_DOC`, `probeBots`, `aiProviders`, `aiContent`, `articleInfo`, `aiSignals`.
- `src/core/rules/index.mjs` — 13 luật `cat` = `ai`.
- `web/src/components/report/ai-view.tsx` — tab Tìm kiếm AI.
- `src/cli/text.mjs` → `aiBlock`.

## Luồng xử lý

1. `probeBots`: kiểm robots.txt cho từng bot; tải trang bắt đầu bằng user-agent của bot tìm kiếm và bot do người dùng kích hoạt.
2. `aiSignals`: xem có `llms.txt`, bản Markdown (`Accept: text/markdown`), meta xác minh Google/Bing.
3. Luật `ai` chấm điểm; `aiSummary` ghép trạng thái nền tảng và chỉ số nội dung vào `report.ai`.

| Bot | Loại | Thử HTTP |
|---|---|---|
| Googlebot, Bingbot, OAI-SearchBot, PerplexityBot | tìm kiếm | có |
| Claude-SearchBot | tìm kiếm | không (Anthropic không công bố chuỗi user-agent) |
| ChatGPT-User, Perplexity-User | người dùng hỏi; có thể bỏ qua robots.txt | có |
| Claude-User | người dùng hỏi | không |
| Google-Extended, GPTBot, ClaudeBot | huấn luyện | không |

## Quy tắc & lưu ý

- Chỉ dựa vào tài liệu chính thức trong `AI_DOC`.
- Chặn bot huấn luyện không bị trừ điểm: không ảnh hưởng việc xuất hiện trong câu trả lời. Riêng Google-Extended bị chặn thì Gemini app ở trạng thái "hạn chế".
- Không chấm llms.txt (Google: Search không dùng), chỉ hiện để biết.
- Bot nhận 4xx/5xx trong khi trình duyệt nhận 200 được coi là bị WAF chặn. Đây là phỏng đoán: request xuất phát từ IP của seo-check, WAF cho phép bot theo dải IP vẫn chặn phép thử này.
- Trang mất điều kiện AI Overviews: `nosnippet` hoặc `max-snippet:0`. Mất điều kiện Copilot: `noindex` cho Bingbot, `noarchive` không kèm `nocache`, hoặc `ai-grounding:disallow`.
