---
title: "For database integration tests, when do you use H2 vs Testcontainers, and should you roll back with @Transactional?"
level: mid
access: pro
order: 220
subtopic: integration-tests
tags: [testcontainers, integration-test, database]
posts: [test-spring-boot-slice-va-testcontainers]
related: [spring-boot-slice-tests, slow-spring-boot-test-suite, test-pyramid-what-to-unit-test]
quiz:
  question: "A repository uses PostgreSQL's `INSERT ... ON CONFLICT` and a `jsonb` column. What should its integration tests run against?"
  options:
    - "PostgreSQL at the production version, run with Testcontainers"
    - "H2 in PostgreSQL compatibility mode, because it is faster"
    - "A Mockito mock of the repository, since SQL needs no tests"
    - "H2 with `@Transactional` to roll back after each test"
  answer: 0
  why: "H2 is a different database: no `jsonb`, different dialect and locking, so a green test can still fail in production. Compatibility mode only imitates part of the syntax."
---

## Short answer

**H2** is fast but it's **a different database**; **Testcontainers** runs the exact PostgreSQL/MySQL **production version** in Docker, so it's **the default choice**. `@Transactional` on integration tests makes rollback easy but **hides bugs**.

```mermaid
flowchart TD
  Q["Test touches the database"] --> H["H2: fast<br/>but a different DB"]
  Q --> T["Testcontainers<br/>the production DB"]
  H -->|"no jsonb, SKIP LOCKED"| X["Real bugs slip"]
  T -->|"clean up data"| C["TRUNCATE, random IDs, @Sql"]
```

**3 points to say:**

1. **H2** differs in dialect, data types, locking, isolation; it lacks `jsonb`, `ON CONFLICT`, partial indexes, `SKIP LOCKED`.
2. Default to **Testcontainers**, **sharing one container** across the suite.
3. **`@Transactional`** on full-flow tests **hides bugs**; clean up with TRUNCATE, random IDs or `@Sql`.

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

## Follow-up questions

- **Beyond databases?** Kafka, Redis, LocalStack: the principle is "test against what runs in production".
- **CI slow from container startup?** Share containers, use small images (`-alpine`), run in parallel with separate schemas.
- **Which image version?** Pin the production version; never `latest`.
- **Trap:** "Passing on H2 means the query works on PostgreSQL." Differences in string comparison, timezones, numeric types and locking often show up only in production.
