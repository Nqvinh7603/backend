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
    - "Validation fail là luồng đã lường trước; stack trace cho mỗi request sai chỉ làm log dài và khó đọc."
    - "4xx là lỗi phía client. Chỉ 5xx mới là lỗi của hệ thống."
---

## Trả lời ngắn

ERROR cần người xử lý, WARN là bất thường đã tự xử lý, INFO là sự kiện nghiệp vụ, DEBUG tắt ở production. Container ghi JSON ra stdout.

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

## 1. Chọn giữa ERROR, WARN, INFO và DEBUG

Giả sử cảnh báo đếm dòng ERROR kêu lúc nửa đêm, mà log chỉ có lỗi 400 do client thiếu trường `email`. Server đã từ chối đúng, chẳng có gì để sửa. Những lỗi như vậy ghi INFO, để ERROR cho lúc hệ thống hỏng thật: mất kết nối DB, thanh toán chết giữa chừng.

Gọi lần hai mới được, hoặc phải dùng phương án dự phòng, thì ghi WARN. INFO dành cho việc bình thường đáng nhớ, như đơn hàng vừa tạo hay job vừa chạy xong. Cần xem kỹ hơn thì bật DEBUG tạm cho một logger qua `/actuator/loggers`.

## 2. Container nên ghi log ra stdout

Mỗi lần deploy là một container mới, file nằm trong container cũ đi luôn. Nếu nó sống lâu thì file lại phình tới đầy đĩa. Ghi ra stdout thì Docker hoặc Kubernetes giữ hộ, rồi agent trên node như Fluent Bit hay Vector gom và gửi đi.

## 3. Log JSON giúp lọc theo trường

```json
{"@timestamp":"2026-11-25T10:00:01Z","level":"INFO","service":"order",
 "traceId":"4bf92f35","orderId":"A123","msg":"order created"}
```

Mỗi thông tin nằm ở một trường nên lọc `orderId` bằng `A123` là ra, đếm lỗi theo `service` cũng dễ. Stack trace nhiều dòng thì nằm gọn trong một trường. Spring Boot 3.4+ bật bằng `logging.structured.format.console=ecs`, khi đó tên trường theo chuẩn ECS, ví dụ `message` thay cho `msg`.

## Câu hỏi nối tiếp

- **Viết câu log thế nào?** `log.error("payment failed for {}", id, ex)`: dùng `{}`, exception để cuối.
- **Có nên log mọi thứ không?** Không. Lưu log tốn tiền, và mật khẩu, token, số thẻ không được vào log.
- **Bẫy:** Tầng nào cũng bắt exception, ghi ERROR rồi ném tiếp thì một lỗi thành ba bốn stack trace. Ghi một lần ở nơi xử lý nó.
