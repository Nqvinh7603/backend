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

Default to Testcontainers: it runs the same PostgreSQL or MySQL version as production in Docker. H2 is fast but is a different database. Avoid rolling back with `@Transactional`, because a test that never commits leaves some bugs hidden.

```mermaid
flowchart TD
  Q["Test touches the database"] --> H["H2: fast<br/>but a different DB"]
  Q --> T["Testcontainers<br/>the production DB"]
  H -->|"no jsonb operators, other locking"| X["Real bugs slip"]
  T -->|"clean up data"| C["TRUNCATE, random IDs, @Sql"]
```

**3 points to say:**

1. H2 lacks `jsonb` operators and locks differently.
2. Use Testcontainers with one shared container.
3. Clean data with TRUNCATE, not rollback.

## 1. Some PostgreSQL statements don't run on H2

`INSERT ... ON CONFLICT DO UPDATE` works on PostgreSQL, but H2 reports a syntax error even in compatibility mode. The `jsonb` operators are missing too. Migrations written for PostgreSQL therefore often fail as soon as the tests start.

Harder to spot are statements that run on both but lock rows differently: the test is green on H2 and the bug appears in production. H2 fits only when the application uses very basic SQL and the test machine has no Docker.

## 2. Declaring a PostgreSQL container with `@ServiceConnection`

```java
@SpringBootTest
@Testcontainers
class OrderFlowIT {
  @Container @ServiceConnection   // configures the DataSource for you
  static PostgreSQLContainer pg = new PostgreSQLContainer("postgres:18-alpine");
}
```

Write the exact version production runs. With `static`, every test in the class shares one container. From Testcontainers 2, import `org.testcontainers.postgresql.PostgreSQLContainer`, with no `<?>`; the old class in `org.testcontainers.containers` is deprecated.

## 3. `@Transactional` on a test skips the commit

Each test ends in a rollback, so some paths behave differently from production:

- Listeners that run after commit are never called.
- Lazy loading works because the session is still open, while production throws.
- Real HTTP requests (`RANDOM_PORT`) run on another thread and commit on their own, so the rollback can't clean them up.

Run `TRUNCATE` in `@BeforeEach`, or give each test data with random IDs.

## Follow-up questions

- **What else is it used for besides the DB?** Kafka and Redis. For AWS there is LocalStack; new images need an auth token since 3/2026.
- **CI is slow because of container startup?** Share containers across classes, pick `-alpine` images, run in parallel.
- **Trap:** Passing on H2 isn't enough to say a query is right on PostgreSQL. String comparison, time zones and locks are three places where they often differ.
