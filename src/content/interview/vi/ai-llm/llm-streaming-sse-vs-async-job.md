---
title: "Khi nào stream câu trả lời LLM qua SSE, khi nào làm job bất đồng bộ?"
level: mid
access: pro
order: 210
subtopic: llm-calls
tags: [llm, streaming, sse, async-job]
posts: [goi-llm-tu-backend, rest-api-async-job-va-idempotency-key]
related: [llm-call-timeout-retry-deadline, llm-reduce-latency-p99]
quiz:
  question: "Bạn stream câu trả lời LLM qua SSE. Giữa chừng provider lỗi. Client thấy gì, và cần làm gì?"
  options:
    - "HTTP 500, nên client chỉ cần kiểm status code như thường"
    - "Status đã là 200; cần timeout giữa chunk và kiểm lý do dừng"
    - "Không thấy gì, vì SSE tự retry đoạn bị mất từ provider"
    - "HTTP 504 từ Nginx, vì Nginx luôn đệm hết stream"
  answer: 1
  why: "Header 200 đã gửi trước khi lỗi xảy ra, nên câu bị cắt vẫn là HTTP 200; phải có timeout giữa hai chunk, kiểm lý do dừng và lưu trạng thái bị cắt. Nginx còn phải tắt buffering để stream chạy."
  wrong:
    - "Dòng status 200 đã gửi đi từ lúc bắt đầu stream, không đổi lại thành 500 được nữa."
    - "SSE chỉ có việc trình duyệt tự nối lại với server của bạn; phần provider chưa sinh thì không ai phát lại."
    - "Nginx đệm theo mặc định nhưng tắt được, và khi stream đã chạy thì status gửi đi vẫn là 200."
---

## Trả lời ngắn

Người dùng ngồi đọc dần và xong dưới khoảng 30 giây thì stream qua SSE. Tác vụ dài hơn, hoặc cần JSON trọn vẹn mới dùng được, thì làm job bất đồng bộ.

```mermaid
flowchart TD
  Q["Output ngắn?"] -->|"có"| S["Gọi đồng bộ"]
  Q -->|"không"| R["Người đọc dần,<br/>dưới ~30 s?"]
  R -->|"có"| E["Stream SSE"]
  R -->|"không: JSON, batch"| J["Job async:<br/>202 + poll, webhook"]
```

**3 ý phải nói:**

1. Stream không giảm tổng thời gian.
2. Lỗi giữa chừng vẫn là HTTP 200.
3. Lưu cả câu trả lời bị cắt.

## 1. Chọn SSE hay job bất đồng bộ

Phân loại một ticket chỉ ra vài chữ, gọi đồng bộ là đủ. Khung chat thì câu trả lời dài, có người nhìn màn hình, nên stream để họ đọc dần từ những chữ đầu.

Đọc một hợp đồng 80 trang rồi xuất JSON thì khác, nửa đoạn JSON không ai dùng được. Trả `202` kèm mã job, client hỏi lại sau hoặc nhận webhook. Đổi lại phải lưu trạng thái job và dọn job kẹt, nên đừng dùng cho việc mất ba giây.

## 2. Xử lý lỗi giữa lúc stream

Server đã gửi `HTTP 200` từ lúc bắt đầu stream, nên provider lỗi cũng không đổi thành 500 được. Client chỉ thấy chữ ngừng chạy. Phải tự lo ba việc:

- Đặt timeout cho khoảng lặng giữa hai chunk.
- Kiểm lý do dừng, và gửi một sự kiện lỗi riêng trong luồng.
- Tắt buffering ở Nginx (`proxy_buffering off`), nếu không client có thể nhận toàn bộ ở cuối.

## 3. Lưu câu trả lời bị cắt

Gom chunk ở server. Stream xong thì lưu với trạng thái `COMPLETE`, bị cắt thì lưu `TRUNCATED`. Khi người dùng tải lại trang, họ thấy đúng phần đã đọc kèm nút tạo lại.

## Câu hỏi nối tiếp

- **Tự retry giữa chừng được không?** Khó, vì lần sinh mới ra câu khác, không nối vào nửa đã gửi. Để người dùng bấm tạo lại.
- **Sao không dùng WebSocket?** Ở đây chỉ server gửi xuống, SSE chạy trên HTTP thường là đủ.
- **Bẫy:** Client chỉ kiểm status code. Câu trả lời cụt vẫn là 200, nên nó được hiện và lưu như một câu hoàn chỉnh.
