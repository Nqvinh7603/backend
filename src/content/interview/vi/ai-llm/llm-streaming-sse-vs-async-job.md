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

**Stream qua SSE** khi người dùng **đọc dần văn bản**, xong **dưới ~30 giây**; **job bất đồng bộ** khi tác vụ dài hoặc cần **kết quả trọn vẹn**.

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

## 1. Ba cách so với nhau thế nào?

Giống nhận tin: gọi điện kể dần (stream), gửi thư và chờ hồi âm (job), hay nhắn một tin ngắn (đồng bộ).

| Cách | Hợp khi |
|---|---|
| Đồng bộ | output ngắn, vài giây |
| Stream SSE | văn bản đọc dần, dưới ~30 giây |
| Job bất đồng bộ | tác vụ dài, cần JSON trọn vẹn, chạy hàng loạt |

## 2. Stream có những bẫy gì?

- Header 200 đã gửi trước khi lỗi xảy ra, nên câu bị cắt vẫn là HTTP 200.
- Cần timeout cho khoảng lặng giữa hai chunk và kiểm lý do dừng.
- Nginx phải tắt buffering (`proxy_buffering off`), nếu không client nhận một cục ở cuối.

## 3. Lưu lịch sử khi stream thế nào?

Gom chunk ở server, lưu khi stream kết thúc **hoặc bị cắt**, kèm trạng thái `COMPLETE` hay `TRUNCATED`.

## Câu hỏi nối tiếp

- **Retry giữa chừng được không?** Khó, vì đã gửi nửa câu; thường để người dùng bấm tạo lại.
- **SSE khác WebSocket gì?** SSE một chiều server → client, đơn giản, đủ cho stream câu trả lời.
- **Bẫy:** "Stream lỗi thì client nhận mã 500." Header 200 đã đi rồi; phải báo lỗi trong luồng dữ liệu.
