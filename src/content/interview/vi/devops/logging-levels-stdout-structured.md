---
title: "Chọn log level thế nào, vì sao log ra stdout trong container và structured logging lợi gì?"
level: junior
access: free
order: 100
tags: [logging, structured-logging, container]
posts: [logging-tap-trung-elk-va-structured-log, twelve-factor-app]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, twelve-factor-app-spring-boot]
---

## Trả lời ngắn

ERROR là lỗi cần người xử lý, WARN là bất thường đã tự xử lý nhưng cần để ý, INFO là sự kiện nghiệp vụ quan trọng, DEBUG cho chẩn đoán và tắt ở production. Trong container ghi log ra stdout/stderr vì filesystem container là tạm và runtime đã thu stdout cho agent đẩy đi. Structured logging ghi mỗi dòng là JSON có trường cố định, để máy lọc và tổng hợp mà không phải regex.

## Giải thích sâu

### Log level

- **ERROR:** request thất bại do lỗi hệ thống, cần alert. Lỗi do client (400, 404) không phải ERROR.
- **WARN:** retry thành công, fallback được dùng, cấu hình sắp hết hạn.
- **INFO:** khởi động, đơn hàng được tạo, job chạy xong — đủ để dựng lại câu chuyện.
- **DEBUG/TRACE:** chi tiết, bật tạm theo logger qua actuator `/actuator/loggers`.

### Vì sao stdout

Ghi file trong container: xoá container mất log, `kubectl logs` không đọc được, file phình làm đầy đĩa node. Theo 12-factor, ứng dụng chỉ ghi stream; Fluent Bit/Vector chạy DaemonSet đọc `/var/log/containers` và gửi đi, việc rotate do kubelet lo.

### Structured logging

```json
{"@timestamp":"2026-11-25T10:00:01Z","level":"INFO","service":"order",
 "traceId":"4bf92f35","orderId":"A123","msg":"order created","durationMs":42}
```

Lợi: truy vấn `orderId:A123`, đếm lỗi theo service, không vỡ khi message có xuống dòng (stack trace nằm trong một trường). Spring Boot 3.4+ hỗ trợ sẵn: `logging.structured.format.console=ecs` (hoặc `logstash`, `gelf`); bản cũ hơn dùng `logstash-logback-encoder`.

## Mẹo trả lời / Câu hỏi nối tiếp

- Ý ghi điểm: log là chi phí (lưu trữ, index); log có chủ đích, không log mỗi vòng lặp, và không log dữ liệu nhạy cảm.
- Dùng placeholder `log.info("order {}", id)` thay vì nối chuỗi; kèm exception làm tham số cuối để có stack trace.
- Hỏi tiếp: "Stack trace nhiều dòng thì sao?" — JSON giữ nó trong một trường, tránh agent cắt thành nhiều event.
- **Hiểu lầm thường gặp:** log mọi exception ở ERROR ở mọi tầng; nên log một lần ở nơi xử lý, tránh trùng lặp.
