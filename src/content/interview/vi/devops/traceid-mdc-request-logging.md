---
status: hidden
title: "Làm sao mọi dòng log của một request có cùng traceId, kể cả qua @Async, và log request/response an toàn?"
level: mid
access: pro
order: 720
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
  wrong:
    - "`@Async` không tự tạo trace mới. Log ở đó bị trống traceId chứ không phải mang một giá trị khác."
    - "Logback in MDC của thread đang ghi log như thường. Chỉ là thread của executor không có giá trị nào."
    - "Log trong controller vẫn có traceId, tức nó đã nằm trong MDC. Vấn đề là sang thread khác thì mất."
---

## Trả lời ngắn

Đặt **traceId vào MDC** (vùng lưu riêng của từng thread) đầu request, in trong mọi dòng log. **Spring Boot 3 và 4** làm sẵn; sang **thread khác** thì phải **chép context** theo.

```mermaid
flowchart TD
  R["Request có traceparent"] --> T["Tracing: lấy hoặc sinh trace"]
  T --> M["MDC: traceId, spanId"]
  M --> L["Mọi dòng log có traceId"]
  M -->|"TaskDecorator copy"| W["Thread của executor"]
  T --> H["Trả traceId trong header"]
```



**3 ý phải nói:**

1. TraceId vào MDC.
2. MDC là `ThreadLocal`, phải chép.
3. Trả traceId cho client.

## 1. Vì sao `@Async` mất traceId?

Giống thẻ tên đeo trên áo một nhân viên: việc giao sang người khác thì người đó không tự có thẻ, phải đưa thẻ kèm theo.

MDC là `ThreadLocal`, nên task chạy trên thread của executor không thấy traceId. Gắn **`ContextPropagatingTaskDecorator`** vào executor: tracing context đi theo, tracer điền lại traceId vào MDC (khoá MDC tự đặt thì không được chép):

```java
@Bean
ThreadPoolTaskExecutor asyncExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setTaskDecorator(new ContextPropagatingTaskDecorator());
    return ex;
}
```

Tự viết thì nhớ **`MDC.clear()` trong `finally`**, nếu không request sau mang traceId của request trước. Chi tiết ở câu [ThreadLocal rò rỉ trong thread pool](https://steelreed.com/interview/concurrency/threadlocal-leak-context-propagation/).

## 2. Log request an toàn thế nào?

- Log **thông tin chung**: method, path, status, thời gian, traceId; **không log cả body** mặc định.
- **Che dữ liệu nhạy cảm**: `Authorization`, cookie, mật khẩu, số thẻ; dùng **danh sách trường được phép log**.

## 3. traceId giúp gì khi khách báo lỗi?

Trả traceId trong **header response** để bộ phận hỗ trợ tra cứu, rồi từ một dòng log nhảy sang cả trace.

## Câu hỏi nối tiếp

- **Kafka consumer thì sao?** Trace context đi trong header của message; listener khôi phục lại.
- **Vì sao danh sách cho phép tốt hơn danh sách cấm?** Trường nhạy cảm mới thêm sẽ không tự lọt vào log.
- **`CompletableFuture.supplyAsync` thì sao?** Chạy trên ForkJoinPool chung, không có decorator: truyền executor đã gắn decorator.
- **Bẫy:** "MDC tự lan sang mọi thread." Nó là `ThreadLocal`, phải chép tường minh.
