---
title: "ORM and JPA: JPQL, native queries, @Transactional and locking"
description: "Where derived queries fall short, JPQL and native queries with @Query and @Modifying, dynamic queries, @Transactional pitfalls, optimistic vs pessimistic locking and open-session-in-view."
date: 2026-11-17
area: database
level: senior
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

- A transaction is not a lock: two transactions that both read and then both write still lose an update.
- `@Transactional` works through a proxy: `this.method()` and `private`/`final` methods get no transaction; checked exceptions still commit by default.
- Against lost updates: a conditional UPDATE for single-row operations, `@Version` when conflicts are rare, `FOR UPDATE` for a hot row.
- Derived queries for 1–2 conditions, JPQL for fixed joins, native for database-specific features, Specifications for dynamic filters.
- Bulk `@Modifying` bypasses the persistence context and `@Version`; turn off open-session-in-view.

**Read on if:** your service decrements stock, reserves seats or moves money through JPA, or you're about to review AI-written code with `@Transactional`, `@Query` or `@Lock`.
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

## 1. The real problem

A course is capped at 100 seats and enrolment opens at 9:00; by 9:01 the `enrollments` table has 103 rows. `enroll` is `@Transactional`: it reads `seatsLeft`, subtracts 1, saves; the single-threaded test is green. The next day's fix calls a `@Transactional` method through `this`: still 103.

## 2. Why it happens

**Key idea:** a transaction gives you "all or nothing", not "one at a time". The annotation only works when the call goes through a proxy, so many bugs come from believing there's a transaction when there isn't.

Picture the `@Transactional` proxy as a receptionist: guests through the front door get logged (a transaction); people inside calling each other via `this` never pass the desk.

```mermaid
sequenceDiagram
  participant A as Transaction A
  participant DB as courses (id 42)
  participant B as Transaction B
  A->>DB: SELECT seats_left → 1
  B->>DB: SELECT seats_left → 1
  A->>DB: UPDATE seats_left = 0, COMMIT
  B->>DB: UPDATE seats_left = 0, COMMIT
  Note over DB: two people get the last seat
```

This happens with every ORM and every database at its default isolation level (InnoDB `REPEATABLE READ`, PostgreSQL `READ COMMITTED`), Django, EF Core and Prisma included. The common shapes:

| Failure | Symptom | Root cause |
| --- | --- | --- |
| Lost update | overbooked seats, wrong balances | reading in the app, then writing a precomputed value |
| Self-invocation | `@Transactional` seems absent, every `save` commits on its own | calling through `this`, not the proxy |
| Checked exception | a business error, yet the data is written | by default only `RuntimeException`/`Error` roll back |
| `UnexpectedRollbackException` | the outer method "handled the error" and still fails | a `REQUIRED` inner method marked it rollback-only |
| Stale data after a bulk update | in-memory entities differ from the database | `@Modifying` goes straight to the database |

## 3. Mental model

**Key idea:** for every write, ask which invariant must hold ("no more than 100 seats") and who guarantees it. There are three options: one atomic SQL statement, a version, or a row lock; the transaction only groups the steps.

Three rules for `@Transactional`:

- Put it on a `public` method of a service-layer bean, called from another bean.
- Business errors are unchecked, or declared with `rollbackFor`.
- Only SQL inside; HTTP, email and files come after commit.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Conditional UPDATE (`where seatsLeft > 0`) | a simple single-row operation | you need entity logic, callbacks, `@Version` |
| `@Version` (optimistic) | conflicts are rare, form edits span several requests | a hot row: thousands of people grabbing seats at once |
| `FOR UPDATE` (pessimistic) | frequent conflicts, multi-step logic | locking many rows without a fixed order |
| Derived query | 1–2 conditions | the method name turns into a sentence |
| JPQL `@Query` | fixed joins, group by | window functions, upserts |
| Native `@Query` | database-specific features | no integration tests on the real database |
| Specification | dynamic filters | fixed queries |
| Bulk `@Modifying` | changing thousands of rows in one statement | you need cascades, auditing, `@Version` |

## 4. In Java

**Key idea:** push the invariant into one atomic SQL statement; when you need entity logic, use `@Version` or `@Lock`; the transaction wraps it all.

```java
public interface CourseRepository extends JpaRepository<Course, Long> {
    @Modifying                                     // one statement, the DB locks the row briefly
    @Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
    int takeSeat(@Param("id") Long id);            // 0 = sold out

    @Lock(LockModeType.PESSIMISTIC_WRITE)          // SELECT ... FOR UPDATE
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findForUpdate(@Param("id") Long id);
}

@Service
class EnrollmentService {                          // called from the controller, through the proxy
    @Transactional                                 // AlreadyEnrolledException is unchecked
    public void enroll(long courseId, long studentId) {
        if (courseRepository.takeSeat(courseId) == 0) throw new CourseFullException(courseId);
        enrollmentRepository.saveAndFlush(new Enrollment(studentId, courseId)); // unique (student, course)
    }
}
// Third option: a @Version long version field; a conflict → ObjectOptimisticLockingFailureException
```

