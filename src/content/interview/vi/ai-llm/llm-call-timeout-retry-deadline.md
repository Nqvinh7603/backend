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

1. SDK, Spring AI (mặc định **10 lần**) và `@Retryable` **đều retry sẵn**: chồng lên là số lần gọi **nhân lên**; tắt bớt, **chỉ giữ một lớp**.
2. Một call mất **1–60 s** và **mỗi lần thử là trả tiền token lại**; **4xx thì không retry**; 429 do hết hạn mức tháng thì **giới hạn số lần thử**.
3. **Streaming**: timeout cho **token đầu** và **khoảng lặng giữa chunk**; câu bị cắt vẫn là **HTTP 200**, phải kiểm lý do dừng.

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

## Câu hỏi nối tiếp

- **Gọi lâu hơn 30 s?** Chuyển thành job bất đồng bộ (202 + poll hoặc webhook).
- **Điều gì ghi điểm?** Đếm được số lần gọi tối đa khi các lớp retry chồng nhau.
- **Bẫy:** "Retry nhiều cho chắc." Đúng với API rẻ, sai với API tính tiền theo token và chậm hàng chục giây.

::::deep[Đếm số lần gọi khi retry chồng nhau]
Mặc định: SDK client thử 1 + 2 = 3 lần, Spring AI retry 10 lần bọc ngoài, `@Retryable` 3 lần bọc ngoài nữa: tối đa 3 × 10 × 3 = **90 lời gọi** cho một request người dùng, mỗi lời gọi có thể 30 giây và tính tiền token. Với backoff tới 3 phút, request có thể treo hàng chục phút. Giữ một lớp, đặt `max-attempts` để `max-attempts × timeout + tổng backoff < deadline`.
::::
