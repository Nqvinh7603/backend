---
title: "Service gọi LLM ngay trong request của người dùng: đặt timeout và retry thế nào?"
level: mid
access: pro
order: 220
subtopic: llm-calls
tags: [llm, timeout, retry-backoff, spring-ai]
posts: [goi-llm-tu-backend, timeout-retry-va-circuit-breaker]
related: [llm-streaming-sse-vs-async-job, llm-provider-outage-fallback, timeout-retry-backoff-jitter]
quiz:
  question: "Request có deadline 15 s. Spring AI retry mặc định 10 lần, trên đó còn `@Retryable` 3 lần. Vấn đề và cách sửa?"
  options:
    - "Không sao, càng nhiều lớp retry thì càng ít lỗi cho người dùng"
    - "Chỉ cần tăng deadline lên 60 s để các lần retry có đủ thời gian"
    - "Số lần gọi nhân lên và trả tiền token mỗi lần; chỉ giữ một lớp retry"
    - "Bỏ timeout của từng call, chỉ giữ deadline tổng là đủ"
  answer: 2
  why: "Các lớp retry chồng nhau nhân số lần gọi, mỗi lần đều tốn token và thời gian. Giữ một lớp sao cho số lần thử × timeout mỗi call < deadline; tăng deadline chỉ làm người dùng chờ lâu hơn."
---

## Trả lời ngắn

Đặt **một deadline tổng** cho request (ví dụ 15 s), **timeout mỗi lời gọi LLM nhỏ hơn nó**, và giữ **một lớp retry** sao cho **số lần thử × timeout < deadline**.

```mermaid
flowchart TD
  U["Request: deadline 15 s"] --> C["Gọi LLM,<br/>timeout nhỏ hơn"]
  C -->|"5xx, 429"| R["Một lớp retry,<br/>theo retry-after"]
  R --> C
  R -->|"hết deadline"| X["Fallback"]
  C -->|"200"| F["Kiểm finish_reason"]
```

**3 ý phải nói:**

1. Nhiều lớp retry chồng nhau là nhân số lần gọi.
2. Lỗi 4xx thì không retry.
3. Mỗi lần thử là trả tiền token lại.

## 1. Vì sao cấu hình mặc định nguy hiểm?

Giống ba người cùng được dặn "gọi không được thì gọi lại": mỗi người gọi lại 3 lần, tổng thành 9 cuộc gọi, ai cũng tốn tiền.

- SDK của nhà cung cấp tự retry.
- Spring AI mặc định retry tới 10 lần.
- Thêm `@Retryable` 3 lần nữa: tới 30 lần gọi, mỗi lần 1–60 giây và tốn token.

## 2. Cấu hình gọn thế nào?

```yaml
spring.ai.retry.max-attempts: 2          # chỉ giữ một lớp retry
spring.ai.retry.on-client-errors: false  # 4xx không retry
# timeout mỗi call 6 s × 2 lần < deadline 15 s
```

## 3. Streaming cần gì thêm?

- Timeout cho **token đầu tiên** và cho **khoảng lặng** giữa các chunk.
- Câu bị cắt giữa chừng vẫn là HTTP 200: phải kiểm lý do dừng (`finish_reason`, Anthropic gọi là `stop_reason`).

## Câu hỏi nối tiếp

- **429 do hết hạn mức thì sao?** Retry vài lần có giãn cách; hết hạn mức tháng thì retry vô ích.
- **Hết deadline thì làm gì?** Trả lỗi rõ ràng hoặc câu trả lời dự phòng, không chờ thêm.
- **Bẫy:** "Tăng deadline lên là hết lỗi." Chỉ làm người dùng chờ lâu hơn và tốn thêm token.
