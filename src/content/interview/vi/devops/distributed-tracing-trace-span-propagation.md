---
status: hidden
title: "Distributed tracing hoạt động thế nào: trace, span và context được truyền giữa các service ra sao?"
level: mid
access: pro
order: 730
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
  wrong:
    - "Trace id mới nghĩa là một trace khác; backend ghép span theo trace id và parent span id, không theo thời gian."
    - "Không có database nào như vậy; context đi kèm ngay trong từng request nên không cần tra cứu."
    - "Log tới hệ thống tập trung trễ vài giây và không gắn được với request đang xử lý; context phải đi cùng request."
---

## Trả lời ngắn

Trace là cả hành trình của một request, mang một trace id. Span là một đoạn việc trong đó. Header `traceparent` đưa trace id sang service kế tiếp.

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

1. Trace là hành trình, span là một đoạn.
2. `traceparent` mang trace id đi.
3. Chặng nào không truyền là trace đứt.

## 1. Truyền trace id bằng header `traceparent`

Order gửi Payment:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver-trace id------------------------ span cha ------- sampled
```

Payment đọc header này, giữ nguyên trace id, tạo span mới và ghi `00f067aa0ba902b7` làm span cha. Nếu Payment tự sinh trace id khác, phần của nó thành một trace riêng, không nối lại được.

Gọi qua Kafka thì `traceparent` nằm trong header của message. Đừng tin `traceparent` từ Internet gửi vào; ở gateway nên mở trace mới.

## 2. Giữ trace context khi đổi thread

Trong một process, context nằm ở ThreadLocal. Đẩy việc sang executor tự tạo là span đứng lẻ, nên phải bọc executor để context đi theo.

OpenTelemetry Java agent làm sẵn việc này cho các executor thông dụng, tạo span cho Spring MVC, JDBC, Kafka, HTTP client và đưa `trace_id` vào MDC để in ra log. Muốn cấu hình trong code Spring Boot thì dùng Micrometer Tracing, thứ thay Sleuth từ Boot 3. Chọn một trong hai, bật cả hai dễ bị span trùng.

Span nên gửi qua Collector. Nó lọc, lấy mẫu, chuyển tiếp, nên đổi backend không phải deploy lại service.

## 3. Tìm lỗi bằng `traceId`

Dán `traceId` khách gửi vào Grafana Tempo hay Jaeger, tìm span báo lỗi hoặc span chiếm nhiều thời gian nhất. Sau đó lọc log theo `trace_id` ấy để đọc exception.

## Câu hỏi nối tiếp

- **Trace hết 100% request được không?** Thường chỉ lấy mẫu vài phần trăm, nhưng giữ mọi trace lỗi hoặc chậm.
- **Trace đứt ngay sau gateway?** Hay gặp gateway gửi header B3 còn service chỉ đọc `traceparent`; cho tất cả dùng W3C.
- **Bẫy:** Có tracing rồi bỏ bớt log thì biết Payment lỗi ở span nào mà không biết vì sao. Chi tiết vẫn nằm trong log.
