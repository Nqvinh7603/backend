---
title: "ORM and JPA: JPQL, native queries, @Transactional and locking"
description: "A 100-seat course ends up with 103 students, even though enroll has @Transactional. Fixing it with one UPDATE in the repository, then on to the places where JPA surprises newcomers: calls through this, @Modifying, JPQL and native queries, open-session-in-view."
date: 2026-11-17
area: database
level: senior
access: pro
kind: concept
series: backend-fundamentals
tags: [jpa, jpql, native-query, transactional, optimistic-locking, open-session-in-view]
---

> **ORM and JPA** series: [1. Entities and repositories](/en/posts/orm-va-jpa) · [2. Entity relationships](/en/posts/jpa-quan-he-va-persistence-context) · [3. The E-Learning schema, DTOs, JSON](/en/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) · **5. JPQL, @Transactional, locking**

:::summary
`@Transactional` ties steps together, but it doesn't stop two people from reading the same number and overwriting each other. For seats or stock, write one conditional `UPDATE` with `@Query` and `@Modifying`. That statement goes straight to the database, so an entity already in memory becomes out of date. For an API, turn off `open-in-view` so a connection isn't held for the whole request.
:::

::::sheet
### Derived query, JPQL, native query or Specification
A derived query is built from the method name. It can't do group by or dynamic filters, so use one of the other three for those.

| Style | Use when |
| --- | --- |
| Derived query | One or two simple conditions |
| JPQL `@Query` | Joins, group by, fixed queries |
| Native | Database-specific syntax: upsert, `jsonb` |
| Specification | Dynamic filters, empty ones are skipped |

### Bulk updates with @Modifying
A **bulk update** changes many rows with one SQL statement and loads no entities. It requires a transaction and doesn't refresh entities already in the persistence context.

```java
@Modifying(clearAutomatically = true,
           flushAutomatically = true)
@Transactional
@Query("update User u set u.status = :s"
     + " where u.id = :id")
int updateStatus(@Param("id") Long id,
                 @Param("s") UserStatus s);
```

### @Transactional works via a proxy
Spring wraps the bean in an **AOP proxy**, and that proxy opens the transaction. A `this.method()` call doesn't pass through it, so it gets no transaction.

```mermaid
sequenceDiagram
  participant C as Controller
  participant P as Proxy
  participant S as Real service
  C->>P: enroll()
  P->>P: begin, autocommit=false
  P->>S: enroll()
  S-->>P: done or exception
  P->>P: commit or rollback
```

### Three ways to stop lost updates
A **lost update** happens when two users both read `seats_left = 1` and both write 0, so the course is overbooked. Pick the fix by how often writers collide.

- `@Version` suits rare conflicts; a conflict throws and you retry.
- `FOR UPDATE` suits reading several things before deciding.
- An `UPDATE` with `where seatsLeft > 0` suits a simple subtraction.
- All of them need a unique constraint against duplicate enrollment.

### Turn off open-session-in-view
**Open-session-in-view** keeps the JPA session open for the whole request, which holds a connection longer and hides N+1 queries.

- Turn it off with `spring.jpa.open-in-view=false`.
- Each `LazyInitializationException` points to a missing fetch join.
- The service loads everything it needs and returns DTOs.

### Remember
- A `@Modifying` query skips `@Version`, cascades and `@PreUpdate`.
- By default Spring rolls back only on `RuntimeException` and `Error`.
- Put `@Transactional` on the service layer, not controllers.
- Pass values through parameters like `:id`, never concatenate SQL.
### Interview points
- Why does self-invocation lose the transaction? → `this.method()` calls the object directly, bypassing the proxy.
- Where does `UnexpectedRollbackException` come from? → An inner `REQUIRED` method threw, so the shared transaction was marked rollback-only.
- What is the risk of `REQUIRES_NEW`? → One request holds two connections, which can exhaust the pool under load.
### Common mistakes
- Throwing a checked exception and assuming a rollback, when Spring still commits.
- Calling HTTP or sending email inside `@Transactional`, which holds the connection while waiting.
- Writing the table name `users` in JPQL, which expects the entity name `User`.
::::

::::lab
**Task:** Build three `@Transactional` traps into the MiniWallet transfer flow (Phase 1, `wallet-service`), look at the real balances in the DB after each.

**Write yourself:** `TransferService`, `AuditLog`, the test that prints DB state · **Agent may help with:** the `audit_log` migration, `AuditLogRepository`, the SQL that prints balances.

