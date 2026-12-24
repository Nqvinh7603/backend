---
title: "Integration test với database: khi nào dùng H2, khi nào dùng Testcontainers, và có nên dùng @Transactional để rollback?"
level: mid
access: pro
order: 220
subtopic: integration-tests
tags: [testcontainers, integration-test, database]
posts: [test-spring-boot-slice-va-testcontainers, spring-kafka-spring-amqp-thuc-chien]
related: [spring-boot-slice-tests, slow-spring-boot-test-suite, test-pyramid-what-to-unit-test]
quiz:
  question: "Repository dùng `INSERT ... ON CONFLICT` và cột `jsonb` của PostgreSQL. Integration test nên chạy trên gì?"
  options:
    - "PostgreSQL cùng phiên bản production qua Testcontainers"
    - "H2 ở chế độ tương thích PostgreSQL, vì chạy nhanh hơn"
    - "Mock repository bằng Mockito, vì câu SQL không cần test"
    - "H2 kèm `@Transactional` để rollback sau mỗi test"
  answer: 0
  why: "H2 là database khác: không có toán tử `jsonb`, khác dialect và lock, nên test xanh vẫn có thể hỏng trên production. Chế độ tương thích chỉ giả lập một phần cú pháp."
  wrong:
    - "Chế độ tương thích chỉ giả lập một phần cú pháp; H2 không có toán tử `jsonb` và khác PostgreSQL về lock."
    - "Câu SQL chính là thứ cần test ở repository; mock repository thì `ON CONFLICT` và `jsonb` không hề chạy."
    - "Rollback chỉ giúp dọn dữ liệu. Database vẫn là H2 nên `ON CONFLICT` và `jsonb` không được kiểm đúng."
---

## Trả lời ngắn

**H2** nhanh nhưng là **database khác**. **Testcontainers** chạy đúng PostgreSQL/MySQL **bản production** trong Docker, nên mặc định chọn nó. `@Transactional` trên integration test tiện dọn dữ liệu nhưng **che giấu bug**.

```mermaid
flowchart TD
  Q["Test chạm database"] --> H["H2: nhanh<br/>nhưng DB khác"]
  Q --> T["Testcontainers<br/>đúng DB production"]
  H -->|"thiếu toán tử jsonb, khác lock"| X["Lọt bug thật"]
  T -->|"dọn dữ liệu"| C["TRUNCATE, ID ngẫu nhiên, @Sql"]
```



**3 ý phải nói:**

1. H2 thiếu toán tử `jsonb`, khác lock.
2. Chọn Testcontainers, dùng chung một container.
3. Dọn dữ liệu bằng TRUNCATE, không bằng rollback.

## 1. Vì sao không tin H2?

Giống tập lái trên xe số tự động rồi đi thi xe số sàn: kỹ năng gần giống nhưng chỗ khác nhau mới làm rớt.

- Khác kiểu dữ liệu, cú pháp (không có `ON CONFLICT DO UPDATE`), cách khoá dòng.
- Migration viết cho PostgreSQL thường không chạy trên H2.

## 2. Cấu hình Testcontainers thế nào?

```java
@SpringBootTest
@Testcontainers
class OrderFlowIT {
  @Container @ServiceConnection   // tự cấu hình DataSource
  static PostgreSQLContainer pg = new PostgreSQLContainer("postgres:18-alpine");
}
```

Ghim đúng phiên bản production; `static` để cả class dùng chung. Testcontainers 2 dùng `org.testcontainers.postgresql.PostgreSQLContainer`, không còn `<?>`; class cũ ở `org.testcontainers.containers` đã deprecated.

## 3. Vì sao `@Transactional` trên test nguy hiểm?

Test rollback nên **không bao giờ commit**:

- Listener chạy sau commit không bao giờ chạy.
- Lazy loading "chạy được" vì session còn mở, production thì lỗi.
- Request HTTP thật (`RANDOM_PORT`) chạy ở thread khác, rollback không áp dụng.

Thay bằng `TRUNCATE` trong `@BeforeEach` hoặc dữ liệu có ID ngẫu nhiên.

## Câu hỏi nối tiếp

- **Ngoài DB còn dùng cho gì?** Kafka, Redis: test với đúng thứ chạy production. AWS thì LocalStack; từ 3/2026 image mới cần auth token.
- **CI chậm vì khởi động container?** Dùng chung container, image `-alpine`, chạy song song.
- **Bẫy:** "Pass trên H2 là đúng trên PostgreSQL." Khác biệt về chuỗi, timezone, lock thường chỉ lộ ở production.