Other languages: Django has `select_for_update()` and `F('seats') - 1`; EF Core has `[ConcurrencyCheck]`/`RowVersion` and `ExecuteUpdate`; in Go you write `UPDATE ... WHERE seats_left > 0` and read `RowsAffected()`. The code below targets Spring Boot 4 (Spring Framework 7, Spring Data JPA 4, Hibernate 7).

::::deep[When derived queries run out, and why "load then modify" costs a SELECT]
Derived queries run out of steam for complex or dynamic queries; "load then modify" costs a SELECT per update.

Derived queries build the query from the method name; once things get complex you get this:

```java
List<Course> findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc(
        CourseStatus status, BigDecimal min, BigDecimal max, String teacherName);
```

Long names are hard to review, there's no GROUP BY/HAVING/subquery, and no dynamic conditions. The fix: `@Query` with **JPQL** or **native SQL**; for dynamic conditions, **Specifications/Criteria** (see the Specification fold below).

Load-and-modify keeps validation, `@Version` and callbacks; a bulk update is one SQL statement that skips them all.

:::tradeoff[Load-and-modify vs bulk `@Modifying` update]{level=mid}
Load-and-modify: updating 10,000 rows means loading 10,000 entities, but you keep validation, `@Version`, `@PreUpdate` callbacks, cascades and auditing. **Bulk update/delete** (`@Modifying` + `@Query`): one SQL statement that skips all of that.
:::

- The "standard" JPA way: load the entity, modify a field, and let dirty checking (Hibernate comparing the entity with its snapshot from load time) issue the UPDATE; every update costs a SELECT.
- A bulk update uses JPQL or native SQL and touches many rows directly.
- "Select first" isn't always bad: it gives you business validation. If you only need to set a foreign key, `getReferenceById(id)` hands you a proxy without any SELECT.
- Limits of derived queries: method names get long and unreadable; no non-trivial aggregates, though simple joins through a property path do work, like `TeacherName` above; every combination of filters needs its own method.
::::

::::deep[JPQL: queries over entities, the entity name after `FROM`, the `-parameters` flag]
JPQL is written against entities and Java fields, and Hibernate translates it to SQL; UPDATE/DELETE need `@Modifying` and a transaction.

**JPQL** (Jakarta Persistence Query Language) queries **entity and field names**, not tables and columns; the same query runs on MySQL, PostgreSQL... thanks to the dialect.

```java
public interface UserRepository extends JpaRepository<User, Long> {

    @Query("select u from User u where u.username = :username and u.status = :status")
    Optional<User> findActive(@Param("username") String username,
                              @Param("status") UserStatus status);

    @Query("""
           select c.teacher.name as teacherName, count(c) as total
           from Course c
           where c.status = :status
           group by c.teacher.name
           having count(c) >= :min
           """)
    List<TeacherCourseCount> countByTeacher(@Param("status") CourseStatus status,
                                            @Param("min") long min);
}

public interface TeacherCourseCount {   // interface-based projection
    String getTeacherName();
    long getTotal();
}
```

After `FROM` comes the entity name (`User`), not the table name.

:::pitfall[JPQL `FROM` takes the entity name, not the table name]{level=mid}
`SELECT u FROM user u` is wrong: what follows `FROM` is the **entity name** (the class name `User` by default, case-sensitive), unless you declared `@Entity(name = "user")`. `user` is also a reserved word in PostgreSQL: name the table `users`.
:::

:::til[Since Spring 6.1, omitting `@Param` needs the `-parameters` flag]{level=mid}
You often see examples that omit `@Param` on an update method. That only works if the code is compiled with the `-parameters` flag (the Spring Boot parent POM turns it on). Since Spring 6.1, Spring no longer reads parameter names from debug info, so without the flag the app fails at runtime. Explicit `@Param` is the safe choice.
:::
::::

::::deep[Bulk updates and deletes with `@Modifying`]
```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Transactional
@Query("update User u set u.status = :status where u.id = :id")
int updateStatus(@Param("id") Long id, @Param("status") UserStatus status);

@Modifying
@Transactional
@Query("delete from User u where u.status = :status and u.lastLoginAt < :before")
int deleteInactive(@Param("status") UserStatus status, @Param("before") Instant before);
```

`@Modifying` calls `executeUpdate()` and returns the affected-row count as `int`. **It needs a transaction** (otherwise `TransactionRequiredException`), because repository methods default to read-only.

:::pitfall[Bulk `@Modifying` queries bypass the persistence context, `@Version` and callbacks]{level=senior}
| Bypassed | Consequence |
| --- | --- |
| Persistence context | Loaded entities keep stale values; `clearAutomatically = true` clears the context, `flushAutomatically = true` flushes first |
| `@Version` | The version isn't bumped |
| Cascades, callbacks | Bulk-deleting a parent doesn't delete its children; the FK complains |
| Second-level cache | The entity's whole cache region is invalidated |

