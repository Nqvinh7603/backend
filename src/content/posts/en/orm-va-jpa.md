---
title: "ORM and JPA: JDBC, Hibernate, entities and repositories"
description: "Adding one column means changing nine places, and one gets missed. An ORM removes that hand copying, but it also hides the connection and the SQL it sends. Write your first entity and repository, then see what tends to break in production."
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
An ORM copies data between objects and tables for you. JPA is the specification, Hibernate is the library that implements it, and Spring Data JPA writes the repository part. In return you have to remember what it hides: a transaction keeps one connection until it commits, and the table structure should be left to migrations.
:::

::::sheet
### ORM converts between objects and tables
An **ORM** copies data between Java objects and table rows in both directions, so you don't read each column by hand with JDBC.

| Java | Relational |
| --- | --- |
| Identity `==`, `equals` | primary key |
| `course.getTeacher()` | foreign key + JOIN |
| Inheritance | none |

### JPA, Hibernate, Spring Data JPA and JDBC
**JPA** is the specification and **Hibernate** implements it. **Spring Data JPA** generates repositories from the interfaces you declare.

```mermaid
flowchart TD
  SD["Spring Data JPA: repositories"] --> JPA["JPA: spec, annotations"]
  JPA --> HB["Hibernate: implementation"]
  HB --> J["JDBC + driver"]
  J --> DB[("MySQL")]
```

### Writing the entity, repository and service
An entity needs `@Id`, a no-arg constructor and a class that isn't `final`. The repository is just an interface. The service holds business logic, `@Transactional` and the mapping to DTOs.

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

### Choosing IDENTITY, SEQUENCE or UUID for ids
`@GeneratedValue` sets how ids are generated. That choice decides whether Hibernate can group many INSERTs into one trip.

| Strategy | Batch insert | Note |
| --- | --- | --- |
| `IDENTITY` | no | must INSERT before the id is known |
| `SEQUENCE` | yes | reserves a block of ids in advance |
| UUID | yes | prefer v7, which is ordered by time |

### Connection pool and Flyway in production
A transaction holds its connection until commit, even while no SQL is running. Table structure changes through versioned migration files.

- Keep transactions short before raising the pool size.
- 10 pods with 20 connections each make 200.
- Flyway changes tables, Hibernate uses `ddl-auto=validate`.
- Never edit an applied migration; add a new file.

### Remember
- Store enums with `EnumType.STRING`, not `ORDINAL`.
- `equals` compares ids, `hashCode` returns a constant.
- Don't put Lombok's `@Data` on entities.
- Since Spring Boot 3 the package is `jakarta.persistence`.
### Interview points
- How does JPA differ from Hibernate? → JPA is the specification, Hibernate implements it.
- Why does `IDENTITY` prevent batching? → Each row must be inserted before its id is known.
- `findById` or `getReferenceById`? → `findById` when you need the data, `getReferenceById` to set a foreign key.
### Common mistakes
- Calling a slow API inside `@Transactional`, which holds connections until the pool is empty.
- Using `ddl-auto=update` in production, which leaves tables different between environments.
- Editing an applied migration, which makes Flyway fail with a checksum mismatch.
::::

A course service has 30 SQL queries, each with about 15 lines of Java that copy columns into an object by hand. The day the table gets a new `status` column, there are 9 places to change, and you change 8. The last screen shows courses with no status, and nothing reports an error. An ORM (object relational mapping) does that copying for you.

## Write an entity and repository with Spring Data JPA

**Declare once which class matches which table, and Spring Data generates the queries while Hibernate sends an `UPDATE` when an object changes.**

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

- `Course` is an entity, and each object matches one row in the table.
- `CourseRepository` is only an interface. Spring Data reads the name `findByStatus` and generates the SQL.
- `publish` never calls save, yet the table changes: at the end of the transaction, Hibernate compares with the original values and sends an `UPDATE` if they differ (dirty checking).
- What comes back is a DTO, an object with only the fields you want to send out.

| Name | Role |
| --- | --- |
| Spring Data JPA | Writes the repositories |
| JPA | The specification: which annotations exist and what they must do |
| Hibernate | The library that follows it |
| JDBC | The bottom layer, sends SQL and gets a `ResultSet` |

If an old article uses `javax.persistence`, change it to `jakarta.persistence`, the name since Spring Boot 3.

## HTTP calls inside @Transactional exhaust the connection pool

**`@Transactional` keeps a connection until commit, so anything that waits for the network belongs outside the transaction.**

```mermaid
flowchart LR
  O["Course object"] -->|"ORM translates"| R[("courses row")]
  R -->|"ORM translates"| O
  T["@Transactional"] -.->|"holds 1 connection<br/>until commit"| P["Pool of 10 connections"]
```

Opening a database connection is slow, so the app keeps a group ready for reuse (a connection pool), 10 by default with HikariCP in Spring Boot.

Put a 2-second payment call inside the transaction and the whole service handles only 5 requests per second. With more customers than that, whoever waits over 30 seconds gets `Connection is not available, request timed out after 30000ms`, while the database CPU is almost idle.

