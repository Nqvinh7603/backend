---
status: hidden
title: "Chọn log level thế nào, vì sao log ra stdout trong container và structured logging lợi gì?"
level: junior
access: pro
order: 710
subtopic: observability
tier: core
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
  wrong:
    - "Server đã làm đúng việc khi từ chối dữ liệu sai; không có gì hỏng để ai phải sửa."
    - "Validation fail là luồng đã lường trước; stack trace cho mỗi request sai chỉ làm ngập log."
    - "4xx là lỗi phía client. Chỉ 5xx mới là lỗi của hệ thống."
---

## Trả lời ngắn

**ERROR** là lỗi cần người xử lý, **WARN** là bất thường đã tự xử lý, **INFO** là sự kiện nghiệp vụ, **DEBUG** để chẩn đoán, tắt ở production. Trong container, ghi log ra **stdout** dạng **JSON**.

```mermaid
flowchart TD
  Q["Chuyện gì xảy ra?"] -->|"cần người xử lý"| E["ERROR"]
  Q -->|"bất thường, đã tự xử lý"| W["WARN"]
  Q -->|"sự kiện nghiệp vụ"| I["INFO"]
  Q -->|"chi tiết chẩn đoán"| D["DEBUG, tắt ở prod"]
  Q -->|"client gửi sai, 4xx"| N["Không phải ERROR"]
```



**3 ý phải nói:**

1. Lỗi do client không phải ERROR.
2. Container ghi ra stdout.
3. Log JSON có trường cố định.

## 1. Mỗi mức dùng khi nào?

Giống báo động trong toà nhà: ERROR là chuông cháy, gọi người ngay; WARN là đèn vàng; INFO là sổ ghi chép ra vào; DEBUG là camera chỉ bật khi cần điều tra.

- **ERROR**: request thất bại do **lỗi hệ thống**, cần cảnh báo. Lỗi do client (400, 404) **không phải ERROR**, nếu không cảnh báo thành nhiễu.
- **WARN**: thử lại thành công, dùng phương án dự phòng.
- **INFO**: khởi động, đơn hàng được tạo, job chạy xong.
- **DEBUG**: bật tạm cho một logger qua `/actuator/loggers`.

## 2. Vì sao ghi ra stdout?

Ghi file trong container thì xoá container là **mất log**, file phình **đầy đĩa**. Ghi stdout thì agent trên node (Fluent Bit, Vector) thu và gửi đi.

## 3. Log JSON trông thế nào?

```json
{"@timestamp":"2026-11-25T10:00:01Z","level":"INFO","service":"order",
 "traceId":"4bf92f35","orderId":"A123","msg":"order created"}
```

Tìm được theo `orderId`, đếm lỗi theo service; stack trace nằm gọn trong một trường. Spring Boot 3.4+ bật bằng `logging.structured.format.console=ecs`.

## Câu hỏi nối tiếp

- **Viết câu log thế nào?** `log.error("payment failed for {}", id, ex)`: dùng `{}`, exception ở tham số cuối.
- **Có nên log mọi thứ?** Không; log tốn tiền lưu trữ, và không log dữ liệu nhạy cảm.
- **Bị gọi cả đêm vì ERROR toàn lỗi 400?** Lỗi validation ghi nhầm ERROR: hạ xuống INFO, cảnh báo theo tỉ lệ 5xx.
- **Bẫy:** "Log exception ở ERROR ở mọi tầng." Log một lần ở nơi xử lý, tránh trùng lặp.
