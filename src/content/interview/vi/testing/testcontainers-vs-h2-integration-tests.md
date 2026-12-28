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

Mặc định chọn Testcontainers: nó chạy đúng PostgreSQL hay MySQL bản production trong Docker. H2 nhanh nhưng là database khác. Rollback bằng `@Transactional` che mất bug xảy ra lúc commit.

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

## 1. SQL của PostgreSQL có câu không chạy trên H2

Câu `INSERT ... ON CONFLICT DO UPDATE` chạy tốt trên PostgreSQL nhưng H2 báo lỗi cú pháp, kể cả khi bật chế độ tương thích. Toán tử của `jsonb` cũng không có. Migration viết cho PostgreSQL vì thế thường hỏng ngay lúc khởi động test.

Khó thấy hơn là những câu chạy được ở cả hai bên nhưng khoá dòng khác nhau: test xanh trên H2, lên production mới sai. H2 chỉ hợp khi ứng dụng dùng SQL rất cơ bản và máy chạy test không có Docker.

## 2. Khai báo PostgreSQL container với `@ServiceConnection`

```java
@SpringBootTest
@Testcontainers
class OrderFlowIT {
  @Container @ServiceConnection   // tự cấu hình DataSource
  static PostgreSQLContainer pg = new PostgreSQLContainer("postgres:19-alpine");
}
```

Ghi đúng phiên bản production đang chạy. Có `static` thì mọi test trong class dùng chung một container. Từ Testcontainers 2, import `org.testcontainers.postgresql.PostgreSQLContainer`, không còn `<?>`; class cũ trong `org.testcontainers.containers` đã deprecated.

## 3. `@Transactional` trên test bỏ qua bước commit

Mỗi test xong là rollback, nên một số đường chạy khác hẳn production:

- Listener chạy sau commit không được gọi.
- Lazy loading vẫn chạy vì session còn mở, trong khi production ném lỗi.
- Request HTTP thật (`RANDOM_PORT`) chạy ở thread khác và tự commit, nên rollback không dọn được.

Nên `TRUNCATE` trong `@BeforeEach`, hoặc cho mỗi test dữ liệu có ID ngẫu nhiên.

## Câu hỏi nối tiếp

- **Ngoài DB còn dùng cho gì?** Kafka, Redis. AWS thì có LocalStack; từ 3/2026 image mới cần auth token.
- **CI chậm vì khởi động container?** Dùng chung container giữa các class, chọn image `-alpine`, chạy song song.
- **Bẫy:** Pass trên H2 chưa đủ để kết luận query đúng trên PostgreSQL. So sánh chuỗi, timezone và lock là ba chỗ hay lệch.
