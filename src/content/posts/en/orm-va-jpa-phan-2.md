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

This part tackles the two problems raised in the third ORM lesson: **complex queries** that derived queries can't express, and **efficient updates** that don't need a SELECT first. Then come three senior topics: where `@Transactional` breaks, optimistic vs pessimistic locking, and why you should turn off open-session-in-view. Read [part 4 on the persistence context and N+1](/en/posts/jpa-persistence-context-va-n-plus-1) first.

:::summary
- Derived queries for one or two conditions; JPQL for fixed queries with joins/aggregates; native SQL for vendor features; Specifications for dynamic filters.
- `@Modifying` (bulk update/delete) needs a transaction and bypasses the persistence context, `@Version`, cascades and callbacks.
- `@Transactional` works through a proxy: `this.method()` and `private`/`final` methods get no transaction.
- By default only `RuntimeException`/`Error` roll back; swallowing an exception from a `REQUIRED` inner method causes `UnexpectedRollbackException`.
- Prevent lost updates with `@Version` for rare conflicts, `FOR UPDATE` for frequent ones, a conditional UPDATE for simple operations.
- Turn off open-session-in-view: it holds a connection for the whole request and hides N+1.
- #1 trap: thinking you have a transaction when you don't (self-invocation), or that it rolled back when it committed (checked exception).

**Picture it:** the `@Transactional` proxy is a receptionist: guests who come through the front door get logged (a transaction). People inside the house calling each other via `this` never pass the desk.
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

## 1. The problems

**Key idea:** derived queries run out of steam for complex or dynamic queries, and "load then modify" costs a SELECT per update. This post solves both with `@Query`, Specifications and bulk updates.

### 1.1. Querying: derived queries run out of road

Derived queries build the query from the method name. Great for simple lookups, but once things get complex:

```java
List<Course> findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc(
        CourseStatus status, BigDecimal min, BigDecimal max, String teacherName);
```

- **Method names get long and unreadable**, and hard to review.
- **No support** for GROUP BY, HAVING, subqueries or non-trivial aggregates. Simple joins through a property path do work, like `TeacherName` above.
- **No dynamic conditions**: every combination of filters needs its own method.

The fix: `@Query` with **JPQL** or **native SQL**; for dynamic conditions, **Specifications/Criteria** (section 4).

### 1.2. Saving: you have to SELECT before you UPDATE

:::tradeoff[Load-and-modify vs bulk `@Modifying` update]{level=mid}
The "standard" JPA way: load the entity, modify a field, and let dirty checking (Hibernate comparing the entity with its snapshot from load time) issue the UPDATE. Every update costs a SELECT; updating 10,000 rows means loading 10,000 entities.

The fix: **bulk update/delete** with `@Modifying` + `@Query` (JPQL or native), one SQL statement that touches many rows directly.

But "select first" isn't always bad. Load-and-modify gives you business validation, `@Version`, `@PreUpdate` callbacks, cascades and auditing; bulk updates skip all of it. If you only need to set a foreign key, `getReferenceById(id)` hands you a proxy without any SELECT.
:::

## 2. JPQL

**Key idea:** JPQL is written against entity and Java field names, and Hibernate translates it to your database's SQL. For UPDATE/DELETE, add `@Modifying` and run it in a transaction.

### 2.1. What JPQL is

**JPQL** (Jakarta Persistence Query Language) is an **object-oriented** query language: you write against **entity and field names**, not tables and columns. The same JPQL runs on MySQL, PostgreSQL... because Hibernate translates it per dialect.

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

:::pitfall[JPQL `FROM` takes the entity name, not the table name]{level=mid}
**A bug in the slides' example**: `SELECT u FROM user u` with a lowercase `user`. What follows `FROM` is the **entity name**, which defaults to the class name (`User`) and is case-sensitive. `from user` only works if you declared `@Entity(name = "user")`. Also, `user` is a reserved word in PostgreSQL, so name the table `users`.
:::