A bigger pool only makes the error show up later. When you read code written by an AI, check first whether a `@Transactional` method calls HTTP or sends an email.

## Flyway for table changes, EnumType.STRING and SEQUENCE

**Let Flyway change the tables and Hibernate only check them with `validate`, because `ddl-auto=update` slowly makes each environment's tables different.**

`update` never drops or renames a column and keeps no record of what it changed. With `validate`, the app won't start if a table doesn't match its entity.

| Choice in the entity | Why |
| --- | --- |
| `EnumType.STRING` | The default stores the position, so inserting a status in the middle later changes what old data means |
| `SEQUENCE` (PostgreSQL) | Hibernate reserves a block of ids in advance, so it can group many inserts |
| `IDENTITY` (MySQL, which has no sequences) | The id is only known after each insert, so batching does nothing. Import a million rows with plain JDBC |

::::deep[A few more entity and repository traps]
Don't put Lombok's `@Data` on an entity. The `toString` and `hashCode` it generates walk through related objects, which triggers extra queries, or loops until `StackOverflowError` when two entities point at each other.

If you write `equals` yourself, compare by id when the id isn't `null`, and have `hashCode` return a constant. A new object has no id yet. If `hashCode` uses the id, it changes after saving, and an object you put in a `HashSet` earlier can no longer be found.

`save()` on an entity that already has an id calls `merge`, which overwrites every field. Bind form data straight to an entity and save it, and any field the form didn't send becomes `null`.

`deleteByStatus(...)` loads all the rows and deletes them one at a time, so 10,000 rows take 10,001 statements. For a single `DELETE`, write `@Modifying @Query`.

`getReferenceById` returns a stand-in object that only holds the id and doesn't read the database. It suits the case where you only need to set a foreign key. If the id is wrong, you only get an error when the change is written to the database.

Since Hibernate 6 the dialect is detected automatically. If an old config sets `hibernate.dialect` to `MySQL8Dialect`, remove it, because Hibernate 7 no longer has that class. If you need UUIDs, use `@UuidGenerator(style = VERSION_7)`.
::::

## Use SQL instead of an ORM for reports and bulk changes

**An ORM fits when you load a few objects, change them and save. For reports and bulk changes, SQL is shorter and faster.**

Examples: adding up numbers from five tables, or changing one column across a hundred thousand rows. Using both in one project is normal. [Part 2](https://steelreed.com/en/posts/jpa-quan-he-va-persistence-context/) connects a course with its teacher, chapters and lessons.

## Exercises

### Exercise 1: Calling a payment gateway inside @Transactional

An AI writes this checkout method and says "it has @Transactional, so it's safe". The pool has 10 connections and the payment gateway sometimes takes 2 seconds. Find the bug, say how you would prove it, and fix it.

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
The connection is held for the full 2 seconds of waiting for the gateway, so you get at most 5 requests per second. Beyond that, requests queue up and then fail. There is a worse bug: if `markPaid` fails, the database goes back to where it was, but the gateway has already taken the money.

To prove it, send 20 requests at once and watch the `hikaricp.connections.pending` metric. It goes above 0 while the database CPU stays low.

Split it into three parts. A first short transaction moves the order to `PAYING`. Then call `charge` outside any transaction, with a timeout and an id for this one payment (an idempotency key), so that calling again can't charge twice. A second short transaction writes `PAID` or `FAILED`. Add a job that asks the gateway about orders stuck in `PAYING`.
::::

### Exercise 2: Pool exhausted while database CPU is at 6%

Monday, 9 a.m., the log is full of `HikariPool-1 - Connection is not available`. The app runs 10 copies, each with `hikaricp.connections.active` = 10 and `pending` = 40. Database CPU is 6%. An AI suggests raising `maximum-pool-size` to 100. What do you think, and what do you do?

::::deep[Solution to Exercise 2]
The connections have run out while the database is idle, so they are being held while no SQL is running. Take a thread dump, a record of which line each thread is currently at, and you will see threads waiting for HTTP or for a lock inside `@Transactional`.

With 100, the 10 copies would need 1,000 connections, and MySQL accepts 151 by default.

In the first 15 minutes, use the thread dump to find what is waiting, then switch that feature off or lower the timeout of the HTTP call. After that, move the call out of the transaction, give every HTTP client a timeout, and alert when `pending` stays above 0 for more than a minute.
::::

## Useful phrases for interviews

- "JPA is just the specification; Hibernate is the implementation we actually run."
- "With IDENTITY generation Hibernate can't batch inserts, which is why we moved to sequences on PostgreSQL."
- "Schema changes go through Flyway migrations that we review like any other code; Hibernate only validates."
- "A bigger connection pool doesn't make the database faster; past a certain point it just adds contention."
- "We keep remote calls outside the transaction so we don't hold a connection while waiting on the network."
- "I use getReferenceById when I only need the foreign key, so we skip a pointless SELECT."
- "Once a derived query name needs more than a couple of conditions, I switch to an explicit @Query."
- "Entity equality is based on the id, with a constant hashCode so it survives the move from transient to managed."
