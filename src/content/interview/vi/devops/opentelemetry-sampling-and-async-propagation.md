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
  why: "Head sampling quyết định ngay từ đầu nên không biết trace nào sẽ lỗi; tail sampling quyết định sau khi thấy cả trace, nhưng mọi span của trace phải về cùng một Collector. Mỗi service tự quyết riêng làm trace thiếu span."
  wrong:
    - "Lúc trace bắt đầu thì chưa có gì xảy ra, nên service đầu không thể biết request sẽ lỗi."
    - "Mỗi service tự quyết thì trace bị thiếu span, và trace lỗi vẫn bị bỏ ngẫu nhiên."
    - "Vẫn trả đủ chi phí gửi và lưu 100% trace, lại thêm việc xoá tay hằng ngày không làm xuể ở lượng lớn."
---

## Trả lời ngắn

Tải nhỏ thì giữ hết. Tải lớn thì tail sampling ở Collector: giữ mọi trace lỗi, chậm và vài phần trăm còn lại. Head sampling rẻ hơn.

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

## 1. Head sampling quyết định ở service đầu tiên

Với head sampling, service nhận request đầu tiên quyết định luôn có giữ trace hay không, rồi ghi cờ vào `traceparent`. Các service sau làm theo, nên trace được giữ thì đủ span.

Spring Boot mặc định giữ 10%, nên trung bình mười request lỗi thì chín cái không có trace. OpenTelemetry Java agent mặc định giữ 100%.

## 2. Tail sampling quyết định ở Collector

Tail sampling gửi hết span về Collector. Collector giữ chúng trong bộ nhớ, đợi hết `decision_wait` rồi mới xét: có lỗi, chậm hoặc thuộc luồng quan trọng thì giữ, còn lại lấy vài phần trăm.

Mọi span của một trace phải về cùng một Collector, nên phía trước cần một lớp chia tải theo trace id. Tải nhỏ thì khỏi dựng thứ này, giữ 100% và xoá sau vài ngày.

## 3. Truyền `traceparent` qua Kafka và outbox

HTTP client tự gắn `traceparent`, còn message Kafka thì phải có ai đó đặt nó vào header. Consumer đọc header và tạo span con.

Dùng outbox thì lưu `traceparent` ngay trong bản ghi, vì lúc thread khác gửi đi thì context của request đã hết. Consumer gom 100 message xử lý một lượt thì dùng span link trỏ về từng trace, do một span chỉ có một cha.

## Câu hỏi nối tiếp

- **Collector chết có làm chậm request không?** Không. Span gửi theo lô ở luồng riêng, hàng đợi đầy thì span bị bỏ.
- **Trace bị bỏ thì còn tìm log được không?** Được, log vẫn có trace id.
- **Bẫy:** Cho mỗi service tự bốc ngẫu nhiên 1% thì trace qua hai service chỉ còn đủ cả hai đoạn ở 1 trên 10.000 request.
