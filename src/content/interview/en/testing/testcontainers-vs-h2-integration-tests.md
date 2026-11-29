---
title: "For database integration tests, when do you use H2 vs Testcontainers, and should you roll back with @Transactional?"
level: mid
access: pro
order: 220
subtopic: integration-tests
tags: [testcontainers, integration-test, database]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, slow-spring-boot-test-suite, test-pyramid-what-to-unit-test]
---

## Short answer

**H2** is fast but it is **a different database**: different dialect, types, locking and isolation behavior, and no `jsonb`, `ON CONFLICT`, partial indexes or `SKIP LOCKED`. **Testcontainers** runs the exact **production version** of PostgreSQL/MySQL in Docker, so tests catch real bugs: **make it the default**. `@Transactional` on integration tests is handy for rollback but **hides bugs**; for full-flow tests clean up data another way.

## 1. How do you set up Testcontainers?

```java
@SpringBootTest
@Testcontainers
class OrderFlowIT {
    @Container @ServiceConnection
    static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:18-alpine");  // same version as production
}
```

`@ServiceConnection` (Boot 3.1+) configures the `DataSource` automatically. A `static` container is shared by the class; share it across the suite with a singleton or reuse.

## 2. When is H2 still acceptable?

Simple, standard SQL, no Docker on CI, a small project. Even then, Flyway/Liquibase migrations written for PostgreSQL often **won't run on H2**, so you maintain two sets: a hidden cost.

## 3. Why is `@Transactional` on an integration test dangerous?

- **It never commits**: deferred constraints, commit-time triggers and `@TransactionalEventListener(AFTER_COMMIT)` never run.
- **Lazy loading "works"** because the session is still open; production throws `LazyInitializationException`.
- **Other threads can't see the data**: `REQUIRES_NEW`, `@Async`, Kafka listeners.
- **With `RANDOM_PORT`**: HTTP requests run on other threads, so the test's rollback doesn't apply.

**Alternatives**: `TRUNCATE ... CASCADE` in `@BeforeEach`, random ids so tests don't collide, or `@Sql` cleanup. Rollback in `@DataJpaTest` is fine since it only checks repositories.

## Summary

- H2 is a different DB; Testcontainers runs the production DB.
- Default to Testcontainers with shared containers.
- `@Transactional` on full-flow tests hides bugs.
- Clean up with TRUNCATE, random ids or `@Sql`.

## Follow-up questions

- **Beyond databases?** Kafka, Redis, LocalStack: the principle is "test against what runs in production".
- **CI slow from container startup?** Share containers, use small images (`-alpine`), run in parallel with separate schemas.
- **Which image version?** Pin the production version; never `latest`.
- **Trap:** "Passing on H2 means the query works on PostgreSQL." Differences in string comparison, timezones, numeric types and locking often show up only in production.
