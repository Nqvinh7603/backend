---
title: "Làm sao mọi dòng log của một request có cùng traceId, kể cả qua @Async, và log request/response an toàn?"
level: mid
access: pro
order: 160
tags: [logging, tracing, mdc]
posts: [logging-tap-trung-elk-va-structured-log]
related: [logging-levels-stdout-structured, centralized-logging-elk-architecture, logs-metrics-traces-incident-debug]
---

## Trả lời ngắn

Đặt traceId vào MDC (Mapped Diagnostic Context, lưu theo thread) ở đầu request và in nó trong pattern hoặc JSON log. Spring Boot 3 (Actuator + Micrometer Tracing) và Spring Boot 4 (`spring-boot-starter-opentelemetry`) làm sẵn: lấy hoặc sinh trace context theo chuẩn W3C `traceparent`, đưa `traceId`/`spanId` vào MDC và lan truyền qua `RestClient`, `WebClient`, Kafka. Vì MDC gắn với thread, khi sang thread khác (`@Async`, executor) phải dùng `TaskDecorator` hoặc context propagation để copy context.

## Giải thích sâu

### Qua ranh giới thread

```java
@Bean
ThreadPoolTaskExecutor asyncExecutor() {
    var ex = new ThreadPoolTaskExecutor();
    ex.setTaskDecorator(runnable -> {
        Map<String, String> ctx = MDC.getCopyOfContextMap();
        return () -> {
            if (ctx != null) MDC.setContextMap(ctx);
            try { runnable.run(); } finally { MDC.clear(); }
        };
    });
    return ex;
}
```

Với Micrometer, `ContextPropagatingTaskDecorator` làm việc này cho cả tracing context. `MDC.clear()` trong `finally` rất quan trọng: thread pool tái sử dụng thread, quên dọn thì request sau mang traceId của request trước. Reactor và virtual thread cũng cần context propagation tương ứng.

### Log request/response an toàn

- Log metadata (method, path, status, duration, traceId, userId), không log toàn bộ body mặc định.
- Che dữ liệu nhạy cảm: header `Authorization`, cookie, mật khẩu, số thẻ, CCCD; dùng allowlist trường được log thay vì blocklist.
- Giới hạn kích thước body và sampling; body đọc từ stream chỉ đọc được một lần, nên dùng `ContentCachingRequestWrapper`.
- Lưu ý GDPR/PCI: log cũng là nơi lưu dữ liệu cá nhân, cần retention và phân quyền.

## Mẹo trả lời / Câu hỏi nối tiếp

- Trả traceId trong response header (`traceparent` hoặc `X-Trace-Id`) để support tra cứu lỗi khách báo.
- Hỏi tiếp: "Kafka consumer thì sao?" — trace context đi trong record header, observation trên listener khôi phục nó.
- Ý ghi điểm: traceId là cầu nối giữa log và trace (Jaeger/Tempo), nhảy từ dòng log sang toàn bộ trace.
- **Hiểu lầm thường gặp:** MDC tự lan sang mọi thread; nó là `ThreadLocal`, phải copy tường minh.
