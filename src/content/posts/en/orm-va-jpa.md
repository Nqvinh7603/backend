---
title: "ORM and JPA: JDBC, Hibernate, entities and repositories"
description: "Why ORM exists, what JDBC, JPA, Hibernate and Spring Data JPA are, how to define entities, repositories and services, how to size the connection pool, manage the schema with Flyway and write equals/hashCode for entities."
date: 2026-11-17
area: database
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [jpa, hibernate, jdbc, spring-data-jpa, hikaricp, flyway]
---

> **ORM and JPA** series: **1. Entities and repositories** · [2. Entity relationships](/en/posts/jpa-quan-he-va-persistence-context) · [3. The E-Learning schema, DTOs, JSON](/en/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

:::summary
```mermaid
flowchart LR
  O["Course object"] -->|"ORM translates"| R[("courses row")]
  R -->|"ORM translates"| O
  T["@Transactional"] -.->|"holds 1 connection<br/>until commit"| P["Pool of 10 connections"]
```

- An ORM removes hundreds of lines of hand-written `ResultSet` mapping; in return it holds connections, generates SQL and guesses the schema for you.
- The layers: Spring Data JPA (repositories) → JPA (the spec) → Hibernate (the implementation) → JDBC + driver → DB.
- A connection is held for the whole transaction: a slow API call inside `@Transactional` drains the pool, and a bigger pool won't save you.
- The schema is the source of truth: Flyway/Liquibase own it, Hibernate only runs `ddl-auto=validate`.
- Entities: `EnumType.STRING`, `SEQUENCE` ids or UUID v7 when you need batching, id-based `equals`, no Lombok `@Data`.

**Read on if:** you're reviewing AI-generated JPA code with `@Transactional`, `ddl-auto` or `@Data`.
:::

::::sheet
### What ORM solves
An `ArrayList` loses data on restart and can't be shared between instances. A database fixes that, but objects and tables don't line up; an **ORM** converts object ↔ row in both directions.

| Java | Relational |
| --- | --- |
| Identity `==`, `equals` | primary key |
| `course.getTeacher()` | foreign key + JOIN |
| Inheritance | none |

### The layers underneath
**JPA** is a specification and doesn't run on its own; **Hibernate** is the default implementation; **Spring Data JPA** generates repositories from interfaces.

```mermaid
flowchart TD
  SD["Spring Data JPA: repositories"] --> JPA["JPA: spec, annotations"]
  JPA --> HB["Hibernate: implementation"]
  HB --> J["JDBC + driver"]
  J --> DB[("MySQL")]
```

### Entity, repository, service
An entity needs `@Id`, a `protected` no-arg constructor and no `final`. The repository is just an interface; the service holds business logic, `@Transactional` and the mapping to **DTOs**.

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = IDENTITY)
    private Long id;
    @Enumerated(EnumType.STRING)
    private CourseStatus status;
    protected Course() {}
}
interface CourseRepository
    extends JpaRepository<Course, Long> {}
