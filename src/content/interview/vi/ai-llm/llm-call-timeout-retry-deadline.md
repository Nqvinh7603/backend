---
title: "Service gọi LLM ngay trong request của người dùng: đặt timeout và retry thế nào?"
level: senior
access: pro
order: 120
subtopic: llm-calls
tags: [llm, timeout, retry-backoff, spring-ai]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-streaming-sse-vs-async-job, llm-provider-outage-fallback, timeout-retry-backoff-jitter]
---

## Trả lời ngắn

Đặt **một deadline tổng** cho request (ví dụ 15 s), **timeout mỗi lời gọi LLM nhỏ hơn nó**, và giữ **một lớp retry**: chỉ thử lại **429, 5xx và lỗi kết nối**, theo header `retry-after`, có jitter, sao cho **số lần thử × timeout < deadline**. Lỗi **400, 401, 403 không retry**. Thêm **bulkhead riêng** cho LLM và **fallback** khi hết giờ.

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

- **Bulkhead**: `Semaphore` hoặc pool riêng; hết chỗ thì **trả fallback ngay**.
- **Kiểm lý do dừng**: câu trả lời bị cắt vì giới hạn token vẫn là **HTTP 200** nhưng không phải thành công.
- **429 do hết hạn mức chi tiêu tháng** không có `retry-after` và sẽ lỗi mãi: giới hạn số lần thử sau 429.

## Tóm tắt

- Deadline tổng, timeout mỗi call nhỏ hơn.
- Một lớp retry: 429, 5xx, lỗi kết nối; theo `retry-after`, có jitter.
- Không retry 4xx; mỗi lần thử là tiền.
- Bulkhead riêng, fallback, kiểm finish reason.

## Câu hỏi nối tiếp

- **Gọi lâu hơn 30 s?** Chuyển thành job bất đồng bộ (202 + poll hoặc webhook).
- **Điều gì ghi điểm?** Đếm được số lần gọi tối đa khi các lớp retry chồng nhau, và tách thread pool LLM khỏi API quan trọng.
- **Bẫy:** "Retry nhiều cho chắc." Đúng với API rẻ, sai với API tính tiền theo token và chậm hàng chục giây.

::::deep[Đếm số lần gọi khi retry chồng nhau]
Mặc định: SDK client thử 1 + 2 = 3 lần, Spring AI retry 10 lần bọc ngoài, `@Retryable` 3 lần bọc ngoài nữa: tối đa 3 × 10 × 3 = **90 lời gọi** cho một request người dùng, mỗi lời gọi có thể 30 giây và tính tiền token. Với backoff tới 3 phút, request có thể treo hàng chục phút. Giữ một lớp, đặt `max-attempts` để `max-attempts × timeout + tổng backoff < deadline`.
::::
