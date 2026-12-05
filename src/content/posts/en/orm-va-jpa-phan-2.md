---
title: "ORM and JPA: JPQL, native queries, @Transactional and locking"
description: "Where derived queries fall short, JPQL and native queries with @Query and @Modifying, dynamic queries, @Transactional pitfalls, optimistic vs pessimistic locking and open-session-in-view."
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
```mermaid
flowchart LR
  A["Tx A reads seats_left = 1"] --> W["Both write 0"]
  B["Tx B reads seats_left = 1"] --> W
  W --> X["101 students / 100 seats"]
```

- A transaction isn't a lock: two transactions that read and then write still lose updates.
- `@Transactional` works through a proxy: `this.method()`, `private`/`final` methods get no transaction; checked exceptions commit by default.
- Against lost updates: a conditional UPDATE for single-row operations, `@Version` when conflicts are rare, `FOR UPDATE` for "hot" rows.
- Derived queries for 1–2 conditions, JPQL for fixed joins, native for DB-specific features, Specifications for dynamic filters.
- Bulk `@Modifying` bypasses the persistence context and `@Version`; turn off open-session-in-view.

**Read on if:** your service decrements stock, reserves seats or moves money through JPA.
:::

::::sheet
### Choosing a query style
A derived query builds SQL from the **method name** and runs out of road for group by or dynamic filters. Then move to **JPQL**, **native** SQL or a **Specification**.

| Style | Use when |
| --- | --- |
| Derived query | One or two simple conditions |
| JPQL `@Query` | Joins, group by, fixed queries |
| Native | Vendor features: window, upsert |
| Specification | Dynamic filters, `null` when unused |

### Bulk updates with @Modifying
One SQL statement changes many rows without loading entities. It **requires a transaction**, and it goes straight to the database, bypassing the persistence context.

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
Spring wraps the bean in an **AOP proxy**: only calls from outside pass through it and get a transaction. A `this.method()` call never reaches the proxy.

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
Two users both read `seats_left = 1` and both write 0: the course is overbooked. Pick the fix by **contention level**.

- `@Version`: rare conflicts; a conflict throws, then retry.
- `FOR UPDATE`: frequent conflicts; set a lock timeout.
- Conditional UPDATE `where seatsLeft > 0`: simple operations.
- Always add a unique constraint against duplicate enrolment.

### Turn off open-session-in-view
OSIV keeps the `EntityManager` open for the whole request so lazy loading works in controllers. The cost: it **holds a connection longer** and **hides N+1**.

- Turn it off: `spring.jpa.open-in-view=false`.
- Each `LazyInitializationException` points to a missing fetch join.
- Fetch everything in the service, return DTOs.

### Remember
- Bulk `@Modifying` skips `@Version`, cascades, callbacks, cache.
- By default only `RuntimeException` and `Error` roll back.
- Put `@Transactional` on the service layer, not controllers.
- Always use bind parameters, never concatenate SQL.
### Interview points
- Why does self-invocation lose the transaction? → `this.method()` calls the object directly, bypassing the proxy.
- Where does `UnexpectedRollbackException` come from? → A `REQUIRED` inner method threw, marking rollback-only.
- What is the risk of `REQUIRES_NEW`? → Two connections per thread, pool exhaustion under load.
### Common mistakes
- Throwing a checked exception and assuming a rollback; it actually commits.
- Calling HTTP or sending email inside `@Transactional`, holding the connection throughout.
- Writing `from user` in JPQL: after `FROM` comes the entity name `User`.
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

## 1. The problem

A 100-seat course opens at 9:00; at 9:01 the `enrollments` table has 103 rows. `enroll` is `@Transactional`, reads `seatsLeft`, subtracts 1, saves; the single-threaded test is green. The next day's fix calls the method through `this`, and from then on there's no transaction at all.

## 2. Key idea

A transaction gives **"all or nothing"**, not **"one at a time"**. Two transactions both reading `seats_left = 1` and both writing 0 is a **lost update**, in every ORM and every DB at the default isolation.

| Failure | Symptom | Root cause |
| --- | --- | --- |
| Lost update | overselling, wrong balances | read in the app, then write a precomputed value |
| Self-invocation | `@Transactional` seems absent | called through `this`, not the proxy |
| Checked exception | a business error, yet data is written | by default only `RuntimeException`/`Error` roll back |
| `UnexpectedRollbackException` | the outer method "caught it" and still fails | an inner `REQUIRED` method marked it rollback-only |

### 2.1 What guards the invariant, what runs the query?

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Conditional UPDATE (`where seatsLeft > 0`) | a simple single-row operation | you need entity logic, callbacks, `@Version` |
| `@Version` (optimistic) | rare conflicts, forms edited across requests | hot rows: thousands reserving at once |
| `FOR UPDATE` (pessimistic) | frequent conflicts, multi-step logic | locking many rows in no fixed order |
| JPQL `@Query` | fixed joins and group-bys (written against entity names) | window functions, upserts |
| Native `@Query` | DB-specific features | no integration test on the real DB |
| Specification | dynamic filters | fixed queries |