`clearAutomatically` detaches every loaded entity: changes made after the bulk statement are silently lost.
:::

- `@Modifying` tells Spring Data this isn't a SELECT. Put `@Transactional` on the method or call it from a transactional service.
- To bump the version, write `set u.version = u.version + 1` yourself. Skipped callbacks include `@PreUpdate`, `@PreRemove`, Envers auditing. The second-level cache is bypassed per entity, so Hibernate invalidates the whole region.
- `clearAutomatically = true` clears the context afterwards; `flushAutomatically = true` flushes pending changes before running.
- The persistence context is the EntityManager's in-memory cache of entities; bulk statements go straight to the database. `flushAutomatically` keeps pending changes from being lost.
- No version bump means optimistic locking can't protect you.
- [The cart and checkout post](/en/posts/gio-hang-va-dat-hang-spring) hits exactly the `clearAutomatically` problem with the cart: keep only `flushAutomatically`, then `refresh` any entity that needs the new values.
::::

::::deep[JPQL's limits and Hibernate's HQL]
No window functions, recursive CTEs, `ON CONFLICT`/`ON DUPLICATE KEY`, vendor hints, JSON types or full-text search; and no direct control over the generated SQL.

JPQL isn't slow because of translation (plans are cached) but because of the generated SQL and managed entities.