::::deep[`@Param` and the `-parameters` flag since Spring 6.1]
:::til[Since Spring 6.1, omitting `@Param` needs the `-parameters` flag]{level=mid}
One slide example omits `@Param` on an update method. That only works if the code is compiled with the `-parameters` flag (the Spring Boot parent POM turns it on). Since Spring 6.1, Spring no longer reads parameter names from debug info, so without the flag the app fails at runtime. Explicit `@Param` is the safe choice.
:::
::::

### 2.2. Bulk update and delete with @Modifying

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

- `@Modifying` tells Spring Data this isn't a SELECT, so it calls `executeUpdate()`; an `int` return gives the number of affected rows.
- **It needs a transaction**, otherwise you get `TransactionRequiredException`. Repository methods default to read-only transactions, so put `@Transactional` on the method or call it from a transactional service.

:::pitfall[Bulk `@Modifying` queries bypass the persistence context, `@Version` and callbacks]{level=senior}
What the slides don't say but regularly causes bugs:

- **They go straight to the database and bypass the persistence context** (the EntityManager's in-memory cache of entities). Loaded entities keep stale values. `clearAutomatically = true` clears the context afterwards; `flushAutomatically = true` flushes pending changes first so they aren't lost.
- **They bypass `@Version`**: the version isn't bumped (unless you write `set u.version = u.version + 1`), so optimistic locking can't protect you.
- **They bypass cascades and callbacks** (`@PreUpdate`, `@PreRemove`, Envers auditing). Bulk-deleting a parent doesn't delete its children; the FK constraint will complain.
- **They bypass the per-entity second-level cache**: Hibernate invalidates the whole cache region for that entity.
- **`clearAutomatically` has a cost too**: it detaches every loaded entity, so changes made to them after the bulk statement are silently lost. [The cart and checkout post](/en/posts/gio-hang-va-dat-hang-spring) hits exactly this with the cart: keep only `flushAutomatically`, then `refresh` any entity that needs the new values.
:::

### 2.3. Limits of JPQL

- **It doesn't cover all of SQL**: window functions, recursive CTEs, `ON CONFLICT`/`ON DUPLICATE KEY`, vendor hints, JSON types, full-text search.
- **It depends on the entity mapping**: queries follow mapped associations; unmapped ones need explicit joins on a condition.
- **Harder to optimise**: you don't control the generated SQL directly, so you log it first.

:::til[JPQL isn't slow because of translation: query plans are cached]{level=mid}
The slides say JPQL is "slower than native queries because it has to be translated to SQL". **Not really accurate**: translation happens once and is kept in the *query plan cache*. Real slowness comes from **the generated SQL** (extra joins, extra columns, no vendor features) and from **results being managed entities** (snapshots, dirty checking).
:::

::::deep[Hibernate 6 HQL goes beyond standard JPQL]
Hibernate 6 added a lot through HQL: CTEs, window functions, set operations. But that's HQL, not standard JPQL, so it ties your code to Hibernate.
::::

## 3. Native queries

**Key idea:** a native query is SQL run as written: every database feature is available, but you're tied to that database and nothing is checked at build time. Whether JPQL or native, always use bind parameters.

### 3.1. What a native query is

A native query is **plain SQL** for your specific database: SELECT, INSERT, UPDATE, DELETE, upserts, CTEs, window functions, hints.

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

::::deep[Native update, delete and a window-function report]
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

The slides' native delete example has only the SQL, with no method declaration, and mixes the table names `user` and `users`. `deleteInactiveBefore` is the complete version: `@Modifying` + `@Transactional`, `@Param` on each parameter, returning the number of deleted rows, consistently using `users`.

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
::::

### 3.2. Limits of native queries

- **Database lock-in**: moving to PostgreSQL means rewriting (`on duplicate key` becomes `on conflict`).
- **Lost abstraction**: you need table and column names; renaming an entity field won't break the query at compile time.
- **Harder maintenance**: mistakes only show up at runtime, so you need integration tests (Testcontainers with your production database).
- Paging needs an explicit `countQuery`.
- Returning entities puts them in the persistence context; returning projections doesn't.

### 3.3. Never concatenate SQL

Both JPQL and native queries must use **bind parameters** (`:name`, `?1`). Concatenating user input into a query is **SQL injection**:

```java
// WRONG: username = "x' or '1'='1" returns every user
em.createNativeQuery("select * from users where username = '" + username + "'");

// RIGHT
em.createNativeQuery("select * from users where username = :u", User.class)
  .setParameter("u", username);
```

Bind parameters can't stand in for column names or sort direction. For dynamic sorting, map from a **whitelist**, or use Spring Data's `Sort` (which checks that the property exists).

### 3.4. Which one to use

:::tradeoff[Derived query vs JPQL vs native query vs Specification]{level=mid}
| | Derived query | JPQL `@Query` | Native `@Query` | Specification / Criteria |
| --- | --- | --- | --- | --- |
| Simple lookups | Best | Fine | Overkill | Overkill |
| Joins, group by | Very limited | Good | Good | Possible but verbose |
| Dynamic conditions | No | Poor | Poor | Best |
| Vendor features | No | Limited | Full | No |
| Checked at startup | Yes | Yes (parsed on boot) | No | Yes (type-safe with the metamodel) |
| Database lock-in | No | No | Yes | No |

For truly complex reporting, consider jOOQ or `JdbcClient` (Spring 6.1+).
:::

## 4. Dynamic queries with Specifications

**Key idea:** each filter is a small `Specification` that returns `null` when it has no value. Combine them and only the filters with values reach the WHERE clause.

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

`Specification.allOf` has existed since Spring Data JPA 3.0; older versions use `Specification.where(a).and(b)`. Pagination combined with dynamic filters (`Pageable`, `Page` vs `Slice`, OR-ing price ranges, rejecting unknown sort columns) is in [the pagination and dynamic filters post](/en/posts/phan-trang-va-loc-dong-jpa-specification).

:::pitfall[`(:p is null or col = :p)` defeats index selection]{level=mid}
A popular shortcut to avoid: JPQL like `where (:status is null or c.status = :status)`. Quick to write, but the database struggles to pick a good index for every combination. Also, `like '%keyword%'` can't use a B-tree index; real search belongs in a full-text index or Elasticsearch.
:::

## 5. @Transactional: how it works and where it breaks

**Key idea:** `@Transactional` only works when the call goes through the Spring proxy wrapping the bean. Most bugs come from calls that skip the proxy, exceptions that don't roll back, or transactions that hold a connection too long.

### 5.1. The mechanism

Spring wraps your bean in an **AOP proxy** (an object in front of the bean that intercepts calls to add behaviour). When outside code calls a method, the proxy starts a transaction: borrows a connection from the pool, `setAutoCommit(false)`, binds it to the thread via a `ThreadLocal`. Then it calls the real method and commits or rolls back.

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

### 5.2. The pitfalls

:::pitfall[`@Transactional` is ignored on self-invocation]{level=mid}
**Self-invocation.** Calling `this.method()` doesn't go through the proxy, so `@Transactional` on the called method is **silently ignored**.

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

Fix: move `generateOne` into another bean (cleanest), or open the transaction programmatically with `TransactionTemplate`.
:::

:::pitfall[Checked exceptions don't trigger rollback by default]{level=mid}
By default Spring rolls back only on `RuntimeException` and `Error`. Throw an `IOException` or a custom checked exception and the transaction **still commits**. Use `@Transactional(rollbackFor = Exception.class)` or unchecked exceptions.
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

The inner method joins the same transaction. When it throws through its proxy, Spring marks the whole transaction *rollback-only*, and catching the exception outside doesn't clear the mark. If the loyalty step should be independent, give it `REQUIRES_NEW`, or better, do it asynchronously via an event or the outbox pattern.
:::

**Propagation** (how a method joins an existing transaction), the three you'll actually use:

| Propagation | Behaviour |
| --- | --- |
| `REQUIRED` (default) | Join the current transaction, or start one if there's none |
| `REQUIRES_NEW` | Always start a new one, suspending the outer transaction |
| `NESTED` | A savepoint inside the current transaction (JDBC DataSourceTransactionManager only) |

:::pitfall[`REQUIRES_NEW` can deadlock the connection pool]{level=senior}
The outer transaction **keeps its connection** while the new one borrows a second. Under heavy load, every thread holds one connection and waits for another, the pool runs dry and the system hangs. Use it sparingly and size the pool accordingly.
:::

:::pitfall[Slow calls inside `@Transactional` hold connections and locks]{level=senior}
Making an HTTP call, sending an email or uploading a file *inside* `@Transactional` holds a database connection (and possibly row locks) the whole time. Do slow work outside the transaction, or use `@TransactionalEventListener(phase = AFTER_COMMIT)` to run it after commit.
:::

**Put `@Transactional` on the service layer**, where a business unit of work is defined, not on controllers or repositories. Spring Data repositories already wrap each method in its own transaction. Several repository calls with no service-level transaction each commit separately, and you lose atomicity.

::::deep[More: non-public methods, `readOnly = true` and the full propagation table]
**Non-public or final methods.** A proxy can't intercept `private` methods. Since Spring 6, `protected` and package-private methods are supported with class-based (CGLIB) proxies, but `final` and `static` methods never are.

:::til[`readOnly = true` changes Hibernate's flush mode, it isn't just a hint]{level=senior}
With Hibernate, Spring sets the flush mode to `MANUAL` and marks the session read-only: no snapshots, no dirty checking, less memory and CPU. With the MySQL driver it also sends `SET SESSION TRANSACTION READ ONLY`. A routing datasource can use it to send queries to a replica. But it does **not** stop you from running a `@Modifying` query inside (whether that fails depends on the database), so don't treat it as a security mechanism.
:::

The remaining four propagation types:

| Propagation | Behaviour |
| --- | --- |
| `SUPPORTS` | Join if there is one, otherwise run without |
| `MANDATORY` | Requires an existing transaction, throws otherwise |
| `NOT_SUPPORTED` | Suspend the current transaction and run without |
| `NEVER` | Throw if a transaction exists |
::::

## 6. Locking: optimistic and pessimistic

**Key idea:** when two people read and then both write, the second overwrites the first (a lost update). Three ways to stop it: check a version on write, lock the row on read, or let one conditional UPDATE do it atomically.

The scenario: a course has one seat left and two students hit "enrol" at the same moment. Both read `seats_left = 1`, both write `seats_left = 0`, and the course ends up with 101 students.

### 6.1. Optimistic locking

Assumes conflicts are rare. Nothing is locked on read; on write, you check that nobody changed the row in the meantime. Like editing a shared document: only when you save do you find out someone saved a newer version.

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

Spring wraps it as `ObjectOptimisticLockingFailureException`. Handle it by returning `409 Conflict`, or by **retrying** the whole transaction so it re-reads fresh data.

::::deep[Retrying with `@Retryable` and `@Version` over HTTP (ETag)]
```java
@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3,
           backoff = @Backoff(delay = 50, multiplier = 2))
@Transactional
public void enroll(long courseId, long studentId) { ... }
```

Proxy order matters: the retry must wrap the transaction from **outside**, so each attempt is a fresh transaction. Spring Retry's advice is ordered ahead of the transaction advice by default, so this works; splitting them into two beans is the bulletproof option.

`@Version` is also the right way to do optimistic concurrency over HTTP: expose the version as an `ETag`, have the client send it back with `If-Match`, and return `412` on a mismatch (see [REST API design](/en/posts/thiet-ke-rest-api-spring-boot)).
::::

### 6.2. Pessimistic locking

Assumes conflicts are frequent. Lock the row as you read it; other transactions wait.

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findForUpdate(@Param("id") Long id);
}
```

This issues `SELECT ... FOR UPDATE`. It only works **inside a transaction**; the lock is held until commit or rollback.

- `PESSIMISTIC_READ` → a shared lock (`FOR SHARE`): many readers, no writers.
- `PESSIMISTIC_WRITE` → an exclusive lock (`FOR UPDATE`).
- Always set a **lock timeout** so you never wait forever.
- When locking several rows, lock them **in a consistent order** (e.g. ascending id) to avoid **deadlocks**.
- Job queues: `FOR UPDATE SKIP LOCKED` lets several workers grab different jobs without waiting on each other (in Hibernate: lock timeout `-2`).

### 6.3. Option three: let the database do it atomically

Often you don't need read-then-write at all, just one conditional UPDATE:

```java
@Modifying
@Transactional
@Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
int takeSeat(@Param("id") Long id); // 0 means the course is full
```

One statement, a very short row lock, no lost update. The catch: it bypasses `@Version` and the persistence context (section 2.2).

### 6.4. Comparison

:::tradeoff[Optimistic vs pessimistic locking vs conditional UPDATE]{level=senior}
| | Optimistic (`@Version`) | Pessimistic (`FOR UPDATE`) | Conditional UPDATE |
| --- | --- | --- | --- |
| Good fit | Rare conflicts, read-heavy | Frequent conflicts, "hot" resources | Simple single-row operations |
| Cost without conflict | Nearly zero | Locks held, others wait | Low |
| On conflict | Exception, retry | Wait (possible timeout, deadlock) | 0 rows affected |
| Across requests (editing a form for 5 minutes) | Yes (version travels with the DTO/ETag) | No | Not applicable |
| Risks | Retry storms under load | Deadlocks, connection starvation | Skips entity logic |
:::

Application-level locking also interacts with the database's **isolation level** (InnoDB defaults to `REPEATABLE READ`, PostgreSQL to `READ COMMITTED`). More on that in [Database](/en/posts/database).

## 7. Open Session in View (OSIV)

**Key idea:** OSIV keeps the `EntityManager` open for the whole request so lazy loading "works" in controllers and during serialization. The price is long-held connections and hidden N+1, so turn it off.

Spring Boot defaults to `spring.jpa.open-in-view=true` and logs a warning at startup. When it's on, an interceptor keeps the `EntityManager` open from the start of the request until the response is written.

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

:::tradeoff[Should open-session-in-view stay on]{level=senior}
Why you should **turn it off**:

- **It holds a connection longer than needed**: from the first database access until the end of the request, including rendering and calls to other services. Under load, the pool drains fast.
- **It hides N+1**: lazy loading in the view layer runs silently, one query at a time, in auto-commit mode outside any transaction.
- **It blurs layer boundaries**: controllers and serializers quietly hit the database.

Turn it off with `spring.jpa.open-in-view=false`. Code that relied on it will throw `LazyInitializationException`, and that's a good thing: it points at exactly where you need a fetch join, entity graph or DTO projection in the service.
:::

Same root cause: an entity stored in the HTTP session has no persistence context on the next request, so touching a lazy field fails; the session should hold only ids or DTOs.

## Exercises

### Finish the pet project

**Task (paraphrased):** complete the e-learning pet project: every API you designed must work against real data, using JPQL/native queries wherever derived queries aren't enough. The overall brief is in [Hands-on pet project](/en/posts/pet-project-thuc-hanh).

I split it into four tasks, each using one technique from this post:

1. A course search screen with many filters → Specifications + paging + `@EntityGraph`.
2. Student counts per course for a given teacher → JPQL group by + DTO projection.
3. Enrolment with limited seats that's safe under concurrency → conditional UPDATE + unique constraint.
4. Archive expired courses in bulk → a bulk `@Modifying` update triggered by a cron job.

::::deep[Solutions for the four pet-project tasks]
**1. Multi-filter search** → Specifications + paging (section 4), plus `@EntityGraph` to load the teacher in the same query:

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

- Can you pick between a derived query, JPQL, native SQL and a Specification for a given query, and say why?
- Can you list the four things a bulk `@Modifying` bypasses, and what `clearAutomatically`/`flushAutomatically` fix?
- Can you explain why self-invocation, checked exceptions and swallowed exceptions make `@Transactional` misbehave?
- Do you know when to use `@Version`, `FOR UPDATE` or a conditional UPDATE for "limited seats"?
- Can you explain why to turn off open-session-in-view and what replaces it?

## Interview questions

### Junior

:::interview[How does JPQL differ from SQL?]{level=junior}
**JPQL is written against entities and Java fields and is database-agnostic; SQL (a native query) is written against tables and columns and ties you to one database.**

Hibernate translates JPQL to your database's SQL. A native query runs as-is and can use every feature of that database.
:::

:::interview[What is @Modifying for?]{level=junior}
**It marks a `@Query` as an UPDATE/DELETE (or INSERT for native queries) so Spring Data calls `executeUpdate()` instead of expecting results.**

It must run inside a transaction and returns the number of affected rows.
:::

:::interview[When do derived queries stop being a good fit?]{level=junior}
**When method names get too long, when you need group by/having/subqueries/aggregates, or when filters are dynamic.**

At that point switch to `@Query` (JPQL or native) or Specifications.
:::

:::interview[If you use Hibernate, can you still get SQL injection?]{level=junior}
**Yes, if you concatenate strings. Hibernate is only safe with bind parameters (`:name`, `?1`); concatenating input into JPQL/HQL or a native query is as injectable as plain JDBC.**

Concatenated JPQL can still read other entities. Concatenated native SQL can run any SQL the database user is allowed to. The usual gap is a dynamic `ORDER BY`: column names can't be bound. Map the parameter to a whitelist of columns (Spring Data's `Sort` checks property names against the entity; `JpaSort.unsafe` skips that check). One more layer: the application's database user has no `DROP`/`ALTER` rights.
:::

### Mid

:::interview[What side effects does a @Modifying bulk update have?]{level=mid}
**It goes straight to the database, so the persistence context doesn't know, and it bypasses `@Version`, cascades, lifecycle callbacks and auditing.**

Loaded entities keep stale values (use `clearAutomatically`); unflushed changes can be overwritten (use `flushAutomatically`).
:::

:::interview[Why doesn't @Transactional work when a method calls another method in the same class?]{level=mid}
**Because transactions are applied by the proxy wrapping the bean, and `this.method()` calls the real object directly, skipping the proxy.**

Fix it by moving the method to another bean or using `TransactionTemplate`.
:::

:::interview[Does a transaction roll back on a checked exception?]{level=mid}
**Not by default: Spring rolls back only on `RuntimeException` and `Error`.**

Declare `rollbackFor` to roll back on checked exceptions. If the exception is caught and swallowed inside the method, the proxy never sees it and the transaction commits.
:::

:::interview[How do optimistic and pessimistic locking differ?]{level=mid}
**Optimistic takes no lock and detects conflicts at write time with `@Version`; pessimistic locks the row on read with `SELECT ... FOR UPDATE`.**

Optimistic issues `WHERE version = ?`; a conflict throws and you retry. It suits rare conflicts and flows spanning several requests. Pessimistic makes other transactions wait; it suits highly contended resources in short transactions.
:::

:::interview[What are the @Transactional propagation types? How does NESTED differ from REQUIRES_NEW?]{level=mid}
**Propagation decides whether a method joins the current transaction or starts a new one. NESTED is a savepoint inside the same transaction; REQUIRES_NEW is a separate transaction on another connection.**

- `REQUIRED` (default): join if one exists, otherwise start one. `REQUIRES_NEW`: always start a new one and suspend the outer one. `NESTED`: set a savepoint if one exists, otherwise behave like `REQUIRED`.
- `SUPPORTS`: join if one exists, otherwise run without a transaction. `NOT_SUPPORTED`: suspend any current transaction. `MANDATORY`: one must already exist, otherwise an exception. `NEVER`: throw if one exists.
- NESTED: an inner failure rolls back only to the savepoint, but if the outer transaction rolls back, the inner work goes too. REQUIRES_NEW commits on its own and survives an outer rollback (good for audit logs), at the cost of a second connection.
- NESTED needs JDBC savepoints, so it suits JdbcTemplate. With JPA, a savepoint only rewinds the data in the database, not the entities in the persistence context.
:::

:::interview[What do isolation, timeout and readOnly do in @Transactional? What does Isolation.DEFAULT mean?]{level=mid}
**`isolation` picks the isolation level, `timeout` caps the transaction in seconds, and `readOnly` is an optimisation hint for read-only work. `Isolation.DEFAULT` means "set nothing, use the database's default".**

- The defaults differ: MySQL InnoDB uses REPEATABLE READ, PostgreSQL uses READ COMMITTED. The same code behaves differently under concurrency when you switch databases.
- All three only take effect when the method **starts** a new transaction. A `REQUIRED` method that joins an existing transaction silently ignores them.
- `timeout` doesn't interrupt running Java code: Spring sets a query timeout from the remaining time, and once it's past the deadline the next SQL statement fails (`TransactionTimedOutException`).
- `readOnly = true`: Hibernate skips dirty checking and flushing; the driver may tell the database the transaction is read-only, and a routing datasource may send it to a replica.
:::

### Senior

:::interview[What is open-session-in-view and why turn it off?]{level=senior}
**OSIV keeps the EntityManager open for the whole request so lazy loading works in controllers and during serialization; turn it off because it holds connections long and hides N+1.**

Under load the pool runs out, and the view layer hits the database outside a transaction. Turn it off with `spring.jpa.open-in-view=false`, fetch what you need in the service and return DTOs.
:::

:::interview[Explain UnexpectedRollbackException.]{level=senior}
**A `REQUIRED` inner method throws a RuntimeException through its proxy, so the transaction is marked rollback-only; the outer method swallows it and commits, Spring sees the flag, rolls back and throws `UnexpectedRollbackException`.**

If the inner work should fail independently, use `REQUIRES_NEW` (accepting the extra connection) or move it to asynchronous processing.
:::

:::interview[What's the risk of REQUIRES_NEW under heavy load?]{level=senior}
**A connection-pool deadlock: the outer transaction is suspended but keeps its connection, and the new transaction needs a second one.**

If every pooled thread is in that state, nobody can get a second connection and the system hangs until timeouts fire. Mitigate by limiting REQUIRES_NEW, sizing the pool above the number of threads that can nest transactions, or redesigning to avoid nesting.
:::

:::interview[How would you design a "limited seats" booking feature that's correct under concurrency?]{level=senior}
**It depends on contention; the simplest and fastest is a conditional UPDATE `set seats = seats - 1 where id = ? and seats > 0`, checking the affected row count.**

- Rich entity logic: `@Version` + retry for low contention, `SELECT ... FOR UPDATE` with a lock timeout for high contention.
- Always back it with a unique constraint to block duplicate bookings.
- Massive flash sale: move the counter to Redis (`DECR`) or a queue and write to the database asynchronously.
:::

:::interview[Read-only entities: how do @Immutable and @Transactional(readOnly = true) differ?]{level=senior}
**`@Immutable` (Hibernate's) goes on an entity: Hibernate never issues UPDATEs for it. `readOnly = true` goes on a transaction: every entity loaded inside it is not tracked for changes and not flushed.**

- `@Immutable` suits append-only tables (logs, price history, ledgers) or entities mapped to views. Changing a field in Java is silently ignored. A JPQL `UPDATE` on that entity produces a warning or an error depending on `hibernate.query.immutable_entity_update_query_handling_mode`.
- `readOnly = true`: Spring sets flush mode `MANUAL` and a read-only session. Hibernate keeps no dirty-checking snapshots, which saves memory and CPU when reading many entities. A routing datasource can send it to a replica if you configure one.
- A single query can also be marked with the `org.hibernate.readOnly` hint.

They complement each other: `@Immutable` describes the nature of the data, `readOnly` the intent of the use case.
:::

## Useful phrases for interviews

- "Derived queries are fine for simple lookups, but for dynamic filters I compose Specifications."
- "A bulk update bypasses the persistence context, so I clear it afterwards to avoid reading stale entities."
- "The annotation was ignored because of self-invocation; the call never went through the proxy."
- "I keep transactions short and push slow side effects to an after-commit listener."
- "For low contention I'd go with optimistic locking and a bounded retry; for a hot row, a pessimistic lock with a timeout."
- "The simplest correct solution here is a conditional UPDATE and checking the affected row count."
- "We turned off open-in-view because it was holding connections for the entire request."
- "The inner call marked the transaction as rollback-only, so the outer commit failed."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