```

### Choosing an id strategy
`@GeneratedValue` picks **how ids are generated**, and that decides whether inserts can be batched.

| Strategy | Batch insert | Note |
| --- | --- | --- |
| `IDENTITY` | no | INSERTs at once to learn the id |
| `SEQUENCE` | yes | pre-fetches a block of ids |
| UUID | yes | pick time-ordered v7 |

### Pool and schema in production
A connection is held for **the whole transaction**, not just while SQL runs. Schema changes go through versioned migrations.

- Short transactions matter more than a big pool
- Pool size is system-wide: 10 pods × 20 = 200
- Flyway/Liquibase + `ddl-auto=validate`
- An applied migration is immutable; add a new file

### Remember
- Store enums with `EnumType.STRING`, not `ORDINAL`.
- `equals` by id, constant `hashCode`.
- No Lombok `@Data` on entities.
- Since Boot 3, use `jakarta.persistence.*`.
### Interview points
- JPA vs Hibernate? → JPA is the spec, Hibernate the implementation.
- Why does `IDENTITY` disable batching? → It must INSERT immediately to get the id.
- `findById` or `getReferenceById`? → Need data: findById; just setting an FK: reference.
### Common mistakes
- Calling a slow API inside `@Transactional`, holding connections until the pool drains.
- Using `ddl-auto=update` in production; schemas drift between environments.
- Editing an applied migration; Flyway fails with a checksum mismatch.
::::

## 1. The problem

A course service uses hand-written JDBC: 30 SQL statements, each with 15 lines of `ResultSet` mapping. Adding a `status` column means editing 9 places, and one gets missed. Moving to JPA removes that bug; the next week, a 2-second payment call inside `@Transactional` drains the 10-connection pool at 9 a.m.

## 2. Key idea

Objects and tables are mismatched models (references vs foreign keys, collections vs reverse queries, inheritance vs nothing). An **ORM** translates between them automatically. But it holds connections, generates SQL and guesses the schema for you, so bugs move from "forgot to map a column" to "can't see the cost".

| Layer | Responsibility |
| --- | --- |
| **Spring Data JPA** | generates repositories, queries from method names, paging |
| **JPA** (Jakarta Persistence) | the spec: `@Entity`, `EntityManager`; doesn't run by itself |
| **Hibernate** | Spring Boot's default implementation |
| **JDBC + driver** | the standard interface and each DB's network protocol |
| **Connection pool** (HikariCP) | keeps connections ready for reuse |

`@Transactional` borrows one connection until commit: hold it long and everyone else queues, even while the DB is idle.

### 2.1 Five common failures

| Failure | Symptom | Root cause |
| --- | --- | --- |
| Pool exhaustion | `Connection is not available, request timed out after 30000ms`, low DB CPU | the transaction holds a connection while waiting on I/O |
| Schema drift | works on staging, production lacks a column | `ddl-auto=update` |
| Wrong enums | add one status and old orders change status | enums stored by position (`ORDINAL`, the default) |
| Batch inserts that don't batch | importing 1 million rows = 1 million round trips | `IDENTITY` ids force an immediate INSERT |
| Entities "vanish" from a `Set` | `contains` returns `false` after saving | `hashCode` changes when the id is assigned |

### 2.2 What to use when?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Entity + `JpaRepository` | CRUD, business logic on one aggregate | reports across many tables |
| DTO projections, JDBC, jOOQ | read-only screens, reports, bulk updates | you need dirty checking and cascades |
| `IDENTITY` | MySQL, single inserts | large imports that need batching |
| `SEQUENCE` / UUID v7 | batch inserts | MySQL has no sequences (Hibernate emulates them with a slow table) |
| Flyway + `validate` | every shared environment | a throwaway prototype |

## 3. In Java

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)  // batchable; on MySQL use IDENTITY
    private Long id;
    @Enumerated(EnumType.STRING)                             // never ORDINAL
    private CourseStatus status;
    protected Course() {}                                    // JPA needs it; class not final
}

public interface CourseRepository extends JpaRepository<Course, Long> {
    List<Course> findByStatus(CourseStatus status);          // Spring Data derives the query
}

@Transactional                                               // holds a connection until commit
public CourseResponse publish(long id) {
    Course c = repo.findById(id).orElseThrow();
    c.publish();                                             // dirty checking issues the UPDATE
    return CourseResponse.from(c);                           // map to a DTO while the session is open
}
```

Other languages: C# EF Core; Python SQLAlchemy, Django ORM; Go GORM or sqlc; Node.js Prisma. Spring Boot 3+ uses `jakarta.persistence.*`; Boot 4 comes with Hibernate 7.

::::deep[Entity and repository traps]
- **`equals`/`hashCode`**: the id is `null` before persist, so an id-based `hashCode` changes after saving. Compare by id when it's non-null, and return a per-class constant from `hashCode`.
- **Lombok `@Data`**: the generated `toString`/`hashCode` walk lazy relations: hidden queries, `LazyInitializationException`, `StackOverflowError` with bidirectional relations.
- **UUID v4** fragments InnoDB B-trees; use v7 (Hibernate 7: `@UuidGenerator(style = VERSION_7)`).
- **`save()` on an existing entity** calls `merge` and copies the whole state: binding a form straight onto an entity nulls the missing columns.
- **`deleteByStatus(...)`** SELECTs, then deletes entity by entity: 10,000 rows = 10,001 statements. For one `DELETE ... WHERE`, use `@Modifying @Query`.
- **`getReferenceById`** returns an id-only proxy without a SELECT; good for setting foreign keys, but a wrong id fails late.
- Hibernate 6+ detects the dialect itself; Hibernate 7 removed `MySQL8Dialect`, so drop old `hibernate.dialect` settings.
- Interfaces extending `JpaRepository` don't need `@Repository`.
::::

