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

Code gọi API SLF4J, bên dưới mặc định là Logback, có sẵn trong các starter. Log ra console từ level INFO trở lên. Muốn đổi cho một package thì đặt `logging.level.<package>`.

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

## 1. `logging.level` của package thắng level của root

Bạn thêm `log.debug(...)` vào `OrderService`, chạy lại app mà console không có dòng đó. Level mặc định là INFO, còn DEBUG thấp hơn nên bị bỏ. Hạ level cho đúng package đang xem:

```yaml
logging:
  level:
    root: WARN
    com.shop.order: DEBUG
    org.hibernate.SQL: DEBUG     # in câu SQL
```

Dòng `com.shop.order` áp dụng cho cả package con như `com.shop.order.service`. Package không có dòng riêng, ví dụ `com.shop.user`, thì theo root, nên chỉ in WARN và ERROR.

## 2. Ghi log bằng placeholder `{}` và truyền exception ở cuối

```java
private static final Logger log = LoggerFactory.getLogger(OrderService.class);

log.info("Order {} created for user {}", orderId, userId);
log.error("Payment failed for order {}", orderId, ex);   // ex ở cuối để in stack trace
```

Khi level đang tắt, SLF4J không ghép chuỗi, còn viết `"Order " + orderId` thì Java luôn ghép trước rồi mới gọi hàm. Password, token và số thẻ không được đưa vào log.

## 3. `logback-spring.xml` dành cho phần property không làm được

Đổi level, ghi file hay đổi pattern đều có property. Ghi JSON cũng vậy: từ Boot 3.4 chỉ cần `logging.structured.format.console=ecs`. Cần file XML khi muốn nhiều appender riêng, hoặc cấu hình khác nhau theo profile bằng `<springProfile>`.

## Câu hỏi nối tiếp

- **Đổi level khi app đang chạy được không?** Được, gửi `POST` tới `/actuator/loggers/<package>`. Restart thì level về như trong file cấu hình.
- **Muốn ghi ra file?** Đặt `logging.file.name`; mặc định chỉ ghi console.
- **Bẫy:** Bật DEBUG cho root trên prod làm mọi thư viện cùng ghi log, app chậm đi và dữ liệu khách dễ lọt vào log. Chỉ bật cho package cần xem, xong thì tắt.
