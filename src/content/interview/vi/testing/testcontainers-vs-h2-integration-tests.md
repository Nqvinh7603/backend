---
title: "Integration test với database: khi nào dùng H2, khi nào dùng Testcontainers, và có nên dùng @Transactional để rollback?"
level: mid
access: pro
order: 50
tags: [testcontainers, integration-test, database]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, slow-spring-boot-test-suite, test-pyramid-what-to-unit-test]
---

## Trả lời ngắn

H2 nhanh nhưng là database khác: khác dialect, kiểu dữ liệu, hành vi lock và isolation, không có tính năng riêng như `jsonb`, `ON CONFLICT`, partial index hay `SKIP LOCKED`. Testcontainers chạy đúng PostgreSQL/MySQL phiên bản production trong Docker, nên test bắt được lỗi thật — mặc định nên chọn nó. `@Transactional` trên integration test tiện để rollback nhưng che giấu bug, nên với test luồng đầy đủ hãy dọn dữ liệu bằng cách khác.

## Giải thích sâu

```java
@SpringBootTest
@Testcontainers
class OrderFlowIT {
    @Container @ServiceConnection
    static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:16-alpine");
}
```

`@ServiceConnection` (Boot 3.1+) tự cấu hình `DataSource`. Container `static` dùng chung cho cả class; khởi động mất vài giây, và có thể dùng chung cho cả bộ test bằng singleton pattern hoặc bật reuse.

### Khi nào H2 vẫn chấp nhận được

Query đơn giản, chuẩn SQL, không có Docker trên CI, hoặc dự án nhỏ. Ngay cả khi đó, migration (Flyway/Liquibase) viết cho PostgreSQL thường không chạy trên H2, phải duy trì hai bộ — chi phí ẩn.

### Vì sao @Transactional trên integration test nguy hiểm

- Test và code chạy trong **cùng một transaction**, nên không bao giờ commit: constraint deferred, trigger commit, `@TransactionalEventListener(AFTER_COMMIT)` không chạy.
- Lazy loading "chạy được" trong test vì session còn mở, nhưng production ném `LazyInitializationException`.
- Code dùng `REQUIRES_NEW` hoặc thread khác (async, `@Async`, Kafka listener) không thấy dữ liệu chưa commit.
- Với `RANDOM_PORT`, request HTTP chạy ở thread khác, rollback của test không áp dụng.

Thay thế: xoá dữ liệu bằng `TRUNCATE ... CASCADE` trong `@BeforeEach`, dùng dữ liệu có ID ngẫu nhiên để test không đụng nhau, hoặc `@Sql` dọn bảng. `@DataJpaTest` dùng rollback là hợp lý vì chỉ kiểm repository.

## Mẹo trả lời / Câu hỏi nối tiếp

- Cũng dùng Testcontainers cho Kafka, Redis, LocalStack — nguyên tắc "test với thứ chạy trên production".
- Hỏi tiếp: CI chậm vì khởi động container? Dùng chung container, image nhỏ (`-alpine`), và chạy test song song với schema riêng.
- **Hiểu lầm thường gặp:** test pass trên H2 nghĩa là query đúng trên PostgreSQL. Khác biệt về so sánh chuỗi, timezone, kiểu số và lock thường chỉ lộ ra ở production.
