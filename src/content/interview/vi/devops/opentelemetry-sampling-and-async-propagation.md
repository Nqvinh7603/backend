---
title: "Với OpenTelemetry, bạn chọn head hay tail sampling, giữ trace qua Kafka thế nào và kiểm soát chi phí ra sao?"
level: senior
access: max
order: 790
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
  wrong:
    - "Lúc trace bắt đầu thì chưa có gì xảy ra, nên service đầu không thể biết request sẽ lỗi."
    - "Mỗi service tự quyết thì trace bị thủng span, và trace lỗi vẫn bị bỏ ngẫu nhiên."
    - "Vẫn trả đủ chi phí gửi và lưu 100% trace, lại thêm việc xoá tay hằng ngày không kham nổi ở lượng lớn."
---

## Trả lời ngắn

**Head sampling** quyết định ở service đầu: rẻ nhưng **chưa biết trace nào sẽ lỗi**. **Tail sampling** quyết định ở Collector **sau khi thấy cả trace**: giữ được mọi lỗi, nhưng tốn bộ nhớ.

```mermaid
flowchart TD
  S["Service đầu tiên"] -->|"head: cờ sampled<br/>trong traceparent"| D["Service sau làm theo"]
  D --> L["LB exporter theo trace id"]
  L --> C["Collector chờ đủ span<br/>decision_wait, mặc định 30 s"]
  C -->|"lỗi, chậm"| K["Giữ 100%"]
  C -->|"còn lại"| P["Giữ vài %"]
```



**3 ý phải nói:**

1. Head rẻ nhưng không biết lỗi.
2. Tail giữ chắc trace lỗi.
3. Bất đồng bộ mang `traceparent`.

## 1. Head và tail khác nhau thế nào?

Giống chọn bài báo để lưu: head là quyết định lưu hay không khi mới đọc tiêu đề; tail là đọc hết bài rồi mới quyết, nên chắc chắn giữ được bài quan trọng.

| | Head | Tail |
|---|---|---|
| Quyết định ở | service đầu tiên | Collector, khi đủ span |
| Giữ chắc trace lỗi | không | có |
| Chi phí | rẻ | bộ nhớ, mọi span phải về cùng một Collector |

- Head: quyết định đi theo `traceparent`, nên **mọi service làm theo service đầu**. Mỗi service tự quyết riêng thì trace bị đứt khúc.
- Mặc định: Spring Boot giữ **10%**, Java agent giữ **100%**.

## 2. Chọn chính sách nào?

- **Tải nhỏ**: giữ 100%, xoá sau vài ngày.
- **Tải lớn**: tail giữ **mọi lỗi, request chậm, luồng quan trọng** và vài phần trăm còn lại.

## 3. Truyền context qua luồng bất đồng bộ?

- **Kafka**: producer đặt `traceparent` vào header message, consumer tạo span con.
- **Outbox**: lưu `traceparent` trong bản ghi outbox, vì thread gửi đi sau không có context.
- **Xử lý theo lô**: dùng **span link**, vì một span không có nhiều cha.

## Câu hỏi nối tiếp

- **Collector chết có làm chậm request?** Không; span gửi theo lô bất đồng bộ, hàng đợi đầy thì span bị bỏ.
- **Span không được lấy mẫu thì còn lọc log được?** Được, log vẫn có trace id.
- **Bẫy:** "Mỗi service lấy mẫu 1% độc lập." Trace sẽ bị đứt khúc.
