---
title: "Với OpenTelemetry, bạn chọn head hay tail sampling, giữ trace qua Kafka thế nào và kiểm soát chi phí ra sao?"
level: senior
access: pro
order: 210
tags: [opentelemetry, sampling, tracing, kafka]
posts: [distributed-tracing-opentelemetry]
related: [distributed-tracing-trace-span-propagation, kafka-dual-write-outbox]
---

## Trả lời ngắn

Head sampling quyết định ở đầu trace theo trace id: rẻ, trace luôn đủ, nhưng không biết trace nào có lỗi. Tail sampling quyết định ở Collector sau khi thấy cả trace: giữ được lỗi và request chậm, nhưng tốn bộ nhớ và có trạng thái. Qua Kafka, mang `traceparent` trong header; với outbox, lưu nó vào bản ghi để relay đặt lại. Chi phí nằm ở CPU/heap của service và mạng/lưu trữ theo số span; kiểm soát bằng sampling, cardinality thấp, TTL và đo trước sau.

## Giải thích sâu

### Sampling

- **Head** (`parentbased_traceidratio`, ví dụ 10%): service đầu tiên quyết định, cờ sampled đi theo `traceparent` nên mọi service thống nhất. Mặc định khác nhau: Spring Boot giữ 10% (`management.tracing.sampling.probability`), Java agent giữ 100% (`parentbased_always_on`).
- **Tail** (processor `tail_sampling` ở Collector): mọi span phải tới Collector; cần định tuyến theo trace id (load-balancing exporter) để mọi span của một trace tới cùng instance, và chờ đủ lâu (`decision_wait` ~10 giây).
- Lựa chọn thực tế: tải nhỏ giữ 100% với TTL ngắn; tải lớn dùng tail giữ lỗi, chậm, luồng quan trọng và vài phần trăm còn lại, thêm head sampling phía trước nếu Collector không chịu nổi.

### Propagation bất đồng bộ

- Kafka: producer đặt `traceparent` vào header (agent làm sẵn), consumer tạo span con.
- Outbox: request gốc chỉ ghi DB; relay chạy ở thread khác không có context, nên phải đọc `traceparent` từ bản ghi outbox.
- Consumer xử lý theo lô: dùng **span link** vì một span không thể có nhiều cha.

### Chi phí

- Service: CPU, heap của instrumentation, thời gian khởi động agent, hàng đợi export.
- Mạng và lưu trữ: số span × số request.
- Kiểm soát: tắt instrumentation sinh span vụn, span name theo template (`GET /orders/{id}`), attribute cardinality thấp, TTL ở backend, theo dõi số span bị drop. Export bất đồng bộ theo lô nên Collector chết không làm chậm request; đổi lại là mất span.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Tail sampling tốn bao nhiêu bộ nhớ?" → tỉ lệ thuận với span/giây × `decision_wait`; ước lượng và đặt `memory_limiter`.
- Ý Senior: chính sách sampling phải luôn giữ trace có lỗi, vì đó là trace người ta cần khi điều tra.
- Log luôn có trace id kể cả khi span không được sample, nên vẫn lọc log được.
- **Hiểu lầm thường gặp:** sampling 1% ở mỗi service độc lập. Không theo quyết định của parent thì trace bị đứt khúc.