1. Write `move`: load the sender, debit, `save`; load the receiver (`AccountNotFoundException` if missing), credit, save the transfer and two ledger rows.
2. At the end of `move`, throw a checked `DailyLimitExceededException` when today's sent total exceeds 500; An and Binh hold 1000 each.
3. Trap 1: an unannotated public method calls `this.inTransaction(...)`, which has `@Transactional`; transfer 100 to account 99.
4. Trap 2: plain `@Transactional`, transfer 600; fix it with `rollbackFor` on a method called from another bean.
5. Trap 3: write `audit_log` through a separate `AuditLog` bean with `REQUIRES_NEW`, compare with `REQUIRED`; print balances, transfers, audit rows.

### What you should see
```text
self-invocation  to=99  -> AccountNotFoundException | An=900.00 Binh=1000.00 transfer=0 audit=0
fixed            to=99  -> AccountNotFoundException | An=1000.00 Binh=1000.00 transfer=0 audit=1
checked, no rollbackFor -> DailyLimitExceededException | An=400.00 Binh=1600.00 transfer=1 audit=0
rollbackFor + REQUIRES_NEW -> DailyLimitExceededException | An=1000.00 Binh=1000.00 transfer=0 audit=1
audit REQUIRED    -> DailyLimitExceededException | An=1000.00 Binh=1000.00 transfer=0 audit=0
```

### Break it
Move the `REQUIRES_NEW` method into the transferring class itself and call `this.recordHere(...)`: I got `audit=0`, it is self-invocation again and the propagation is ignored. In trap 1, An loses 100 because each `save` commits in the repository's own transaction.

### Questions the agent asks you
- Why does Spring not roll back on checked exceptions by default?
- How many connections does `REQUIRES_NEW` hold, and what breaks under load?
- Without splitting the bean, how else can self-invocation get a transaction?
::::

A course has 100 seats and opens for enrollment at 9:00. By 9:01 the `enrollments` table has 103 rows. The `enroll` method has `@Transactional`; it reads `seatsLeft`, sees there is room, subtracts 1 and calls `save`. The test is still green, because only one person enrolls in the test.

```mermaid
flowchart LR
  A["Tx A reads seats_left = 1"] --> W["Both write 0"]
  B["Tx B reads seats_left = 1"] --> W
  W --> X["101 students / 100 seats"]
```

With one seat left, two transactions both read 1, both write 0, and both add an enrollment row. Both commit successfully. A transaction makes sure its own steps all finish or are all undone, but it doesn't stop two transactions from reading the same value and overwriting each other.

## Prevent overbooking with a conditional UPDATE

```java
public interface CourseRepository extends JpaRepository<Course, Long> {
    @Modifying                                     // one statement, the DB locks the row briefly
    @Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
    int takeSeat(@Param("id") Long id);            // 0 = full

    @Lock(LockModeType.PESSIMISTIC_WRITE)          // SELECT ... FOR UPDATE
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findForUpdate(@Param("id") Long id);
}

@Service
class EnrollmentService {                          // called from a controller, through the proxy
    @Transactional                                 // business exceptions are unchecked
    public void enroll(long courseId, long studentId) {
        if (courseRepository.takeSeat(courseId) == 0) throw new CourseFullException(courseId);
        enrollmentRepository.saveAndFlush(new Enrollment(studentId, courseId)); // unique (student, course)
    }
}
```

`takeSeat` checks and subtracts in one statement. The later person waits for that row, and by the time it's their turn `seatsLeft` is 0, the statement changes 0 rows and `enroll` throws. Someone who clicks twice runs into the unique constraint on (student, course), the whole transaction is undone, and the seat it took is given back.

