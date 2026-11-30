---
title: "Làm sao mọi dòng log của một request có cùng traceId, kể cả qua @Async, và log request/response an toàn?"
level: mid
access: pro
order: 520
subtopic: observability
tags: [logging, tracing, mdc]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, centralized-logging-elk-architecture, logs-metrics-traces-incident-debug]
---

## Trả lời ngắn

Đặt **traceId vào MDC** (Mapped Diagnostic Context, lưu theo thread) ở đầu request và in nó trong pattern hoặc JSON log. **Spring Boot 3** (Actuator + Micrometer Tracing) và **Spring Boot 4** (`spring-boot-starter-opentelemetry`) làm sẵn: lấy hoặc sinh trace context theo **W3C `traceparent`**, đưa `traceId`/`spanId` vào MDC, lan truyền qua `RestClient`, `WebClient`, Kafka. MDC gắn với thread, nên sang thread khác phải **copy context** (`TaskDecorator`).

## 1. Mang MDC qua ranh giới thread thế nào?

```java
ex.setTaskDecorator(runnable -> {
    Map<String, String> ctx = MDC.getCopyOfContextMap();   // chụp ở thread gọi
    return () -> {
        if (ctx != null) MDC.setContextMap(ctx);            // đặt ở thread chạy
        try { runnable.run(); } finally { MDC.clear(); }    // dọn: thread được tái dùng
    };
});
```

- Với Micrometer, **`ContextPropagatingTaskDecorator`** làm việc này cho cả tracing context.
- **`MDC.clear()` trong `finally`** rất quan trọng: quên dọn thì request sau mang traceId của request trước.
- Reactor và virtual thread cũng cần context propagation tương ứng.

## 2. Log request/response an toàn thế nào?

- Log **metadata**: method, path, status, duration, traceId, userId; **không log toàn bộ body** mặc định.
- **Che dữ liệu nhạy cảm**: `Authorization`, cookie, mật khẩu, số thẻ, CCCD; dùng **allowlist** trường được log thay vì blocklist.
- Giới hạn kích thước body, sampling; body từ stream chỉ đọc được một lần → `ContentCachingRequestWrapper`.
- Log cũng là nơi lưu **dữ liệu cá nhân** (GDPR/PCI): cần retention và phân quyền.

## 3. traceId giúp gì khi khách báo lỗi?

- Trả traceId trong **response header** (`traceparent` hoặc `X-Trace-Id`) để support tra cứu.
- traceId là **cầu nối** giữa log và trace (Jaeger/Tempo): từ một dòng log nhảy sang toàn bộ trace.

## Tóm tắt

- traceId vào MDC, in trong log; Spring Boot 3/4 làm sẵn.
- MDC là ThreadLocal: copy khi sang thread khác, clear trong finally.
- Log metadata, allowlist trường, che dữ liệu nhạy cảm.
- Trả traceId cho client để tra lỗi.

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