:::til[JPQL isn't slow because of translation: query plans are cached]{level=mid}
Translation happens once and is kept in the *query plan cache*. Real slowness comes from **the generated SQL** (extra joins, extra columns) and **managed entities** (snapshots, dirty checking).
:::

- It depends on the entity mapping: unmapped associations need explicit joins on a condition. To see the generated SQL you log it first.
- Slowness also comes from not using vendor features.

Since Hibernate 6 (and in today's Hibernate 7), Hibernate has added a lot through HQL: CTEs, window functions, set operations. But that's HQL, not standard JPQL, so it ties your code to Hibernate.

The common claim that JPQL is "slower than native queries because it has to be translated to SQL" is not really accurate, since plans are cached. JPQL queries follow mapped associations.
::::

::::deep[Native queries: upserts, window functions, never concatenating SQL]
SQL run as written: every database feature is available, but you're tied to that database and nothing is checked at build time. Always use bind parameters.

**Plain SQL** for your specific database: SELECT, INSERT, UPDATE, DELETE, upserts, CTEs, window functions, hints.

```java
@Query(value = """
        select * from users
        where username = :username and status = :status
        """, nativeQuery = true)
Optional<User> findActiveNative(@Param("username") String username,
                                @Param("status") String status);

@Modifying
@Transactional
@Query(value = """
        insert into course_views (course_id, view_date, views)
        values (:courseId, current_date, 1)
        on duplicate key update views = views + 1
        """, nativeQuery = true)
void incrementViews(@Param("courseId") Long courseId); // MySQL-specific upsert
```

```java
@Modifying
@Transactional
@Query(value = "update users set status = :status where username = :username", nativeQuery = true)
int updateStatusNative(@Param("username") String username, @Param("status") String status);

@Modifying
@Transactional
@Query(value = "delete from users where status = :status and updated_date < :before", nativeQuery = true)
int deleteInactiveBefore(@Param("status") String status, @Param("before") LocalDateTime before);
```

`deleteInactiveBefore` is a complete native delete: `@Modifying` + `@Transactional`, `@Param` on each parameter, returning the number of deleted rows, consistently using `users`.

A reporting query with a window function, which standard JPQL can't express:

```java
public interface TopCourseRow {
    Long getCourseId();
    String getTitle();
    Long getEnrollments();
    Integer getRankInCategory();
}

@Query(value = """
        select c.id as courseId, c.title as title, count(e.id) as enrollments,
               rank() over (partition by c.category_id order by count(e.id) desc) as rankInCategory
        from courses c
        left join enrollments e on e.course_id = c.id
        group by c.id, c.title, c.category_id
        """, nativeQuery = true)
List<TopCourseRow> topCoursesPerCategory();
```

Database lock-in (moving to PostgreSQL: `on duplicate key` becomes `on conflict`), renaming a field won't break the query at compile time, and mistakes only show up at runtime: you need integration tests with Testcontainers on your production database.

- You need table and column names: the abstraction is lost.
- Paging needs an explicit `countQuery`.
- Returning entities puts them in the persistence context; returning projections doesn't.

Always use **bind parameters** (`:name`, `?1`); concatenating input into a query is **SQL injection**:

```java
// WRONG: username = "x' or '1'='1" returns every user
em.createNativeQuery("select * from users where username = '" + username + "'");

// RIGHT
em.createNativeQuery("select * from users where username = :u", User.class)
  .setParameter("u", username);
```

Bind parameters can't stand in for column names or sort direction: map from a **whitelist**, or use Spring Data's `Sort` (it checks the property exists).
::::

::::deep[Choosing a query style: the full comparison]
:::tradeoff[Derived query vs JPQL vs native query vs Specification]{level=mid}
| Need | Use |
| --- | --- |
| One or two conditions | Derived query |
| Fixed joins, group by | JPQL `@Query` |
| Vendor features | Native `@Query` |
| Dynamic filters | Specification / Criteria |
:::

| | Derived query | JPQL `@Query` | Native `@Query` | Specification / Criteria |
| --- | --- | --- | --- | --- |
| Simple lookups | Best | Fine | Overkill | Overkill |
| Joins, group by | Very limited | Good | Good | Possible but verbose |
| Dynamic conditions | No | Poor | Poor | Best |
| Vendor features | No | Limited | Full | No |
| Checked at startup | Yes | Yes (parsed on boot) | No | Yes (type-safe with the metamodel) |
| Database lock-in | No | No | Yes | No |

For truly complex reporting, consider jOOQ or `JdbcClient` (Spring 6.1+).
::::

::::deep[Dynamic queries with Specifications]
Each filter is a small `Specification` that returns `null` when it has no value; combine them and only filters with values reach the WHERE clause.

The repository also extends `JpaSpecificationExecutor`:

```java
public interface CourseRepository extends JpaRepository<Course, Long>,
                                          JpaSpecificationExecutor<Course> {}

public final class CourseSpecs {
    private CourseSpecs() {}

    public static Specification<Course> hasStatus(CourseStatus status) {
        return (root, q, cb) -> status == null ? null : cb.equal(root.get("status"), status);
    }

    public static Specification<Course> titleContains(String keyword) {
        return (root, q, cb) -> keyword == null || keyword.isBlank() ? null
                : cb.like(cb.lower(root.get("title")), "%" + keyword.toLowerCase() + "%");
    }

    public static Specification<Course> priceBetween(BigDecimal min, BigDecimal max) {
        return (root, q, cb) -> {
            if (min == null && max == null) return null;
            if (min == null) return cb.le(root.get("price"), max);
            if (max == null) return cb.ge(root.get("price"), min);
            return cb.between(root.get("price"), min, max);
        };
    }
}

// Service
Page<Course> page = courseRepository.findAll(
        Specification.allOf(
                CourseSpecs.hasStatus(filter.status()),
                CourseSpecs.titleContains(filter.keyword()),
                CourseSpecs.priceBetween(filter.minPrice(), filter.maxPrice())),
        PageRequest.of(filter.page(), Math.min(filter.size(), 100), Sort.by("createdAt").descending()));
```

`Specification.allOf` exists since Spring Data JPA 3.0 (older: `Specification.where(a).and(b)`). Since Spring Data JPA 4.0 (Spring Boot 4), `Specification.where(...)` no longer accepts `null`; start from `Specification.unrestricted()` instead. `toPredicate` may still return `null`, as the specs above do. Pagination with dynamic filters (`Pageable`, `Page` vs `Slice`, OR-ing price ranges, rejecting unknown sort columns): [the pagination and dynamic filters post](/en/posts/phan-trang-va-loc-dong-jpa-specification).

Avoid `(:p is null or col = :p)` and `like '%keyword%'`: the database struggles to use an index.

:::pitfall[`(:p is null or col = :p)` defeats index selection]{level=mid}
`where (:status is null or c.status = :status)` is quick to write, but the database struggles to pick a good index for every combination. `like '%keyword%'` can't use a B-tree index: use a full-text index or Elasticsearch.
:::
::::

::::deep[`@Transactional`: the proxy, self-invocation, checked exceptions, rollback-only]
`@Transactional` only works when the call goes through the proxy; bugs come from skipping the proxy, exceptions that don't roll back, or holding a connection too long.

An **AOP proxy** sits in front of the bean: it borrows a connection from the pool, calls `setAutoCommit(false)`, binds it to the thread via a `ThreadLocal`, calls the real method, then commits or rolls back.

```mermaid
sequenceDiagram
  participant C as Controller
  participant P as CourseService proxy
  participant S as Real CourseService
  participant DB as Database
  C->>P: enroll()
  P->>DB: begin (borrow connection, autocommit=false)
  P->>S: enroll()
  S->>DB: SELECT / INSERT ...
  S-->>P: return (or throw)
  P->>DB: commit (or rollback on RuntimeException)
  P-->>C: result
```

:::pitfall[`@Transactional` is ignored on self-invocation]{level=mid}
**Self-invocation:** `this.method()` skips the proxy, so `@Transactional` on the called method is **silently ignored**.

```java
@Service
public class ReportService {
    public void generateAll() {
        for (long id : ids) {
            generateOne(id);     // called via "this": NO new transaction
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void generateOne(long id) { ... }
}
```

Fix: move `generateOne` into another bean, or use `TransactionTemplate`.
:::

:::pitfall[Checked exceptions don't trigger rollback by default]{level=mid}
Only `RuntimeException` and `Error` roll back; an `IOException` or a custom checked exception **still commits**. Use `@Transactional(rollbackFor = Exception.class)` or unchecked exceptions.
:::

:::pitfall[Swallowing an inner transactional exception causes `UnexpectedRollbackException`]{level=senior}
```java
@Transactional
public void placeOrder(...) {
    orderRepository.save(order);
    try {
        loyaltyService.addPoints(customerId); // also @Transactional (REQUIRED), throws RuntimeException
    } catch (RuntimeException e) {
        log.warn("Could not add points", e);  // looks like "ignore the error"
    }
}   // commit → UnexpectedRollbackException: the transaction was marked rollback-only
```

An exception thrown through the proxy marks the whole transaction *rollback-only*; catching it outside doesn't clear the mark. To make it independent: `REQUIRES_NEW`, or better, an event or the outbox pattern.
:::

**Propagation** you'll use: `REQUIRED` (default), `REQUIRES_NEW` (always new), `NESTED` (savepoint).

`REQUIRES_NEW` and slow calls inside a transaction both hold connections long and can drain the pool.

:::pitfall[`REQUIRES_NEW` can deadlock the connection pool]{level=senior}
The outer transaction **keeps its connection** while the new one borrows a second; under heavy load every thread waits for another, the pool runs dry and the system hangs.
:::

:::pitfall[Slow calls inside `@Transactional` hold connections and locks]{level=senior}
An HTTP call, email or file upload *inside* `@Transactional` holds a connection (and possibly row locks). Move it outside, or use `@TransactionalEventListener(phase = AFTER_COMMIT)`.
:::

**Put `@Transactional` on the service layer**; without it, each repository call commits separately.
::::

::::deep[All seven propagation types, non-public methods, `readOnly = true`]
The three propagation types you'll actually use:

| Propagation | Behaviour |
| --- | --- |
| `REQUIRED` (default) | Join the current transaction, or start one if there's none |
| `REQUIRES_NEW` | Always start a new one, suspending the outer transaction |
| `NESTED` | A savepoint inside the current transaction (JDBC DataSourceTransactionManager only) |

The remaining four propagation types:

| Propagation | Behaviour |
| --- | --- |
| `SUPPORTS` | Join if there is one, otherwise run without |
| `MANDATORY` | Requires an existing transaction, throws otherwise |
| `NOT_SUPPORTED` | Suspend the current transaction and run without |
| `NEVER` | Throw if a transaction exists |

**Non-public or final methods.** A proxy can't intercept `private` methods. Since Spring 6, `protected` and package-private methods are supported with class-based (CGLIB) proxies, but `final` and `static` methods never are.

:::til[`readOnly = true` changes Hibernate's flush mode, it isn't just a hint]{level=senior}
With Hibernate, Spring sets the flush mode to `MANUAL` and marks the session read-only: no snapshots, no dirty checking, less memory and CPU. With the MySQL driver it also sends `SET SESSION TRANSACTION READ ONLY`. A routing datasource can use it to send queries to a replica. But it does **not** stop you from running a `@Modifying` query inside (whether that fails depends on the database), so don't treat it as a security mechanism.
:::

Propagation is how a method joins an existing transaction. `REQUIRES_NEW`: use it sparingly and size the pool accordingly.

The service layer is where a business unit of work is defined; not on controllers or repositories (Spring Data repositories already wrap each method in its own transaction). Without a service-level transaction you lose atomicity.

Self-invocation: another bean is the cleanest fix; `TransactionTemplate` opens the transaction programmatically. Swallowed exceptions: the inner method joins the same transaction (`REQUIRED`); if the loyalty step should be independent, do it asynchronously.
::::

::::deep[Optimistic locking with `@Version`, retries and ETags]
A lost update: one seat left, two students both read `seats_left = 1`, both write `seats_left = 0`, and the course gets 101 students. Stop it with a version, a row lock or a conditional UPDATE.

Assumes conflicts are rare: nothing is locked on read; the check happens on write.

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private int seatsLeft;

    @Version
    private long version;

    public void takeSeat() {
        if (seatsLeft <= 0) throw new CourseFullException(id);
        seatsLeft--;
    }
}
```

Hibernate generates:

```sql
UPDATE courses SET seats_left = 0, version = 8 WHERE id = 42 AND version = 7;
-- 0 rows affected → someone got there first → OptimisticLockException
```

Spring wraps it as `ObjectOptimisticLockingFailureException`: return `409 Conflict` or **retry** the whole transaction.

```java
@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3,
           backoff = @Backoff(delay = 50, multiplier = 2))
@Transactional
public void enroll(long courseId, long studentId) { ... }
```

Proxy order matters: the retry must wrap the transaction from **outside**, so each attempt is a fresh transaction. Spring Retry's advice is ordered ahead of the transaction advice by default, so this works; splitting them into two beans is the bulletproof option. The snippet above uses the Spring Retry library (`retryFor`, `@Backoff`), which fits Spring Boot 3.

`@Version` is also the right way to do optimistic concurrency over HTTP: expose the version as an `ETag`, have the client send it back with `If-Match`, and return `412` on a mismatch (see [REST API design](/en/posts/thiet-ke-rest-api-spring-boot)).

On Spring Boot 4, Spring Boot no longer manages the Spring Retry version (keep using it and you must pin a version yourself). Spring Framework 7 ships its own `@Retryable` in `org.springframework.resilience.annotation`, enabled with `@EnableResilientMethods` on a `@Configuration` class. `maxRetries` counts **re**tries, not the first attempt:

```java
@Service
class EnrollmentFacade {                    // outer bean: retry
    @Retryable(includes = ObjectOptimisticLockingFailureException.class,
               maxRetries = 2, delay = 50, multiplier = 2)
    public void enroll(long courseId, long studentId) {
        enrollmentService.enroll(courseId, studentId);  // inner bean: @Transactional
    }
}
```
::::

::::deep[Pessimistic locking, lock modes and SKIP LOCKED]
Assumes conflicts are frequent: lock the row as you read it.

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findForUpdate(@Param("id") Long id);
}
```

This issues `SELECT ... FOR UPDATE` and only works **inside a transaction**. Always set a lock timeout; when locking several rows, lock them **in a consistent order** to avoid deadlocks.

- The lock is held until commit or rollback; a lock timeout means you never wait forever; a consistent order is e.g. ascending id.
- `PESSIMISTIC_READ` → a shared lock (`FOR SHARE`): many readers, no writers. `PESSIMISTIC_WRITE` → an exclusive lock (`FOR UPDATE`).
- Job queues: `FOR UPDATE SKIP LOCKED` lets several workers grab different jobs without waiting on each other (in Hibernate: lock timeout `-2`).
- Optimistic locking is like editing a shared document: only when you save do you find out someone saved a newer version. Retrying re-reads fresh data.
::::

::::deep[Conditional UPDATE and the three anti-lost-update options compared]
Often one conditional UPDATE is enough:

```java
@Modifying
@Transactional
@Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
int takeSeat(@Param("id") Long id); // 0 means the course is full
```

One statement, a very short lock, no lost update; but it bypasses `@Version` and the persistence context (see the bulk `@Modifying` fold).

Rare conflicts: `@Version`; frequent: `FOR UPDATE`; simple single-row operations: a conditional UPDATE.

Default isolation levels: InnoDB `REPEATABLE READ`, PostgreSQL `READ COMMITTED` ([Database](/en/posts/database)).

:::tradeoff[Optimistic vs pessimistic locking vs conditional UPDATE]{level=senior}
| | Optimistic (`@Version`) | Pessimistic (`FOR UPDATE`) | Conditional UPDATE |
| --- | --- | --- | --- |
| Good fit | Rare conflicts, read-heavy | Frequent conflicts, "hot" resources | Simple single-row operations |
| On conflict | Exception, retry | Wait (timeout, deadlock) | 0 rows affected |
| Risks | Retry storms | Deadlocks, connection starvation | Skips entity logic |
| Cost without conflict | Nearly zero | Locks held, others wait | Low |
| Across requests (editing a form for 5 minutes) | Yes (version travels with the DTO/ETag) | No | Not applicable |
:::

Optimistic: retry storms under load; pessimistic can time out on conflict. Application-level locking interacts with the database's isolation level.
::::

::::deep[Open Session in View (OSIV)]
OSIV keeps the `EntityManager` open for the whole request so lazy loading works in controllers and during serialization; the price is long-held connections and hidden N+1, so turn it off.

Spring Boot defaults to `spring.jpa.open-in-view=true` (with a warning at startup).

```mermaid
sequenceDiagram
  participant F as OSIV interceptor
  participant C as Controller
  participant S as Service (@Transactional)
  participant J as Jackson
  F->>F: open EntityManager (held for the whole request)
  F->>C: handle request
  C->>S: getCourses()
  S-->>C: List<Course> (transaction already committed)
  C->>J: serialize entities
  J->>J: course.getTeacher().getName() → lazy query outside a transaction
  F->>F: close EntityManager after the response is written
```

Turn it off with `spring.jpa.open-in-view=false`; wherever `LazyInitializationException` appears needs a fetch join or DTO projection.

:::tradeoff[Should open-session-in-view stay on]{level=senior}
**Turn it off**: it holds a connection until the end of the request (the pool drains fast under load), hides N+1 in the view layer, and lets controllers and serializers quietly hit the database.

Turn it off with `spring.jpa.open-in-view=false`; wherever `LazyInitializationException` appears is where you need a fetch join, entity graph or DTO projection.
:::

- An interceptor keeps the `EntityManager` open from the start of the request until the response is written.
- The connection is held from the first database access until the end of the request, including rendering and calls to other services.
- Lazy loading in the view layer runs silently, one query at a time, in auto-commit mode outside any transaction. OSIV blurs layer boundaries.
- A `LazyInitializationException` after turning it off is a good thing: it points at exactly what to fix in the service.
- Same root cause: an entity stored in the HTTP session has no persistence context on the next request, so touching a lazy field fails; the session should hold only ids or DTOs.
::::

::::deep[References]
- Spring Framework 7, Resilience Features (`@Retryable`, `@EnableResilientMethods`, `maxRetries`): https://docs.spring.io/spring-framework/reference/core/resilience.html
- Spring Boot 4.0 Migration Guide, "Dependency Management for Spring Retry": https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide
- Spring Data JPA, `Specification` (`allOf` since 3.0, `unrestricted()` since 4.0, `where` rejects `null` since 4.0): https://docs.spring.io/spring-data/jpa/reference/api/java/org/springframework/data/jpa/domain/Specification.html
- Spring Boot, the `spring.jpa.open-in-view` property (default `true`): https://docs.spring.io/spring-boot/appendix/application-properties/index.html
- Spring Boot 4.0 Release Notes (Hibernate 7.2, Jakarta Persistence 3.2, Spring Data 2025.1): https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes
::::

## 5. Working with AI

**Key idea:** AI writes `@Transactional` and `@Query` code that looks right and passes single-threaded tests. What you must check: does the call go through the proxy, which exceptions roll back, and where the invariant is held under concurrency.

**Hand to AI:** writing JPQL/native queries, Specifications for filters, concurrent tests, explaining an `UnexpectedRollbackException` stack trace.

**Check yourself in AI-written code:**

- [ ] `@Transactional` methods are `public`, not `final`, and called from another bean (not through `this`).
- [ ] Business exceptions are unchecked, or `rollbackFor` is declared.
- [ ] No HTTP, email or file uploads inside the transaction.
- [ ] "Check then decrement" uses a conditional UPDATE, `@Version` or `@Lock`, not read-then-`save`.
- [ ] Every `@Query` uses bind parameters; dynamic sorting maps from a whitelist.
- [ ] `@Modifying` runs in a transaction and deals with the persistence context (`flushAutomatically`, `refresh`).
- [ ] There's a concurrent test as proof, and `spring.jpa.open-in-view=false`.

**Sample prompt:**

```text
Below are EnrollmentService and CourseRepository (Spring Boot 4, MySQL 8).
1. List every @Transactional method, who calls it, and whether the call goes through the proxy.
2. For each exception that can be thrown, does the transaction commit or roll back?
3. Where is the "no more than maxSeats" invariant held when 2 instances run?
4. Write a Testcontainers test: 20 parallel requests on a course with 5 seats left must create exactly 5 enrollments.
Don't change any code until I've reviewed answers 1-3.
```

## 6. Exercises for the AI era

**Key idea:** practise spotting transactions that exist only on paper, and choosing how to hold an invariant based on contention.

### Exercise 1: Review an import an AI wrote

The AI wrote the code below and says "each row gets its own transaction thanks to `REQUIRES_NEW`, so a bad row rolls back without affecting the others". Importing 1,000 rows where row 500 is invalid: you expect 999 valid rows, but the database also holds a half-written record from row 500. Find the bug, name a test that proves it, then fix it.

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
- Bug 1: `importOne` is called through `this`, so there is no transaction at all: each `save` commits in the repository's own transaction, so whatever was saved before validation stays in the database.
- Bug 2: even through the proxy, `InvalidRowException` is checked, so by default it still commits.
- Test: import 3 rows with row 2 invalid; assert the database holds exactly 2 rows and nothing from row 2.
- Fix: move `importOne` to a `RowImporter` bean, declare `@Transactional(propagation = REQUIRES_NEW, rollbackFor = InvalidRowException.class)`, and validate before `save`. Or use a `TransactionTemplate` inside the loop.
::::

### Exercise 2: Choose how to stop overbooking

A hot course opens 500 seats, 20,000 people click enrol within one minute, 6 instances are running. The AI offers two options: **(A)** `@Version` on `Course` + 3 retries; **(B)** a conditional UPDATE `where seatsLeft > 0` + a unique constraint on `(student_id, course_id)`. Pick one, explain, and say when the other is right.

::::deep[Solution to Exercise 2]
- Pick **(B)**. Thousands of people hit one hot row: with (A), nearly every write conflicts, retries multiply the SQL several times over (a retry storm) and many users still get an error. (B) is one statement, the database locks the row very briefly, 0 rows affected means sold out; the unique constraint blocks double enrolment; it holds across instances.
- (A) is right when conflicts are rare and you need entity logic, or when an edit spans several requests (a 5-minute form, with the version travelling in the DTO or an `ETag`).
- Multi-step logic (fees, promotions) under high contention: `FOR UPDATE` with a lock timeout.
::::

### Exercise 3: Read an incident

After the loyalty-points feature shipped, the order failure rate (HTTP 500) went from 0.1% to 4%, and every failure coincides with a failed points award. The log shows `UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only` from `OrderService.placeOrder`, right after `WARN Could not add points` from `LoyaltyService`. Diagnose, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnosis: `loyaltyService.addPoints` is also `@Transactional` (`REQUIRED`) and joins `placeOrder`'s transaction. It throws a `RuntimeException` through the proxy, which marks the whole transaction rollback-only; `placeOrder` catches it and logs a `WARN`, but at commit Spring rolls back and throws `UnexpectedRollbackException`.
- 15 minutes: switch off points with a feature flag so orders go through again; search the logs for rolled-back orders and contact those customers.
- Root fix: points must never break an order, so take them out of the transaction: publish an event handled by `@TransactionalEventListener(phase = AFTER_COMMIT)`, or use an outbox. Add a test: when `addPoints` throws, the order is still saved.
::::

::::deep[More: finishing the E-Learning pet project]
This part tackles two problems: **complex queries** derived queries can't express, and **efficient updates** without a SELECT first. Then: where `@Transactional` breaks, optimistic vs pessimistic locking, and why to turn off open-session-in-view. Read [part 4 on the persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) first.

**Task:** complete the e-learning pet project: every API you designed must work against real data, using JPQL/native queries wherever derived queries aren't enough. The overall brief is in [Hands-on pet project](/en/posts/pet-project-thuc-hanh).

I split it into four tasks, each using one technique from this post:

1. A course search screen with many filters → Specifications + paging + `@EntityGraph`.
2. Student counts per course for a given teacher → JPQL group by + DTO projection.
3. Enrolment with limited seats that's safe under concurrency → conditional UPDATE + unique constraint.
4. Archive expired courses in bulk → a bulk `@Modifying` update triggered by a cron job.

**1. Multi-filter search** → Specifications + paging (Specification fold), plus `@EntityGraph` to load the teacher in the same query:

```java
public interface CourseRepository extends JpaRepository<Course, Long>, JpaSpecificationExecutor<Course> {
    @Override
    @EntityGraph(attributePaths = "teacher")
    Page<Course> findAll(Specification<Course> spec, Pageable pageable);
}
```

**2. Per-teacher stats** → JPQL with group by and a DTO projection:

```java
public record CourseStats(Long courseId, String title, long students) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseStats(c.id, c.title, count(e))
       from Course c left join Enrollment e on e.course = c
       where c.teacher.id = :teacherId
       group by c.id, c.title
       order by count(e) desc
       """)
List<CourseStats> statsForTeacher(@Param("teacherId") Long teacherId);
```

**3. Limited-seat enrolment** → conditional UPDATE + unique constraint:

```java
@Transactional
public void enroll(long courseId, long studentId) {
    if (courseRepository.takeSeat(courseId) == 0) {
        throw new CourseFullException(courseId);               // → 409
    }
    try {
        enrollmentRepository.saveAndFlush(new Enrollment(
                studentRepository.getReferenceById(studentId),
                courseRepository.getReferenceById(courseId),
                Instant.now()));
    } catch (DataIntegrityViolationException e) {
        throw new AlreadyEnrolledException(studentId, courseId); // unchecked → rolls back takeSeat too
    }
}
```

`saveAndFlush` makes a unique-constraint violation surface inside the method (otherwise it would only appear at commit, outside the `try`). The unchecked exception also rolls back the seat decrement.

**4. Archive expired courses** → a bulk update with `@Modifying`, triggered by a cron job (see [Cron jobs](/en/posts/cron-job)):

```java
@Modifying(clearAutomatically = true)
@Transactional
@Query("update Course c set c.status = :archived where c.status = :published and c.endDate < :today")
int archiveExpired(@Param("archived") CourseStatus archived,
                   @Param("published") CourseStatus published,
                   @Param("today") LocalDate today);
```

Verification: integration tests with Testcontainers MySQL, including one that fires 20 concurrent enrolment requests at a course with 5 seats and asserts that exactly 5 enrolments are created.
::::

## Remember

- [ ] Explain why a transaction doesn't prevent lost updates; pick a conditional UPDATE, `@Version` or `FOR UPDATE` by contention.
- [ ] Self-invocation, checked exceptions and swallowed exceptions break `@Transactional`.
- [ ] Derived query, JPQL, native or Specification: pick by complexity and dynamic filtering.
- [ ] Bulk `@Modifying` bypasses the persistence context, `@Version`, cascades and the second-level cache.
- [ ] Always use bind parameters; map dynamic sorting from a whitelist.
- [ ] Turn off open-session-in-view; use fetch joins, entity graphs or DTO projections.
- [ ] Review AI-written code with the checklist in section 5, and ask for a concurrent test as proof.

## Useful phrases for interviews

- "Derived queries are fine for simple lookups, but for dynamic filters I compose Specifications."
- "A bulk update bypasses the persistence context, so I clear it afterwards to avoid reading stale entities."
- "The annotation was ignored because of self-invocation; the call never went through the proxy."
- "I keep transactions short and push slow side effects to an after-commit listener."
- "For low contention I'd go with optimistic locking and a bounded retry; for a hot row, a pessimistic lock with a timeout."
- "The simplest correct solution here is a conditional UPDATE and checking the affected row count."
- "We turned off open-in-view because it was holding connections for the entire request."
- "The inner call marked the transaction as rollback-only, so the outer commit failed."
