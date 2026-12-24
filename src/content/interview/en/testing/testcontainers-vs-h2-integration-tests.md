---
title: "For database integration tests, when do you use H2 vs Testcontainers, and should you roll back with @Transactional?"
level: mid
access: pro
order: 220
subtopic: integration-tests
tags: [testcontainers, integration-test, database]
posts: [test-spring-boot-slice-va-testcontainers, spring-kafka-spring-amqp-thuc-chien]
related: [spring-boot-slice-tests, slow-spring-boot-test-suite, test-pyramid-what-to-unit-test]
quiz:
  question: "A repository uses PostgreSQL's `INSERT ... ON CONFLICT` and a `jsonb` column. What should its integration tests run against?"
  options:
    - "PostgreSQL at the production version, run with Testcontainers"
    - "H2 in PostgreSQL compatibility mode, because it is faster"
    - "A Mockito mock of the repository, since SQL needs no tests"
    - "H2 with `@Transactional` to roll back after each test"
  answer: 0
  why: "H2 is a different database: no `jsonb` operators, different dialect and locking, so a green test can still fail in production. Compatibility mode only imitates part of the syntax."
  wrong:
    - "Compatibility mode only imitates part of the syntax; H2 has no `jsonb` operators and locks differently from PostgreSQL."
    - "The SQL is exactly what a repository test must check; with a mocked repository `ON CONFLICT` and `jsonb` never run."
    - "Rollback only cleans up data. The database is still H2, so `ON CONFLICT` and `jsonb` are not really tested."
---

## Short answer

**H2** is fast but **a different database**. **Testcontainers** runs the real PostgreSQL/MySQL **production version** in Docker, so pick it by default. `@Transactional` on an integration test cleans data but **hides bugs**.

```mermaid
flowchart TD
  Q["Test touches the database"] --> H["H2: fast<br/>but a different DB"]
  Q --> T["Testcontainers<br/>the production DB"]
  H -->|"no jsonb operators, other locking"| X["Real bugs slip"]
  T -->|"clean up data"| C["TRUNCATE, random IDs, @Sql"]
```



**3 points to say:**

1. H2 lacks `jsonb` operators, `ON CONFLICT DO UPDATE`, and locks differently.
2. Use Testcontainers with one shared container.
3. Clean data with TRUNCATE, not rollback.

## 1. Why not trust H2?

Like learning to drive an automatic and taking the test in a manual: close enough, but the differences fail you.

- Different data types, syntax and row locking.
- Migrations written for PostgreSQL often don't run on H2.

## 2. How do you set up Testcontainers?

```java
@SpringBootTest
@Testcontainers
class OrderFlowIT {
  @Container @ServiceConnection   // configures the DataSource for you
  static PostgreSQLContainer pg = new PostgreSQLContainer("postgres:18-alpine");
}
```

Pin the production version; `static` shares it across the class. Testcontainers 2 uses `org.testcontainers.postgresql.PostgreSQLContainer`, with no `<?>`; the old class in `org.testcontainers.containers` is deprecated.

## 3. Why is `@Transactional` on a test dangerous?

The test rolls back, so it **never commits**:

- Listeners that run after commit never run.
- Lazy loading "works" because the session is still open; production fails.
- Real HTTP requests (`RANDOM_PORT`) run on another thread, so the rollback doesn't apply.

Use `TRUNCATE` in `@BeforeEach` or data with random IDs instead.

## Follow-up questions

- **Besides the DB?** Kafka, Redis: test against what runs in production. For AWS, LocalStack; new images need an auth token since 3/2026.
- **CI slow because of container startup?** Share the container, use `-alpine` images, run in parallel.
- **Trap:** "Passing on H2 means correct on PostgreSQL." Differences in strings, time zones and locks often show up only in production.
