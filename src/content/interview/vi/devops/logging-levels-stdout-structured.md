---
title: "Chọn log level thế nào, vì sao log ra stdout trong container và structured logging lợi gì?"
level: junior
access: free
order: 510
subtopic: observability
tags: [logging, structured-logging, container]
posts: [logging-tap-trung-elk-va-structured-log, twelve-factor-app]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, twelve-factor-app-spring-boot]
quiz:
  question: "Client gửi request sai định dạng, API trả 400. Ghi log mức nào là đúng?"
  options:
    - "ERROR, vì request đã thất bại và người dùng gặp lỗi"
    - "Không phải ERROR: lỗi do client, không cần người xử lý"
    - "ERROR kèm stack trace đầy đủ để dễ điều tra sau này"
    - "ERROR, vì mọi response khác 2xx đều là lỗi hệ thống"
  answer: 1
  why: "ERROR chỉ dành cho lỗi hệ thống cần người xử lý; lỗi do client (400, 404) không phải ERROR. Ghi chúng ở ERROR làm alert nhiễu và che mất lỗi thật."
---

## Trả lời ngắn

**ERROR** là lỗi cần người xử lý, **WARN** là bất thường đã tự xử lý, **INFO** là sự kiện nghiệp vụ quan trọng, **DEBUG** để chẩn đoán và tắt ở production. Trong container ghi log ra **stdout** dạng **JSON có trường cố định**.

```mermaid
flowchart TD
  Q["Chuyện gì xảy ra?"] -->|"cần người xử lý"| E["ERROR"]
  Q -->|"bất thường, đã tự xử lý"| W["WARN"]
  Q -->|"sự kiện nghiệp vụ"| I["INFO"]
  Q -->|"chi tiết chẩn đoán"| D["DEBUG, tắt ở prod"]
  Q -->|"client gửi sai, 4xx"| N["Không phải ERROR"]
```

**3 ý phải nói:**

1. **ERROR chỉ khi cần người xử lý**; lỗi của client (4xx) không phải ERROR; log exception **một lần** ở nơi xử lý.
2. Container ghi **stdout/stderr**: filesystem container là tạm, runtime đã thu stdout cho **agent**.
3. **Structured logging**: mỗi dòng là JSON có trường cố định kèm **traceId**; dùng **placeholder**, exception ở tham số cuối.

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

## Câu hỏi nối tiếp

- **Log có tốn kém không?** Có (lưu trữ, index): log có chủ đích, không log mỗi vòng lặp, không log dữ liệu nhạy cảm.
- **Stack trace nhiều dòng?** JSON giữ trong một trường, agent không cắt thành nhiều event.
- **Bẫy:** "Log mọi exception ở ERROR ở mọi tầng." Log một lần ở nơi xử lý, tránh trùng lặp.

::::deep[Vì sao lỗi client không phải ERROR]
ERROR thường gắn với alert và on-call. Nếu mọi 404 hay 400 do người dùng nhập sai đều là ERROR, số ERROR tăng theo traffic và hành vi người dùng, alert thành nhiễu, và lỗi hệ thống thật bị chìm. Lỗi client nên là INFO hoặc WARN (khi tăng bất thường), và được theo dõi bằng metric tỉ lệ 4xx.
::::
