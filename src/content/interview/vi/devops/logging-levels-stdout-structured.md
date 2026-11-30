---
title: "Chọn log level thế nào, vì sao log ra stdout trong container và structured logging lợi gì?"
level: junior
access: free
order: 510
subtopic: observability
tags: [logging, structured-logging, container]
posts: [logging-tap-trung-elk-va-structured-log, twelve-factor-app]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, twelve-factor-app-spring-boot]
---

## Trả lời ngắn

**ERROR** là lỗi cần người xử lý, **WARN** là bất thường đã tự xử lý nhưng cần để ý, **INFO** là sự kiện nghiệp vụ quan trọng, **DEBUG** cho chẩn đoán và tắt ở production. Trong container ghi log ra **stdout/stderr** vì filesystem container là tạm và runtime đã thu stdout cho agent. **Structured logging** ghi mỗi dòng là **JSON có trường cố định**, để máy lọc mà không cần regex.

## 1. Mỗi level dùng khi nào?

- **ERROR**: request thất bại do **lỗi hệ thống**, cần alert. Lỗi do client (400, 404) **không phải ERROR**.
- **WARN**: retry thành công, fallback được dùng, cấu hình sắp hết hạn.
- **INFO**: khởi động, đơn hàng được tạo, job chạy xong: **đủ để dựng lại câu chuyện**.
- **DEBUG/TRACE**: chi tiết, **bật tạm theo logger** qua `/actuator/loggers`.

## 2. Vì sao ghi ra stdout?

- Ghi file trong container: xoá container **mất log**, `kubectl logs` không đọc được, file phình **đầy đĩa node**.
- Theo **12-factor**: ứng dụng chỉ ghi stream; Fluent Bit/Vector (DaemonSet) đọc `/var/log/containers` và gửi đi; kubelet lo rotate.

## 3. Structured logging trông thế nào?

```json
{"@timestamp":"2026-11-25T10:00:01Z","level":"INFO","service":"order",
 "traceId":"4bf92f35","orderId":"A123","msg":"order created","durationMs":42}
```

- Truy vấn `orderId:A123`, đếm lỗi theo service.
- **Không vỡ khi message có xuống dòng**: stack trace nằm trong một trường.
- Spring Boot **3.4+** hỗ trợ sẵn: `logging.structured.format.console=ecs` (hoặc `logstash`, `gelf`); bản cũ hơn dùng `logstash-logback-encoder`.

## 4. Viết câu log thế nào cho đúng?

```java
log.info("order {} created", id);              // placeholder, không nối chuỗi
log.error("payment failed for {}", id, ex);    // exception là tham số cuối → có stack trace
```

## Tóm tắt

- ERROR cần người xử lý; lỗi của client không phải ERROR.
- Container: log ra stdout, agent thu.
- JSON có trường cố định, kèm traceId.
- Placeholder, exception ở tham số cuối.

## Câu hỏi nối tiếp

- **Log có tốn kém không?** Có (lưu trữ, index): log có chủ đích, không log mỗi vòng lặp, không log dữ liệu nhạy cảm.
- **Stack trace nhiều dòng?** JSON giữ trong một trường, agent không cắt thành nhiều event.
- **Bẫy:** "Log mọi exception ở ERROR ở mọi tầng." Log một lần ở nơi xử lý, tránh trùng lặp.

::::deep[Vì sao lỗi client không phải ERROR]
ERROR thường gắn với alert và on-call. Nếu mọi 404 hay 400 do người dùng nhập sai đều là ERROR, số ERROR tăng theo traffic và hành vi người dùng, alert thành nhiễu, và lỗi hệ thống thật bị chìm. Lỗi client nên là INFO hoặc WARN (khi tăng bất thường), và được theo dõi bằng metric tỉ lệ 4xx.
::::
