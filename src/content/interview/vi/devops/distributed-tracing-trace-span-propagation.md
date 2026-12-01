---
title: "Distributed tracing hoạt động thế nào: trace, span và context được truyền giữa các service ra sao?"
level: mid
access: pro
order: 530
subtopic: observability
tags: [observability, tracing, opentelemetry]
posts: [distributed-tracing-opentelemetry]
related: [opentelemetry-sampling-and-async-propagation, sync-vs-async-service-communication]
quiz:
  question: "Service Order gọi Payment qua HTTP. Payment biết span của nó thuộc trace nào bằng cách nào?"
  options:
    - "Đọc header W3C `traceparent` do Order gửi, tạo span con cùng trace id"
    - "Tự sinh trace id mới, rồi backend tracing ghép lại theo thời gian"
    - "Tra trace id trong database dùng chung của hai service"
    - "Đọc trace id từ log của Order qua hệ thống log tập trung"
  answer: 0
  why: "Context đi giữa service qua header `traceparent`; bên nhận tạo span con cùng trace id, với span cha là span của bên gọi. Sinh trace id mới làm trace đứt thành nhiều mảnh không ghép lại được."
---

## Trả lời ngắn

**Trace** là cả hành trình của một request (một **trace id**); **span** là một đoạn việc trong đó, có span cha. Context đi giữa service qua header **W3C `traceparent`**, bên nhận tạo span con cùng trace id.

```mermaid
sequenceDiagram
  participant G as Gateway
  participant O as Order
  participant P as Payment
  G->>O: traceparent: trace abc, span 1
  O->>P: traceparent: trace abc, span 2
  P-->>O: span 3 là con của span 2
```

**3 ý phải nói:**

1. **Trace** = hành trình, **span** = một đoạn việc có thời gian, attribute và **span cha**.
2. Lan truyền bằng **W3C `traceparent`** trên HTTP và **header message** trên Kafka; **OTel agent** tự instrument, **Collector** tách service khỏi backend.
3. **Metric** báo có vấn đề, **trace** chỉ chậm ở đâu, **log** cho chi tiết; **trace id** nối cả ba.

## 1. Context truyền đi thế nào?

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver-trace id (32 hex)--------------- parent span id - flags (sampled)
```

- `tracestate` mang dữ liệu riêng của vendor.
- **Kafka**: context nằm trong header message.
- **Trong process**: context nằm trong ThreadLocal, nên phải **mang theo khi chuyển sang executor khác**.

## 2. OpenTelemetry Java agent làm gì?

- Chèn bytecode lúc load class, **tự tạo span** cho Spring MVC, JDBC, Kafka, HTTP client.
- Tự propagate qua header và executor; đưa `trace_id` vào **MDC**; export qua **OTLP**; cấu hình bằng `OTEL_*`.
- Đổi lại: khởi động chậm hơn, **không chạy với native image**: khi đó dùng starter của OTel, hoặc `spring-boot-starter-opentelemetry` của **Spring Boot 4**; chỉ chọn một cách.

## 3. Collector để làm gì?

- Nhận dữ liệu, lo **batch, retry, lọc dữ liệu nhạy cảm, sampling**.
- Định tuyến tới một hay nhiều backend; **đổi backend không cần deploy lại** service.

## 4. Từ báo lỗi của người dùng tới nguyên nhân?

1. Response lỗi trả `traceId` (trong ProblemDetail).
2. Mở trace, tìm span có **status Error** và span **chiếm nhiều thời gian**.
3. Lọc log theo `trace_id`: log vẫn có trace id **kể cả khi trace không được sample**.

## Câu hỏi nối tiếp

- **Span attribute nào nên đặt?** Theo semantic conventions (`http.route`, `db.system`); tránh giá trị cardinality cao trong span name.
- **Chuẩn propagation?** Thống nhất W3C trên mọi service, kể cả gateway và message broker.
- **Trace hết 100% request được không?** Production thường **head sampling** vài phần trăm, hoặc **tail sampling** ở Collector để giữ mọi trace lỗi hay chậm.
- **Spring Cloud Sleuth còn dùng không?** Không; từ Spring Boot 3 thay bằng **Micrometer Tracing** (bridge sang OpenTelemetry hoặc Brave).
- **Bẫy:** "Tracing thay được log." Trace cho cấu trúc và thời gian; chi tiết lỗi vẫn ở log và span event.

::::deep[Span con bắt đầu trước span cha?]
Đó là **clock skew** giữa hai máy. Thời lượng từng span vẫn đúng (đo trên cùng một máy), chỉ vị trí tương đối giữa hai máy bị lệch. Chạy NTP/chrony trên mọi node, và đừng kết luận dựa trên vài mili giây chênh giữa các service; so thời lượng span, không so mốc bắt đầu tuyệt đối.
::::

::::deep[Đọc waterfall: tìm bottleneck bằng self time]
```text
trace abc-123  GET /api/orders/123                    290 ms
├─ gateway                                             10 ms
├─ user-service                                         5 ms
└─ order-service                                      200 ms
   ├─ payment-service                                  50 ms
   └─ inventory-service                                30 ms
```

`order-service` mất 200 ms nhưng hai span con chỉ chiếm 80 ms, nên **self time** (thời gian tự nó tiêu) là 120 ms: nghi query DB hay xử lý trong chính nó trước khi đổ cho service con. Hai span con chạy tuần tự trong khi không phụ thuộc nhau cũng là gợi ý gọi song song. Tracing còn hay lộ ra **dependency ngầm**: một service gọi service khác mà không ai trong đội biết.
::::