## 4. Working with AI

**Delegate to AI:** entities generated from migrations, repositories, DTOs and mappers, Testcontainers tests.

**Check yourself:**

- [ ] No HTTP calls, email or sleeps inside `@Transactional`.
- [ ] `ddl-auto` is `validate` (or `none`) in every shared environment; the schema goes through Flyway/Liquibase.
- [ ] Enums use `EnumType.STRING`; entities have no `@Data` and aren't `final`.
- [ ] Large imports don't combine `IDENTITY` with `batch_size` (it has no effect).
- [ ] Controllers return DTOs, not entities.

## 5. Exercises

### Exercise 1: Review a `checkout` that's "transactional, so safe"

A 10-connection pool, a payment gateway with p99 of 2 seconds. Find the bug, say how you'd prove it, fix it.

```java
@Transactional
public OrderResponse checkout(long orderId) {
    Order order = orderRepository.findById(orderId).orElseThrow();
    PaymentResult r = paymentClient.charge(order.getTotal());   // HTTP, ~2 s
    order.markPaid(r.transactionId());
    return OrderResponse.from(order);
}
```

::::deep[Solution to Exercise 1]
- The connection is held through the 2-second HTTP wait: 10 concurrent requests drain the pool, and the 11th waits 30 s then fails. "Rollback if payment fails" is wrong too: a DB rollback doesn't refund money the gateway already took.
- Proof: a load test with 20 parallel requests shows `hikaricp.connections.pending` > 0 while DB CPU stays low.
- Fix: short transaction 1 marks `PAYING`; call `charge` outside any transaction, with a timeout and an idempotency key; short transaction 2 writes `PAID` or `FAILED`; a reconciliation job handles orders stuck in `PAYING`.
::::

### Exercise 2: Read a pool-exhaustion incident

Monday 9 a.m.: `HikariPool-1 - Connection is not available`. `hikaricp.connections.active` = 10 on each pod (10 pods), `pending` = 40, DB CPU 6%. AI suggests raising `maximum-pool-size` to 100. Diagnose and act.

::::deep[Solution to Exercise 2]
- The pool is exhausted while the DB idles: connections are held while **not running SQL**. A thread dump shows the connection-holding threads waiting on HTTP or a lock inside `@Transactional`.
- Don't go to 100: 10 pods × 100 = 1,000 connections, far beyond MySQL's default `max_connections` (151).
- **15 minutes:** take a thread dump; switch off the waiting feature with a flag or cut the HTTP client timeout.
- **Root fix:** move I/O out of transactions, set timeouts on every client, alert when `pending` > 0 for more than a minute.
::::

## Summary

- An ORM translates objects and tables, but hides connections, SQL and the schema.
- `@Transactional` holds a connection until commit; no I/O inside.
- The schema goes through migrations; Hibernate only validates.
- `STRING` enums; `SEQUENCE` ids or UUID v7 when you need batching.
- No `@Data` on entities; be careful with id-based `equals`.

Next: [Part 2: Entity relationships](/en/posts/jpa-quan-he-va-persistence-context).

## Useful phrases for interviews

- "JPA is just the specification; Hibernate is the implementation we actually run."
- "With IDENTITY generation Hibernate can't batch inserts, which is why we moved to sequences on PostgreSQL."
- "Schema changes go through Flyway migrations that we review like any other code; Hibernate only validates."
- "A bigger connection pool doesn't make the database faster; past a certain point it just adds contention."
- "We keep remote calls outside the transaction so we don't hold a connection while waiting on the network."
- "I use getReferenceById when I only need the foreign key, so we skip a pointless SELECT."
- "Once a derived query name needs more than a couple of conditions, I switch to an explicit @Query."
- "Entity equality is based on the id, with a constant hashCode so it survives the move from transient to managed."

Next up: [ORM and JPA part 2: entity relationships, owning sides and mappedBy](/en/posts/jpa-quan-he-va-persistence-context).
