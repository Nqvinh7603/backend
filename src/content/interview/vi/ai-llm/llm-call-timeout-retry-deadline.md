---
title: "Service gọi LLM ngay trong request của người dùng: đặt timeout và retry thế nào?"
level: mid
access: pro
order: 220
subtopic: llm-calls
tags: [llm, timeout, retry-backoff, spring-ai]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-streaming-sse-vs-async-job, llm-provider-outage-fallback, timeout-retry-backoff-jitter]
---

## Trả lời ngắn

Đặt **một deadline tổng** cho request (ví dụ 15 s), **timeout mỗi lời gọi LLM nhỏ hơn nó**, và giữ **một lớp retry** sao cho **số lần thử × timeout < deadline**. Điểm riêng của LLM: một lời gọi mất **tới hàng chục giây**, SDK và Spring AI **đã retry sẵn**, và mỗi lần thử là **trả tiền token lại**. Quy tắc retry chung ở câu [Timeout, retry, backoff và jitter](/interview/microservices/timeout-retry-backoff-jitter/); bulkhead và fallback ở câu [Provider LLM chậm và trả 429](/interview/ai-llm/llm-provider-outage-fallback/).

## 1. Vì sao cấu hình mặc định nguy hiểm?

- Thời gian trả lời tăng theo số token sinh ra: **1–60 s**, không phải 50 ms.
- **Retry nằm ở nhiều lớp**:
  - SDK chính thức của Anthropic mặc định **thử lại 2 lần**.
  - Spring AI 2.1 có `spring.ai.retry.*` (mặc định **10 lần**, chờ từ 2 s, nhân 5, tối đa 3 phút) và `spring.ai.openai.max-retries` của client.
  - Chồng thêm `@Retryable` là số lần gọi **nhân lên**.
- Mỗi lần thử là **trả tiền token lại**.

## 2. Cấu hình gọn thế nào?

```properties
spring.ai.openai.timeout=10s
spring.ai.openai.max-retries=0          # tắt retry ở client
spring.ai.retry.max-attempts=2          # chỉ giữ một lớp
spring.ai.retry.backoff.initial-interval=500ms
spring.ai.retry.backoff.max-interval=2s
spring.ai.retry.on-client-errors=false  # 4xx không retry
```

## 3. Còn cần gì nữa?

- **Streaming**: đặt timeout cho **token đầu tiên** (ví dụ 5 s) và cho **khoảng lặng giữa hai chunk**, thay vì một read timeout cho cả câu trả lời dài.
- **Kiểm lý do dừng**: câu trả lời bị cắt vì giới hạn token vẫn là **HTTP 200** nhưng không phải thành công.
- **429 do hết hạn mức chi tiêu tháng** không có `retry-after` và sẽ lỗi mãi: giới hạn số lần thử sau 429.

## Tóm tắt

- Deadline tổng, timeout mỗi call nhỏ hơn.
- Một lớp retry, theo `retry-after`; mỗi lần thử là tiền.
- Streaming: timeout token đầu và khoảng lặng; kiểm finish reason.

## Câu hỏi nối tiếp

- **Gọi lâu hơn 30 s?** Chuyển thành job bất đồng bộ (202 + poll hoặc webhook).
- **Điều gì ghi điểm?** Đếm được số lần gọi tối đa khi các lớp retry chồng nhau.
- **Bẫy:** "Retry nhiều cho chắc." Đúng với API rẻ, sai với API tính tiền theo token và chậm hàng chục giây.

::::deep[Đếm số lần gọi khi retry chồng nhau]
Mặc định: SDK client thử 1 + 2 = 3 lần, Spring AI retry 10 lần bọc ngoài, `@Retryable` 3 lần bọc ngoài nữa: tối đa 3 × 10 × 3 = **90 lời gọi** cho một request người dùng, mỗi lời gọi có thể 30 giây và tính tiền token. Với backoff tới 3 phút, request có thể treo hàng chục phút. Giữ một lớp, đặt `max-attempts` để `max-attempts × timeout + tổng backoff < deadline`.
::::