To verify it, write a test that sends 20 requests in parallel at a course with 5 seats left and expects exactly 5 rows. Keep `findForUpdate` for when you have to read several things before deciding, and `@Version` for places where two people rarely edit at once. Each approach is measured in [the 100-seat booking post](https://steelreed.com/en/posts/optimistic-va-pessimistic-locking/).

## Calling through this skips @Transactional (self-invocation)

Suppose someone later splits the method: the controller calls `register`, and `register` calls `enroll` in the same class. A call through `this` doesn't pass Spring's proxy, so `enroll` no longer has a transaction. With `takeSeat` you find out at once, because `@Modifying` demands a transaction, and without one Spring throws an `InvalidDataAccessApiUsageException` caused by a `TransactionRequiredException`. Methods that only call `save` are harder to notice: each `save` commits on its own, and if it breaks halfway, the part already saved stays in the table.

Moving `enroll` to another bean fixes it. There are a few more cases where `@Transactional` doesn't do what you expect, such as a `private` method, or a checked exception that still commits. They are in [the post on @Transactional](https://steelreed.com/en/posts/phong-van-bi-hoi-transactional-khong-chay/).

## @Modifying leaves stale entities in the persistence context

Say you read the `Course` earlier in the same transaction and then call `takeSeat`. The database has subtracted, but the object you are holding still shows the old number of seats. Reading again with `findById` gives you that same old object, because JPA takes it from the persistence context, the memory that holds this transaction's entities. Declare `@Modifying(clearAutomatically = true, flushAutomatically = true)` and pending changes are sent down first, then the persistence context is cleared, so the next read gets fresh data from the database.

An `UPDATE` like this also skips `@Version`, `@PreUpdate` and cascades. On the other hand, changing the status of 10,000 rows takes one statement, where going through entities means loading 10,000 objects. I use entities when I'm changing a few rows and need the things just listed.

## Choosing a derived query, JPQL, native query or Specification

For one or two conditions, let Spring Data build the query from the method name (a derived query); `findByStatus` explains itself. Once you reach something like `findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc`, switch to `@Query`.

By default that takes JPQL, which uses entity and field names, so you write `from User u`; put the table name `users` there and the app won't start. JPQL handles fixed joins and GROUP BY. If you need syntax that belongs to one database, such as PostgreSQL's `jsonb` operators, add `nativeQuery = true` and be sure to test on that same database. For a search screen with five filters, any of which can be empty, combine them with a [Specification](https://steelreed.com/en/posts/phan-trang-va-loc-dong-jpa-specification/). Whichever you choose, values from the user go through parameters like `:id`, never through string concatenation.

## Turn off open-session-in-view

By default Spring Boot keeps the JPA session open until the response is written, so a controller can call `course.getTeacher()` and still get data. That is handy at first, but every such call is a query that runs outside the service and is easy to miss, and the connection is held for the whole request.

Set `spring.jpa.open-in-view=false`. A few places will then throw `LazyInitializationException`, and those are exactly the places where the service didn't load enough. Add a fetch join there and return a DTO.

## Exercises

### Exercise 1: Import with one REQUIRES_NEW transaction per row

An AI describes its code: "each row gets its own transaction via `REQUIRES_NEW`, a bad row rolls back without affecting others". You import 1,000 rows, row 500 is invalid, and the database still holds half of row 500. Find the bugs, think of a test that catches them, and fix the code.

```java
@Service
public class ImportService {
    public void importAll(List<Row> rows) {
        for (Row r : rows) {
            try { importOne(r); } catch (InvalidRowException e) { log.warn("skip {}", r, e); }
        }
    }
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void importOne(Row r) throws InvalidRowException { ... }  // saves, then validates
}
```

::::deep[Solution to Exercise 1]
`importAll` calls `importOne` through `this`, so there is no transaction at all. Each `save` commits on its own, and whatever was saved before the validation stays.

Fix that and one more bug remains: `InvalidRowException` is a checked exception, and by default Spring still commits when it sees one.

Test: import 3 rows with row 2 invalid. The database must have exactly 2 rows and nothing from row 2.

Fix: move `importOne` to a `RowImporter` bean with `@Transactional(propagation = REQUIRES_NEW, rollbackFor = InvalidRowException.class)`, and validate before `save`. If you don't want another class, use a `TransactionTemplate` inside the loop.
::::

### Exercise 2: Find the cause of an `UnexpectedRollbackException`

Since loyalty points were added, orders failing with a 500 have gone from 0.1% to 4%, exactly the rate at which awarding points fails. The log shows `UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only` in `OrderService.placeOrder`, right after `WARN loyalty failed`. Why, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
`loyaltyService.addPoints` has `@Transactional` too, `REQUIRED` by default, so it runs in the same transaction as `placeOrder`. When it throws a `RuntimeException`, the whole transaction is marked rollback-only. `placeOrder` catches the error, logs it and carries on, and at commit Spring rolls back and throws the exception you see. The order is lost along with the points.

In the first 15 minutes, switch off loyalty points with a feature flag, then search the log for orders that were rolled back so you can contact the customers.

The real fix is to keep points from ever breaking an order. Publish an event once the order is placed and award points in a `@TransactionalEventListener(phase = AFTER_COMMIT)`, or go through an outbox if they must not be lost. Add a test: when `addPoints` throws, the order must still be saved.
::::

## Useful phrases for interviews

- "Derived queries are fine for simple lookups, but for dynamic filters I compose Specifications."
- "A bulk update bypasses the persistence context, so I clear it afterwards to avoid reading stale entities."
- "The annotation was ignored because of self-invocation; the call never went through the proxy."
- "I keep transactions short and push slow side effects to an after-commit listener."
- "For low contention I'd go with optimistic locking and a bounded retry; for a hot row, a pessimistic lock with a timeout."
- "The simplest correct solution here is a conditional UPDATE and checking the affected row count."
- "We turned off open-in-view because it was holding connections for the entire request."
- "The inner call marked the transaction as rollback-only, so the outer commit failed."
