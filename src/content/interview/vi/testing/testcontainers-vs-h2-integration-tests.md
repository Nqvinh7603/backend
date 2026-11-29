---
title: "Integration test với database: khi nào dùng H2, khi nào dùng Testcontainers, và có nên dùng @Transactional để rollback?"
level: mid
access: pro
order: 220
subtopic: integration-tests
tags: [testcontainers, integration-test, database]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, slow-spring-boot-test-suite, test-pyramid-what-to-unit-test]
---

## Trả lời ngắn

**H2** nhanh nhưng là **database khác**: khác dialect, kiểu dữ liệu, hành vi lock và isolation, thiếu `jsonb`, `ON CONFLICT`, partial index, `SKIP LOCKED`. **Testcontainers** chạy đúng PostgreSQL/MySQL **phiên bản production** trong Docker, nên bắt được lỗi thật: **mặc định nên chọn**. `@Transactional` trên integration test tiện để rollback nhưng **che giấu bug**; test luồng đầy đủ thì dọn dữ liệu cách khác.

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

## Tóm tắt

- H2 là DB khác; Testcontainers chạy đúng DB production.
- Mặc định chọn Testcontainers, dùng chung container.
- `@Transactional` trên test luồng đầy đủ che bug.
- Dọn dữ liệu bằng TRUNCATE, ID ngẫu nhiên hoặc `@Sql`.

## Câu hỏi nối tiếp

- **Ngoài DB còn dùng cho gì?** Kafka, Redis, LocalStack: nguyên tắc "test với thứ chạy trên production".
- **CI chậm vì khởi động container?** Dùng chung container, image nhỏ (`-alpine`), chạy song song với schema riêng.
- **Phiên bản image chọn sao?** Ghim đúng phiên bản production, đừng dùng `latest`.
- **Bẫy:** "Pass trên H2 là query đúng trên PostgreSQL." Khác biệt về so sánh chuỗi, timezone, kiểu số và lock thường chỉ lộ ra ở production.
