---
title: "For database integration tests, when do you use H2 vs Testcontainers, and should you roll back with @Transactional?"
level: mid
access: pro
order: 50
tags: [testcontainers, integration-test, database]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, slow-spring-boot-test-suite, test-pyramid-what-to-unit-test]
---

## Short answer

H2 is fast but it's a different database: different dialect, data types, locking and isolation behaviour, and none of the vendor features like `jsonb`, `ON CONFLICT`, partial indexes or `SKIP LOCKED`. Testcontainers runs the exact PostgreSQL/MySQL version you use in production inside Docker, so tests catch real bugs — make it the default. `@Transactional` on integration tests is a convenient rollback but hides bugs, so for full-flow tests clean up data another way.

## Deep dive

```java
@SpringBootTest
@Testcontainers
class OrderFlowIT {
    @Container @ServiceConnection
    static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:16-alpine");
}
```

`@ServiceConnection` (Boot 3.1+) wires the `DataSource` automatically. A `static` container is shared across the class; startup takes a few seconds, and you can share it across the whole suite with a singleton pattern or by enabling reuse.

### When H2 is still acceptable

Simple, standard SQL, no Docker on CI, or a small project. Even then, migrations (Flyway/Liquibase) written for PostgreSQL often don't run on H2, so you maintain two sets — a hidden cost.

### Why @Transactional on integration tests is dangerous

- The test and the code share **one transaction** that never commits: deferred constraints, commit triggers and `@TransactionalEventListener(AFTER_COMMIT)` never fire.
- Lazy loading "works" in the test because the session is still open, while production throws `LazyInitializationException`.
- Code using `REQUIRES_NEW` or another thread (async, `@Async`, a Kafka listener) can't see uncommitted data.
- With `RANDOM_PORT`, the HTTP request runs on a different thread and the test's rollback doesn't apply.

Alternatives: `TRUNCATE ... CASCADE` in `@BeforeEach`, random IDs so tests don't collide, or `@Sql` cleanup scripts. Rollback is fine in `@DataJpaTest`, which only checks repositories.

## Tips & follow-ups

- Use Testcontainers for Kafka, Redis and LocalStack too — the principle is "test against what runs in production".
- Follow-up: CI slowed down by container startup? Share containers, use small images (`-alpine`), and run tests in parallel with separate schemas.
- **Common misconception:** passing on H2 means the query is correct on PostgreSQL. Differences in string comparison, time zones, numeric types and locking often show up only in production.
