---
title: "Với OpenTelemetry, bạn chọn head hay tail sampling, giữ trace qua Kafka thế nào và kiểm soát chi phí ra sao?"
level: senior
access: pro
order: 560
subtopic: observability
tags: [opentelemetry, sampling, tracing, kafka]
posts: [distributed-tracing-opentelemetry]
related: [distributed-tracing-trace-span-propagation, kafka-dual-write-outbox]
quiz:
  question: "Bạn muốn luôn giữ 100% trace có lỗi nhưng chỉ vài % trace bình thường. Cần kiểu sampling nào?"
  options:
    - "Head sampling ở service đầu, vì nó biết trước trace nào sẽ lỗi"
    - "Head sampling 10% ở mỗi service, mỗi service tự quyết riêng"
    - "Tail sampling ở Collector, sau khi đã thấy đủ span của trace"
    - "Không sampling, rồi mỗi ngày xoá tay các trace bình thường"
  answer: 2
  why: "Head sampling quyết định ngay từ đầu nên không biết trace nào sẽ lỗi; tail sampling quyết định sau khi thấy cả trace, nhưng mọi span của trace phải về cùng một Collector. Mỗi service tự quyết riêng làm trace đứt khúc."
---

## Trả lời ngắn

**Head sampling** quyết định ngay ở service đầu theo trace id: rẻ nhưng **không biết trace nào lỗi**. **Tail sampling** quyết định ở Collector **sau khi thấy cả trace**: giữ được lỗi và request chậm, nhưng tốn bộ nhớ, có trạng thái.

```mermaid
flowchart TD
  S["Service đầu tiên"] -->|"head: cờ sampled<br/>trong traceparent"| D["Service sau làm theo"]
  D --> L["LB exporter theo trace id"]
  L --> C["Collector chờ đủ span<br/>decision_wait ~10 s"]
  C -->|"lỗi, chậm"| K["Giữ 100%"]
  C -->|"còn lại"| P["Giữ vài %"]
```

**3 ý phải nói:**

1. Head rẻ nhưng **mù lỗi**; tail **luôn giữ trace lỗi** nhưng mọi span phải về **cùng một Collector**.
2. Mặc định: **Spring Boot giữ 10%**, **Java agent giữ 100%**; service sau phải theo **quyết định của parent**, không thì trace đứt khúc.
3. Bất đồng bộ: **Kafka** mang `traceparent` trong header, **outbox lưu `traceparent` trong bản ghi**, xử lý theo lô dùng **span link**.

## 1. Head và tail sampling khác nhau thế nào?

| | Head | Tail |
|---|---|---|
| Quyết định ở | Service đầu tiên | Collector, sau khi đủ span |
| Ví dụ | `parentbased_traceidratio` 10% | processor `tail_sampling` |
| Giữ được lỗi chắc chắn | Không | Có |
| Chi phí | Rẻ | Bộ nhớ, trạng thái, định tuyến theo trace id |

- Head: cờ sampled đi theo `traceparent` nên **mọi service thống nhất**.
- Mặc định: **Spring Boot** giữ **10%** (`management.tracing.sampling.probability`), **Java agent** giữ **100%** (`parentbased_always_on`).
- Tail: mọi span phải tới **cùng một instance Collector** (load-balancing exporter theo trace id) và chờ đủ lâu (`decision_wait` ~10 giây).

## 2. Chọn chính sách nào trong thực tế?

- **Tải nhỏ**: giữ 100% với TTL ngắn.
- **Tải lớn**: tail giữ **lỗi, chậm, luồng quan trọng** và vài phần trăm còn lại; thêm head phía trước nếu Collector không chịu nổi.
- Chính sách nào cũng phải **luôn giữ trace có lỗi**.

## 3. Propagation qua luồng bất đồng bộ?

- **Kafka**: producer đặt `traceparent` vào header (agent làm sẵn), consumer tạo span con.
- **Outbox**: request gốc chỉ ghi DB; relay chạy ở thread khác **không có context**, nên đọc `traceparent` **từ bản ghi outbox**.
- **Consumer xử lý theo lô**: dùng **span link**, vì một span không thể có nhiều cha.

## 4. Chi phí nằm ở đâu và kiểm soát thế nào?

- Service: CPU, heap của instrumentation, khởi động agent, hàng đợi export.
- Mạng và lưu trữ: **số span × số request**.
- Kiểm soát: tắt instrumentation sinh span vụn, span name theo template (`GET /orders/{id}`), attribute cardinality thấp, TTL ở backend, theo dõi số span bị drop.

## Câu hỏi nối tiếp

- **Tail sampling tốn bao nhiêu bộ nhớ?** Tỉ lệ với span/giây × `decision_wait`; ước lượng và đặt `memory_limiter`.
- **Span không được sample thì còn lọc log được không?** Được: log luôn có trace id.
- **Bẫy:** "Sampling 1% độc lập ở mỗi service." Không theo quyết định của parent thì trace bị đứt khúc.

::::deep[Collector chết thì sao]
Export chạy **bất đồng bộ theo lô** (BatchSpanProcessor), nên Collector chết không làm chậm request của người dùng: hàng đợi export đầy thì span bị **bỏ**. Đổi lại là mất dữ liệu trace trong lúc đó. Theo dõi metric span bị drop ở SDK và Collector, chạy nhiều instance Collector, và đặt `memory_limiter` để Collector từ chối dữ liệu thay vì OOM.
::::
