---
title: "Spring Boot ghi log bằng gì? Đổi log level cho từng package thế nào?"
level: junior
access: pro
order: 250
subtopic: boot-config
tags: [logging, logback, slf4j]
posts: [logging-tap-trung-elk-va-structured-log]
related: [spring-profiles-environment-config, spring-boot-actuator-endpoints-security]
quiz:
  question: "Cấu hình có `logging.level.root=WARN` và `logging.level.com.shop.order=DEBUG`. Dòng `log.info(...)` nào được in ra?"
  options:
    - "Chỉ dòng trong `com.shop.order.service.OrderService`"
    - "Chỉ dòng trong `com.shop.user.UserService`"
    - "Cả hai, vì INFO là level mặc định của Spring Boot"
    - "Không dòng nào, vì root đã chặn mọi thứ dưới WARN"
  answer: 0
  why: "Level của package áp dụng cho cả package con và thắng level của root. `com.shop.order` ở DEBUG nên INFO được in; `com.shop.user` theo root là WARN nên INFO bị bỏ."
  wrong:
    - "`com.shop.user` không có cấu hình riêng nên theo root là WARN; INFO thấp hơn WARN nên bị bỏ."
    - "INFO chỉ là mặc định khi bạn chưa đặt gì. Ở đây root đã được đổi thành WARN."
    - "Cấu hình cụ thể hơn thắng root: `com.shop.order` đang ở DEBUG nên INFO vẫn được in."
---

## Trả lời ngắn

Code gọi API **SLF4J**, bên dưới mặc định là **Logback** (có sẵn trong các starter). Mặc định ghi ra console ở level **INFO**. Đổi level theo package bằng `logging.level.<package>`.

| Level | Dùng cho |
|---|---|
| `ERROR` | Lỗi cần người xử lý |
| `WARN` | Bất thường nhưng app vẫn chạy |
| `INFO` | Mốc nghiệp vụ chính (mặc định) |
| `DEBUG`, `TRACE` | Chi tiết khi điều tra |

**3 ý phải nói:**

1. SLF4J là API, Logback là bản cài đặt.
2. Mặc định INFO, ghi ra console.
3. `logging.level.<package>` chỉnh từng package.

## 1. Chỉnh level thế nào?

```yaml
logging:
  level:
    root: WARN
    com.shop.order: DEBUG
    org.hibernate.SQL: DEBUG     # in câu SQL
```

Level đặt cho một package áp dụng cho cả package con.

## 2. Viết log sao cho đúng?

```java
private static final Logger log = LoggerFactory.getLogger(OrderService.class);

log.info("Order {} created for user {}", orderId, userId);
log.error("Payment failed for order {}", orderId, ex);   // ex ở cuối để in stack trace
```

Dùng placeholder `{}` thay vì nối chuỗi: level đang tắt thì không tốn công tạo chuỗi. Không log password, token, số thẻ.

## 3. Khi nào cần `logback-spring.xml`?

Khi property không đủ: đổi format, ghi JSON, cấu hình theo profile bằng `<springProfile>`.

## Câu hỏi nối tiếp

- **Đổi level khi app đang chạy được không?** Được, qua endpoint `/actuator/loggers`, không cần restart.
- **Muốn ghi ra file?** Đặt `logging.file.name`; mặc định chỉ ghi console.
- **Bẫy:** "Bật DEBUG cho root trên prod để dễ điều tra." Log tăng vọt, app chậm và dễ lộ dữ liệu; chỉ bật cho package cần xem.
