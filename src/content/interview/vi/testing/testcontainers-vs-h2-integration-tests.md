---
title: "Integration test với database: khi nào dùng H2, khi nào dùng Testcontainers, và có nên dùng @Transactional để rollback?"
level: mid
access: pro
order: 220
subtopic: integration-tests
tags: [testcontainers, integration-test, database]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, slow-spring-boot-test-suite, test-pyramid-what-to-unit-test]
quiz:
  question: "Repository dùng `INSERT ... ON CONFLICT` và cột `jsonb` của PostgreSQL. Integration test nên chạy trên gì?"
  options:
    - "PostgreSQL cùng phiên bản production qua Testcontainers"
    - "H2 ở chế độ tương thích PostgreSQL, vì chạy nhanh hơn"
    - "Mock repository bằng Mockito, vì câu SQL không cần test"
    - "H2 kèm `@Transactional` để rollback sau mỗi test"
  answer: 0
  why: "H2 là database khác: thiếu `jsonb`, khác dialect và lock, nên test xanh vẫn có thể hỏng trên production. Chế độ tương thích chỉ giả lập một phần cú pháp."
---

## Trả lời ngắn

**H2** nhanh nhưng là **database khác**; **Testcontainers** chạy đúng PostgreSQL/MySQL **phiên bản production** trong Docker, nên **mặc định nên chọn**. `@Transactional` trên integration test tiện rollback nhưng **che giấu bug**.

```mermaid
flowchart TD
  Q["Test chạm database"] --> H["H2: nhanh<br/>nhưng DB khác"]
  Q --> T["Testcontainers<br/>đúng DB production"]
  H -->|"thiếu jsonb, SKIP LOCKED"| X["Lọt bug thật"]
  T -->|"dọn dữ liệu"| C["TRUNCATE, ID ngẫu nhiên, @Sql"]
```

**3 ý phải nói:**

1. **H2** khác dialect, kiểu dữ liệu, lock, isolation; thiếu `jsonb`, `ON CONFLICT`, partial index, `SKIP LOCKED`.
2. Mặc định chọn **Testcontainers**, **dùng chung container** cho cả suite.
3. **`@Transactional`** trên test luồng đầy đủ **che bug**; dọn dữ liệu bằng TRUNCATE, ID ngẫu nhiên hoặc `@Sql`.

## 1. Cấu hình Testcontainers thế nào?

```java
@SpringBootTest
@Testcontainers
class OrderFlowIT {
    @Container @ServiceConnection
    static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:18-alpine");  // cùng bản với production
}
```

`@ServiceConnection` (Boot 3.1+) tự cấu hình `DataSource`. Container `static` dùng chung cho cả class; dùng chung cả bộ test bằng singleton hoặc bật reuse.

## 2. Khi nào H2 vẫn chấp nhận được?

Query đơn giản, chuẩn SQL, CI không có Docker, dự án nhỏ. Kể cả khi đó, migration Flyway/Liquibase viết cho PostgreSQL thường **không chạy trên H2**, phải duy trì hai bộ: chi phí ẩn.

## 3. Vì sao `@Transactional` trên integration test nguy hiểm?

- **Không bao giờ commit**: constraint deferred, trigger lúc commit, `@TransactionalEventListener(AFTER_COMMIT)` không chạy.
- **Lazy loading "chạy được"** vì session còn mở; production ném `LazyInitializationException`.
- **Thread khác không thấy dữ liệu**: `REQUIRES_NEW`, `@Async`, Kafka listener.
- **Với `RANDOM_PORT`**: request HTTP chạy ở thread khác, rollback của test không áp dụng.

**Thay thế**: `TRUNCATE ... CASCADE` trong `@BeforeEach`, dữ liệu có ID ngẫu nhiên để test không đụng nhau, hoặc `@Sql` dọn bảng. `@DataJpaTest` dùng rollback thì hợp lý vì chỉ kiểm repository.

## Câu hỏi nối tiếp

- **Ngoài DB còn dùng cho gì?** Kafka, Redis, LocalStack: nguyên tắc "test với thứ chạy trên production".
- **CI chậm vì khởi động container?** Dùng chung container, image nhỏ (`-alpine`), chạy song song với schema riêng.
- **Phiên bản image chọn sao?** Ghim đúng phiên bản production, đừng dùng `latest`.
- **Bẫy:** "Pass trên H2 là query đúng trên PostgreSQL." Khác biệt về so sánh chuỗi, timezone, kiểu số và lock thường chỉ lộ ra ở production.
