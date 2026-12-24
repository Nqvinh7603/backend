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

**Trace** là cả hành trình của một request, có một **trace id**; **span** là một đoạn việc trong đó. Header **`traceparent`** mang trace id sang service khác, bên nhận tạo span con.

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

## 1. Context truyền đi thế nào?

Giống mã vận đơn của bưu kiện: mỗi trạm trung chuyển ghi chặng của mình dưới cùng một mã, nên tra mã là thấy cả hành trình.

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             ver-trace id------------------------ span cha ------- sampled
```

- HTTP: header `traceparent`. Kafka: header của message.
- `traceparent` từ Internet không đáng tin: ở biên nên mở trace mới.
- Trong một process, context nằm ở ThreadLocal, nên chuyển sang executor khác phải mang theo.

## 2. Ai tạo span?

- **OpenTelemetry Java agent** tự tạo span cho Spring MVC, JDBC, Kafka, HTTP client, và đưa `trace_id` vào log.
- Spring Boot dùng **Micrometer Tracing** (Sleuth đã bỏ từ Boot 3).
- **Collector** nhận dữ liệu, lọc, lấy mẫu, rồi gửi tới backend; đổi backend không cần deploy lại service.

## 3. Từ báo lỗi tới nguyên nhân?

1. Response lỗi trả kèm `traceId`.
2. Mở trace, tìm span **lỗi** hoặc span **chiếm nhiều thời gian**.
3. Lọc log theo `trace_id` để xem chi tiết.

## Câu hỏi nối tiếp

- **Trace hết 100% request được không?** Thường chỉ lấy mẫu vài phần trăm, nhưng giữ mọi trace lỗi hoặc chậm.
- **Sinh trace id mới ở mỗi service thì sao?** Trace đứt thành nhiều mảnh, không ghép lại được.
- **Trace đứt ngay sau gateway?** Gateway gửi header B3, service chỉ đọc `traceparent`: dùng chung một propagator (W3C).
- **Bẫy:** "Tracing thay được log." Trace cho thấy chậm ở đâu; chi tiết lỗi vẫn nằm ở log.
