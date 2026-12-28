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

Đầu request, đưa traceId vào MDC (vùng nhớ riêng của từng thread) để dòng log nào cũng in ra. Spring Boot làm sẵn khi có Micrometer Tracing.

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

## 1. Log trong controller có traceId, log trong `@Async` thì trống

Controller ghi "đã nhận đơn" kèm traceId, rồi gọi một method `@Async` để gửi mail. Dòng "gửi mail lỗi" lại không có traceId, nên lọc theo request sẽ không thấy nó.

MDC là `ThreadLocal`, mà `@Async` chạy trên thread khác của executor, và ở đó MDC đang trống. Gắn `ContextPropagatingTaskDecorator` để tracing context đi theo task, tracer sẽ điền lại traceId:

```java
@Bean
ThreadPoolTaskExecutor asyncExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setTaskDecorator(new ContextPropagatingTaskDecorator());
    return ex;
}
```

Khoá MDC bạn tự đặt, như `userId`, thì không được chép theo. Nếu tự viết decorator, gọi `MDC.clear()` trong `finally`, kẻo task sau in traceId của task trước. Xem thêm [ThreadLocal rò rỉ trong thread pool](https://steelreed.com/interview/concurrency/threadlocal-leak-context-propagation/).

## 2. Ghi gì về một request

Method, path, status, thời gian xử lý và traceId là đủ cho phần lớn lần gỡ lỗi. Body thì mặc định đừng ghi, vì trong đó có thể có mật khẩu hay số thẻ. Header cũng vậy: che `Authorization` và cookie.

Khi cần ghi vài trường trong body, lập danh sách trường được phép. Sau này ai thêm trường nhạy cảm mới, nó không tự lọt vào log.

## 3. Khách gửi kèm một mã khi báo lỗi

Trả traceId trong header response, client hiện nó ở màn hình lỗi. Bộ phận hỗ trợ dán mã đó vào ô tìm log là ra đúng request, rồi mở được cả trace.

## Câu hỏi nối tiếp

- **Kafka consumer thì sao?** Trace context đi trong header của message, listener khôi phục lại.
- **`CompletableFuture.supplyAsync` thì sao?** Nó chạy trên ForkJoinPool chung, không có decorator. Truyền vào executor đã gắn decorator.
- **Bẫy:** Thử một request thấy log đủ traceId rồi tin là xong thì sót các dòng chạy ở thread khác, như dòng gửi mail lỗi ở trên.
