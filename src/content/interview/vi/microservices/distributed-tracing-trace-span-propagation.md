---
title: "Distributed tracing hoạt động thế nào: trace, span và context được truyền giữa các service ra sao?"
level: junior
access: pro
order: 100
tags: [observability, tracing, opentelemetry]
posts: [distributed-tracing-opentelemetry]
related: [opentelemetry-sampling-and-async-propagation, sync-vs-async-service-communication]
---

## Trả lời ngắn

Trace là toàn bộ hành trình của một request với một trace id; span là một đoạn công việc trong đó (một lời gọi HTTP, một query) có thời điểm bắt đầu, kết thúc, attribute và span cha. Context đi giữa service qua header W3C `traceparent`; bên nhận tạo span con cùng trace id. Metric báo hệ thống có ổn không, trace chỉ ra request chậm ở đâu, log cho chi tiết tại một điểm; trace id nối cả ba.

## Giải thích sâu

### Propagation

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver-trace id (32 hex)--------------- parent span id - flags (sampled)
```

`tracestate` mang dữ liệu riêng của vendor. Với Kafka, context nằm trong header message. Trong process, context nằm trong ThreadLocal nên phải được mang theo khi chuyển sang executor khác.

### OpenTelemetry Java agent và Collector

- Agent chèn bytecode lúc load class, tự tạo span cho Spring MVC, JDBC, Kafka, HTTP client; tự propagate qua header và executor; đưa `trace_id` vào MDC; export qua OTLP. Cấu hình bằng `OTEL_*`. Đổi lại: khởi động chậm hơn, không chạy với native image (dùng starter của OTel, hoặc `spring-boot-starter-opentelemetry` của Spring Boot 4; chỉ chọn một cách).
- Collector nhận dữ liệu, lo batch, retry, lọc dữ liệu nhạy cảm, sampling, định tuyến tới một hay nhiều backend; đổi backend không cần deploy lại service.

### Từ báo lỗi của người dùng tới nguyên nhân

Response lỗi trả `traceId` (trong ProblemDetail). Mở trace, tìm span có status Error và span chiếm nhiều thời gian, rồi lọc log theo `trace_id`. Log vẫn có trace id kể cả khi trace không được sample.

### Span con bắt đầu trước span cha?

Clock skew giữa hai máy. Thời lượng từng span vẫn đúng (đo trên cùng máy), chỉ vị trí tương đối sai. Chạy NTP/chrony và đừng kết luận dựa trên vài mili giây lệch giữa service.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Span attribute nào nên đặt?" → theo semantic conventions (`http.route`, `db.system`), tránh giá trị cardinality cao trong span name.
- Thứ tự điều tra chuẩn: metric báo động → trace khoanh vùng → log của đúng span.
- Ý Senior: thống nhất một chuẩn propagation (W3C) trên mọi service, kể cả gateway và message broker.
- **Hiểu lầm thường gặp:** tracing thay được log. Trace cho cấu trúc và thời gian; chi tiết lỗi vẫn nằm ở log và span event.
