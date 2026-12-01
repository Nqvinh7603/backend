---
title: "Làm sao mọi dòng log của một request có cùng traceId, kể cả qua @Async, và log request/response an toàn?"
level: mid
access: pro
order: 520
subtopic: observability
tags: [logging, tracing, mdc]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, centralized-logging-elk-architecture, logs-metrics-traces-incident-debug, threadlocal-leak-context-propagation]
quiz:
  question: "Log trong method `@Async` mất traceId, dù log trong controller vẫn có. Vì sao?"
  options:
    - "MDC lưu theo thread (`ThreadLocal`), không tự sang thread của executor"
    - "`@Async` tự sinh trace mới nên traceId bị đổi sang giá trị khác"
    - "Logback không in MDC cho log ghi từ method bất đồng bộ"
    - "traceId chỉ nằm trong header HTTP, không đưa vào log được"
  answer: 0
  why: "MDC là `ThreadLocal`, nên phải copy context sang thread khác, ví dụ bằng `ContextPropagatingTaskDecorator`. Logback vẫn in MDC bình thường, chỉ là thread mới không có giá trị đó."
---

## Trả lời ngắn

Đặt **traceId vào MDC** (lưu theo thread) ở đầu request và in nó trong mọi dòng log. **Spring Boot 3** (Micrometer Tracing) và **Spring Boot 4** (`spring-boot-starter-opentelemetry`) làm sẵn theo **W3C `traceparent`**; sang thread khác phải **copy context**.

```mermaid
flowchart TD
  R["Request có traceparent"] --> T["Tracing: lấy hoặc sinh trace"]
  T --> M["MDC: traceId, spanId"]
  M --> L["Mọi dòng log có traceId"]
  M -->|"TaskDecorator copy"| W["Thread của executor"]
  T --> H["Trả traceId trong header"]
```

**3 ý phải nói:**

1. traceId vào **MDC**, in trong pattern/JSON log; Spring Boot 3/4 **làm sẵn** và lan truyền qua `RestClient`, `WebClient`, Kafka.
2. MDC là **`ThreadLocal`**: dùng **`ContextPropagatingTaskDecorator`**, tự viết thì **`MDC.clear()` trong `finally`**.
3. Log **metadata**, allowlist trường, che dữ liệu nhạy cảm; **trả traceId cho client** để support tra lỗi.

## 1. Mang MDC qua ranh giới thread thế nào?

MDC là ThreadLocal, nên task chạy trên thread của executor không thấy traceId. Phải chụp context lúc submit rồi đặt lại trên thread worker, chi tiết ở câu [ThreadLocal rò rỉ trong thread pool](/interview/concurrency/threadlocal-leak-context-propagation/).

- Với Micrometer, gắn **`ContextPropagatingTaskDecorator`** vào executor: copy cả MDC lẫn tracing context (bean mẫu ở phần gập).
- Tự viết `TaskDecorator` thì nhớ **`MDC.clear()` trong `finally`**: quên dọn thì request sau mang traceId của request trước.
- Reactor và virtual thread cũng cần context propagation tương ứng.

## 2. Log request/response an toàn thế nào?

- Log **metadata**: method, path, status, duration, traceId, userId; **không log toàn bộ body** mặc định.
- **Che dữ liệu nhạy cảm**: `Authorization`, cookie, mật khẩu, số thẻ, CCCD; dùng **allowlist** trường được log thay vì blocklist.
- Giới hạn kích thước body, sampling; body từ stream chỉ đọc được một lần → `ContentCachingRequestWrapper`.
- Log cũng là nơi lưu **dữ liệu cá nhân** (GDPR/PCI): cần retention và phân quyền.

## 3. traceId giúp gì khi khách báo lỗi?

- Trả traceId trong **response header** (`traceparent` hoặc `X-Trace-Id`) để support tra cứu.
- traceId là **cầu nối** giữa log và trace (Jaeger/Tempo): từ một dòng log nhảy sang toàn bộ trace.

## Câu hỏi nối tiếp

- **Kafka consumer thì sao?** Trace context đi trong record header; observation trên listener khôi phục nó.
- **Vì sao allowlist tốt hơn blocklist?** Trường nhạy cảm mới thêm sẽ không tự lọt vào log.
- **Bẫy:** "MDC tự lan sang mọi thread." Nó là `ThreadLocal`, phải copy tường minh.

::::deep[Bean executor đầy đủ]
```java
@Bean
ThreadPoolTaskExecutor asyncExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setTaskDecorator(new ContextPropagatingTaskDecorator()); // MDC + tracing context
    return ex;
}
```
Với `@Async`, đặt executor này làm mặc định hoặc chỉ định theo tên. Kiểm bằng test: gọi một hàm `@Async`, khẳng định log bên trong có cùng traceId với request gốc.
::::