Three rules for `@Transactional`: put it on `public` methods of a service bean, called from another bean; make business errors unchecked or declare `rollbackFor`; keep only SQL inside.

## 3. In Java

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

Other languages: Django has `select_for_update()` and `F('seats') - 1`; EF Core has `RowVersion` and `ExecuteUpdate`.

::::deep[Bulk updates, JPQL and open-session-in-view]
- **Load-then-modify** keeps validation, `@Version`, `@PreUpdate`, cascades and auditing, but 10,000 rows means 10,000 entities. **Bulk `@Modifying`** is one SQL statement but skips all of that, and entities already in the persistence context go stale: use `@Modifying(clearAutomatically = true, flushAutomatically = true)`.
- **JPQL** queries entity names and fields (`select u from User u`), not tables; interface projections (`getTeacherName()`) keep results lean. Bind every parameter; map dynamic sorting from a whitelist.
- **Derived queries** with names like `findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc` should become `@Query`.
- **Open-session-in-view** (on by default in Boot) keeps the session open through rendering: lazy queries fire from controllers and the connection is held for the whole request. Set `spring.jpa.open-in-view=false`.
- **Retries for `@Version`** wrap outside the transaction; the error is `ObjectOptimisticLockingFailureException`.
::::

## 4. Working with AI

**Delegate to AI:** JPQL/native queries, Specifications for filters, concurrent Testcontainers tests.

**Check yourself:**

- [ ] `@Transactional` methods are `public`, not `final`, called from another bean.
- [ ] Business exceptions are unchecked, or have `rollbackFor`.
- [ ] "Check then decrement" uses a conditional UPDATE, `@Version` or `@Lock`, not read-then-`save`.
- [ ] A test fires 20 concurrent requests at a course with 5 seats left: exactly 5 enrollments.

## 5. Exercises

### Exercise 1: Review an import with "one transaction per row"

AI's description: "each row gets its own transaction via `REQUIRES_NEW`, a bad row rolls back without affecting others". Importing 1,000 rows with row 500 invalid leaves a partial record of row 500 in the DB. Find the bugs, name a test, fix it.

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
- `importOne` is called through `this`, so there's no transaction: each `save` commits on its own, and what was saved before validation stays.
- Even through the proxy, `InvalidRowException` is checked, so it commits by default.
- Test: import 3 rows with row 2 invalid; the DB has exactly 2 rows and nothing from row 2.
- Fix: move `importOne` into a `RowImporter` bean with `@Transactional(propagation = REQUIRES_NEW, rollbackFor = InvalidRowException.class)`, validate before `save`. Or use a `TransactionTemplate` inside the loop.
::::

### Exercise 2: Read an `UnexpectedRollbackException` incident

After adding loyalty points, order failures (500s) rise from 0.1% to 4%, matching the rate of failed point awards. Log: `UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only` from `OrderService.placeOrder`, right after `WARN loyalty failed`. Diagnose, act within 15 minutes, fix the root cause.

::::deep[Solution to Exercise 2]
- `loyaltyService.addPoints` is also `@Transactional` (`REQUIRED`) and joins `placeOrder`'s transaction. It throws a `RuntimeException` through the proxy, marking the whole transaction rollback-only; `placeOrder` catches and logs, but at commit Spring rolls back and throws `UnexpectedRollbackException`.
- **15 minutes:** switch off loyalty points with a feature flag; search logs for rolled-back orders to contact customers.
- **Root fix:** points must never break an order: publish an event handled by `@TransactionalEventListener(AFTER_COMMIT)` or an outbox. Test: when `addPoints` throws, the order is still saved.
::::

## Summary

- Transactions group steps, they don't queue people; lost updates still happen.
- `@Transactional` only works through the proxy; checked exceptions commit by default.
- One row: a conditional UPDATE; rare conflicts: `@Version`; hot multi-step rows: `FOR UPDATE`.
- JPQL for fixed joins, Specifications for dynamic filters.
- Bulk `@Modifying` bypasses the persistence context; turn off open-in-view.

Further reading: [Optimistic and pessimistic locking](/en/posts/optimistic-va-pessimistic-locking).

## Useful phrases for interviews

- "Derived queries are fine for simple lookups, but for dynamic filters I compose Specifications."
- "A bulk update bypasses the persistence context, so I clear it afterwards to avoid reading stale entities."
- "The annotation was ignored because of self-invocation; the call never went through the proxy."
- "I keep transactions short and push slow side effects to an after-commit listener."
- "For low contention I'd go with optimistic locking and a bounded retry; for a hot row, a pessimistic lock with a timeout."
- "The simplest correct solution here is a conditional UPDATE and checking the affected row count."
- "We turned off open-in-view because it was holding connections for the entire request."
- "The inner call marked the transaction as rollback-only, so the outer commit failed."
