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
  question: "Request có deadline 15 s. SDK của nhà cung cấp đã tự gọi tới 3 lần, bên ngoài còn bọc `@Retryable` 3 lần. Vấn đề và cách sửa?"
  options:
    - "Không sao, càng nhiều lớp retry thì càng ít lỗi cho người dùng"
    - "Chỉ cần tăng deadline lên 60 s để các lần retry có đủ thời gian"
    - "Số lần gọi nhân lên và trả tiền token mỗi lần; chỉ giữ một lớp retry"
    - "Bỏ timeout của từng call, chỉ giữ deadline tổng là đủ"
  answer: 2
  why: "Các lớp retry chồng nhau nhân số lần gọi, mỗi lần đều tốn token và thời gian. Giữ một lớp sao cho số lần thử × timeout mỗi call < deadline; tăng deadline chỉ làm người dùng chờ lâu hơn."
  wrong:
    - "3 lần của SDK nhân 3 lần của `@Retryable` thành tới 9 lần gọi: vượt deadline 15 s và mỗi lần đều tính tiền."
    - "Người dùng chờ lâu gấp bốn mà số lần gọi và tiền token vẫn nhân lên như cũ."
    - "Thiếu timeout từng call thì một call bị treo chiếm hết cả 15 s, không còn thời gian cho lần thử lại."
---

## Trả lời ngắn

Chốt trước request được chờ tối đa bao lâu, ví dụ 15 giây. Chỉ để một lớp retry, và số lần thử × timeout mỗi lời gọi phải dưới 15 giây.

```mermaid
flowchart TD
  U["Request: deadline 15 s"] --> C["Gọi LLM,<br/>timeout nhỏ hơn"]
  C -->|"5xx, 429"| R["Một lớp retry,<br/>theo retry-after"]
  R --> C
  R -->|"hết deadline"| X["Fallback"]
  C -->|"200"| F["Kiểm finish_reason"]
```

**3 ý phải nói:**

1. Nhiều lớp retry là nhân số lần gọi.
2. Không retry 4xx, trừ 429.
3. Mỗi lần thử lại tốn thêm token.

## 1. Nhiều lớp retry nhân số lần gọi LLM

Provider trả 503 đúng lúc người dùng bấm "Tóm tắt". SDK của Anthropic tự gọi lại 2 lần, vậy là 3 lời gọi. Bên ngoài có `@Retryable` chạy 3 lần nữa, thành 3 × 3 = 9. Nếu mỗi lời gọi được chờ 60 giây thì thread có thể bị giữ tới 9 phút, còn người dùng đã đóng tab từ lâu.

Rắc rối là ít ai biết SDK đang tự retry. Spring AI 2 dùng luôn retry của SDK cho OpenAI và Anthropic. Với Ollama và Mistral thì nó tự làm, mặc định tới 10 lần, chỉnh ở `spring.ai.retry`.

## 2. Chia deadline 15 giây cho hai lần gọi

```yaml
spring.ai.anthropic.max-retries: 1   # OpenAI: spring.ai.openai.max-retries
# không bọc thêm @Retryable: chỉ một lớp retry
# timeout mỗi call 6 s × 2 lần < deadline 15 s
```

Hai lần gọi hết nhiều nhất 12 giây, còn 3 giây cho quãng nghỉ ở giữa. Nên để SDK giữ phần retry vì nó biết đọc `retry-after`. Nhưng provider bảo chờ 30 giây thì SDK có thể chờ thật, nên deadline tổng vẫn phải canh riêng.

## 3. Timeout và `finish_reason` khi stream

Khi stream, một timeout chung không đủ. Đặt một cái cho token đầu tiên, một cái cho khoảng lặng giữa hai chunk. Nhận xong thì xem `finish_reason` (Anthropic gọi là `stop_reason`), vì câu bị cắt giữa chừng vẫn mang HTTP 200.

## Câu hỏi nối tiếp

- **Gặp 429 thì sao?** Gọi quá nhanh thì giãn ra rồi thử lại. Hết hạn mức tháng thì retry vô ích.
- **Hết deadline thì trả gì?** Một lỗi rõ ràng hoặc câu dự phòng, trả ngay.
- **Bẫy:** Nâng deadline lên 60 giây cho đỡ lỗi. Người dùng chờ lâu gấp bốn, còn chín lời gọi vẫn là chín lời gọi.
