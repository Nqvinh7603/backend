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

[Part 1](/en/posts/orm-va-jpa) covered entities and repositories, and [parts 2](/en/posts/jpa-quan-he-va-persistence-context) and [3](/en/posts/jpa-anh-xa-e-learning-va-json) entity relationships and the E-Learning schema, and [part 4](/en/posts/jpa-persistence-context-va-n-plus-1) the persistence context and N+1. This part tackles the two problems raised in the third ORM lesson: **complex queries** that derived queries can't express, and **efficient updates** that don't need a SELECT first. Then come the senior topics: how `@Transactional` works and where it breaks, optimistic vs pessimistic locking, and why you should turn off open-session-in-view.

## 1. The problems

### 1.1. Querying: derived queries run out of road

Derived queries build the query from the method name. Great for simple lookups, but once things get complex:

```java
List<Course> findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc(
        CourseStatus status, BigDecimal min, BigDecimal max, String teacherName);
```

- **Method names get long and unreadable**, and hard to review.
- **No support** for GROUP BY, HAVING, subqueries or non-trivial aggregates (simple joins through a property path do work, like `TeacherName` above).
- **No dynamic conditions**: every combination of filters needs its own method.

The fix: `@Query` with **JPQL** or **native SQL**, and for dynamic conditions, **Specifications/Criteria** (section 4).

### 1.2. Saving: you have to SELECT before you UPDATE

:::tradeoff[Load-and-modify vs bulk `@Modifying` update]{level=mid}
The "standard" JPA way to change data is to load the entity, modify a field and let dirty checking issue the UPDATE. So every update costs a SELECT, and updating 10,000 rows means loading 10,000 entities.

The fix: **bulk update/delete** with `@Modifying` + `@Query` (JPQL or native), one SQL statement that touches many rows directly.

That said, "select first" isn't always a problem. Loading and modifying gives you business validation, `@Version` (optimistic locking), `@PreUpdate` callbacks, cascades and auditing. Bulk updates skip all of that. And if all you need is to set a foreign key, `getReferenceById(id)` hands you a proxy without any SELECT.
:::

## 2. JPQL

### 2.1. What JPQL is

**JPQL** (Jakarta Persistence Query Language) is an **object-oriented** query language: you write against **entity names and Java field names**, not tables and columns. Hibernate translates it to the SQL dialect of your database (MySQL, PostgreSQL...), so the same JPQL runs on many databases.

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
**A bug in the slides' example**: it writes `SELECT u FROM user u` with a lowercase `user`. In JPQL, what follows `FROM` is the **entity name**, which defaults to the class name (`User`) and is case-sensitive. `from user` only works if you declared `@Entity(name = "user")`. Also, `user` is a reserved word in PostgreSQL, so name the table `users`.
:::

:::til[Since Spring 6.1, omitting `@Param` needs the `-parameters` flag]{level=mid}
About `@Param`: one slide example omits `@Param` on an update method. That only works if the code is compiled with the `-parameters` flag (the Spring Boot parent POM turns it on). Since Spring 6.1, Spring no longer reads parameter names from debug info, so without the flag the app fails at runtime. Explicit `@Param` is the safe choice.
:::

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

- `@Modifying` tells Spring Data this isn't a SELECT, so it calls `executeUpdate()`; an `int` return type gives you the number of affected rows.
- **It must run inside a transaction**, otherwise you get `TransactionRequiredException`. Repository methods default to read-only transactions, so put `@Transactional` on the method or call it from a transactional service.

What the slides don't say but regularly causes bugs:

:::pitfall[Bulk `@Modifying` queries bypass the persistence context, `@Version` and callbacks]{level=senior}
- **Bulk queries go straight to the database and bypass the persistence context.** Entities already loaded keep their stale values. `clearAutomatically = true` clears the context afterwards so the next read sees fresh data; `flushAutomatically = true` flushes pending changes first so they aren't lost.
- **They bypass `@Version`**: a bulk update doesn't bump the version (unless you write `set u.version = u.version + 1` yourself), so optimistic locking can't protect you.
- **They bypass cascades and lifecycle callbacks** (`@PreUpdate`, `@PreRemove`, Envers auditing). Bulk-deleting a parent doesn't delete its children; the FK constraint will complain.
- **They bypass the per-entity second-level cache** (Hibernate invalidates the whole cache region for that entity).
:::

### 2.3. Limits of JPQL

- It doesn't cover all of SQL: window functions, recursive CTEs, `ON CONFLICT`/`ON DUPLICATE KEY`, vendor hints, special types like JSON, full-text search. (Hibernate 6 added a lot through HQL: CTEs, window functions, set operations, but that's HQL, not standard JPQL.)
- **It depends on how entities are mapped**: queries follow mapped associations; for unmapped ones you need explicit joins on a condition.
- **Harder to optimise**: you don't control the generated SQL directly, so you have to log it before you can tune it.

:::til[JPQL isn't slow because of translation: query plans are cached]{level=mid}
The slides say JPQL is "slower than native queries because it has to be translated to SQL". That's **not really accurate**: translation happens once and the result is kept in Hibernate's *query plan cache*, so the cost is negligible. The real performance differences come from **the SQL that gets generated** (unnecessary joins, extra columns, no vendor-specific features) and from the fact that **JPQL results are managed entities** (snapshots, dirty checking), not from the translation step.
:::

## 3. Native queries

### 3.1. What a native query is

A native query is **plain SQL** for your specific database, executed as written. You can use anything the database supports: SELECT, INSERT, UPDATE, DELETE, upserts, CTEs, window functions, hints.

```java
@Query(value = """
        select * from users
        where username = :username and status = :status
        """, nativeQuery = true)
Optional<User> findActiveNative(@Param("username") String username,
                                @Param("status") String status);

@Modifying
@Transactional
@Query(value = "update users set status = :status where username = :username", nativeQuery = true)
int updateStatusNative(@Param("username") String username, @Param("status") String status);

@Modifying
@Transactional
@Query(value = """
        insert into course_views (course_id, view_date, views)
        values (:courseId, current_date, 1)
        on duplicate key update views = views + 1
        """, nativeQuery = true)
void incrementViews(@Param("courseId") Long courseId); // MySQL-specific upsert

@Modifying
@Transactional
@Query(value = "delete from users where status = :status and updated_date < :before", nativeQuery = true)
int deleteInactiveBefore(@Param("status") String status, @Param("before") LocalDateTime before);
```

(The slides' native delete example has only the SQL, with no method declaration, and mixes the table names `user` and `users`. `deleteInactiveBefore` above is the complete version: `@Modifying` + `@Transactional`, `@Param` on each parameter, returning the number of deleted rows; everything uses `users`.)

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

### 3.2. Limits of native queries

- **Database lock-in**: moving from MySQL to PostgreSQL means rewriting (`on duplicate key` becomes `on conflict`).
- **Lost abstraction**: you need to know table and column names; renaming an entity field won't break the query at compile time.
- **Harder maintenance**: SQL strings aren't checked at build time and only fail at runtime, so you need integration tests (Testcontainers with your production database).
- Paging a native query needs an explicit `countQuery`.
- A native query that returns entities still puts them in the persistence context; one that returns projections doesn't.

### 3.3. Never concatenate SQL

Both JPQL and native queries must use **bind parameters** (`:name`, `?1`). Concatenating user input into a query is **SQL injection**:

```java
// WRONG: username = "x' or '1'='1" returns every user
em.createNativeQuery("select * from users where username = '" + username + "'");

// RIGHT
em.createNativeQuery("select * from users where username = :u", User.class)
  .setParameter("u", username);
```

Bind parameters can't stand in for column names or sort direction. For dynamic sorting, map from a **whitelist** of allowed values, or use Spring Data's `Sort` (which checks that the property exists).

### 3.4. Which one to use

:::tradeoff[Derived query vs JPQL vs native query vs Specification]{level=mid}
| | Derived query | JPQL `@Query` | Native `@Query` | Specification / Criteria |
| --- | --- | --- | --- | --- |
| Simple lookups | Best | Fine | Overkill | Overkill |
| Joins, group by | Very limited | Good | Good | Possible but verbose |
| Dynamic conditions | No | Poor | Poor | Best |
| Vendor features | No | Limited | Full | No |
| Checked at startup | Yes | Yes (Hibernate parses on boot) | No | Yes (type-safe with the metamodel) |
| Database lock-in | No | No | Yes | No |

My rule of thumb: derived queries for lookups with one or two conditions; JPQL for fixed queries with joins/aggregates; Specifications for multi-filter search screens; native SQL for reports, upserts and vendor-specific tuning; and for truly complex reporting, consider jOOQ or `JdbcClient` (Spring 6.1+).
:::

## 4. Dynamic queries with Specifications

This is the answer to "derived queries don't support dynamic conditions". The repository also extends `JpaSpecificationExecutor`:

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

:::pitfall[`(:p is null or col = :p)` defeats index selection]{level=mid}
A predicate that returns `null` is ignored, so only filters with values end up in the WHERE clause. A popular shortcut you should avoid is JPQL like `where (:status is null or c.status = :status)`: quick to write, but the database struggles to pick a good index for every combination. (`Specification.allOf` has existed since Spring Data JPA 3.0; older versions use `Specification.where(a).and(b)`.) Also note that `like '%keyword%'` can't use a B-tree index; real search belongs in a full-text index or Elasticsearch.
:::

## 5. @Transactional: how it works and where it breaks

### 5.1. The mechanism

`@Transactional` works through an **AOP proxy**. Spring wraps your bean in a proxy; when outside code calls a method, the proxy starts a transaction (borrows a connection from the pool, `setAutoCommit(false)`, binds it to the thread via a `ThreadLocal`), calls the real method, then commits or rolls back.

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

**2. Non-public or final methods.** A proxy can't intercept `private` methods. Since Spring 6, `protected` and package-private methods are supported with class-based (CGLIB) proxies, but `final` and `static` methods never are.

:::pitfall[Checked exceptions don't trigger rollback by default]{level=mid}
**Checked exceptions don't roll back.** By default Spring rolls back only on `RuntimeException` and `Error`. Throw an `IOException` or a custom checked exception and the transaction **still commits**. Use `@Transactional(rollbackFor = Exception.class)` or unchecked exceptions.
:::

:::pitfall[Swallowing an inner transactional exception causes `UnexpectedRollbackException`]{level=senior}
**Swallowed exceptions and `UnexpectedRollbackException`.**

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

The inner method joins the same transaction; when it throws through its proxy, Spring marks the whole transaction *rollback-only*. Catching the exception outside doesn't clear that mark. If the loyalty step really should be independent, give it `REQUIRES_NEW`, or better, do it asynchronously via an event or the outbox pattern.
:::

:::til[`readOnly = true` changes Hibernate's flush mode, it isn't just a hint]{level=senior}
**`readOnly = true` is more than a hint.** With Hibernate, Spring sets the flush mode to `MANUAL` and marks the session read-only: no snapshots, no dirty checking, less memory and CPU. With the MySQL driver it also sends `SET SESSION TRANSACTION READ ONLY`. A routing datasource can use it to send queries to a replica. But it does **not** stop you from running a `@Modifying` query inside (whether that fails depends on the database), so don't treat it as a security mechanism.
:::

**6. Propagation.**

| Propagation | Behaviour |
| --- | --- |
| `REQUIRED` (default) | Join the current transaction, or start one if there's none |
| `REQUIRES_NEW` | Always start a new one, suspending the outer transaction |
| `NESTED` | A savepoint inside the current transaction (JDBC DataSourceTransactionManager only) |
| `SUPPORTS` | Join if there is one, otherwise run without |
| `MANDATORY` | Requires an existing transaction, throws otherwise |
| `NOT_SUPPORTED` | Suspend the current transaction and run without |
| `NEVER` | Throw if a transaction exists |

:::pitfall[`REQUIRES_NEW` can deadlock the connection pool]{level=senior}
The `REQUIRES_NEW` trap: the outer transaction **keeps its connection** while the new one borrows a second. Under heavy load, every thread holds one connection and waits for another, the pool runs dry and the system hangs (a connection-pool deadlock). Use it sparingly and size the pool accordingly.
:::

:::pitfall[Slow calls inside `@Transactional` hold connections and locks]{level=senior}
**Transactions that run too long.** Making an HTTP call to another service, sending an email or uploading a file *inside* `@Transactional` holds a database connection (and possibly row locks) the whole time. Do slow work outside the transaction, or use `@TransactionalEventListener(phase = AFTER_COMMIT)` to run it after commit.
:::

**8. `@Transactional` on controllers or repositories.** Put it on the service layer, where a business unit of work is defined. Spring Data repositories already wrap each method in its own transaction; several repository calls with no service-level transaction means each commits separately and you lose atomicity.

## 6. Locking: optimistic and pessimistic

The scenario: a course has one seat left and two students hit "enrol" at the same moment. Both read `seats_left = 1`, both write `seats_left = 0`, and the course ends up with 101 students. That's a **lost update**.

### 6.1. Optimistic locking

Assumes conflicts are rare. Nothing is locked on read; on write, you check that nobody changed the row in the meantime.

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

Spring wraps it as `ObjectOptimisticLockingFailureException`. Handle it by returning `409 Conflict` to the client, or by **retrying** the whole transaction (re-reading fresh data):

```java
@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3,
           backoff = @Backoff(delay = 50, multiplier = 2))
@Transactional
public void enroll(long courseId, long studentId) { ... }
```

(Proxy order matters: the retry must wrap the transaction from **outside**, so each attempt is a fresh transaction. Spring Retry's advice is ordered ahead of the transaction advice by default, so this works; splitting them into two beans is the bulletproof option.)

`@Version` is also the right way to do optimistic concurrency over HTTP: expose the version as an `ETag`, have the client send it back with `If-Match`, and return `412` on a mismatch (see [REST API design](/en/posts/thiet-ke-rest-api-spring-boot)).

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
- For job queues, `FOR UPDATE SKIP LOCKED` lets several workers grab different jobs without waiting on each other (in Hibernate: lock timeout `-2`).

### 6.3. Option three: let the database do it atomically

Often you don't need read-then-write at all, just one conditional UPDATE:

```java
@Modifying
@Transactional
@Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
int takeSeat(@Param("id") Long id); // 0 means the course is full
```

One statement, a row lock held for a very short time, no lost update. The trade-off is that it bypasses `@Version` and the persistence context, as discussed in section 2.2.

### 6.4. Comparison

:::tradeoff[Optimistic vs pessimistic locking vs conditional UPDATE]{level=senior}
| | Optimistic (`@Version`) | Pessimistic (`FOR UPDATE`) | Conditional UPDATE |
| --- | --- | --- | --- |
| Good fit | Rare conflicts, read-heavy | Frequent conflicts, "hot" resources | Simple single-row operations |
| Cost without conflict | Nearly zero | Locks held, others wait | Low |
| On conflict | Exception, retry | Wait (possible timeout, deadlock) | 0 rows affected |
| Across requests (a user edits a form for 5 minutes) | Yes (version travels with the DTO/ETag) | No (you can't hold a lock across requests) | Not applicable |
| Risks | Retry storms under load | Deadlocks, connection starvation | Skips entity logic |
:::

Application-level locking also interacts with the database's **isolation level** (InnoDB defaults to `REPEATABLE READ`, PostgreSQL to `READ COMMITTED`). More on that in [Database](/en/posts/database).

## 7. Open Session in View (OSIV)

Spring Boot defaults to `spring.jpa.open-in-view=true` and logs a warning at startup. When it's on, an interceptor keeps the `EntityManager` open from the start of the request until the response is written, so lazy loading "works" in controllers and while Jackson serializes.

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
Why you should **turn off** open-session-in-view (Spring Boot defaults to `spring.jpa.open-in-view=true`):

- **It holds a database connection longer than necessary**: from the first database access until the end of the request, including rendering and calls to other services. Under load, the pool drains fast.
- **It hides N+1**: lazy loading in the view layer runs silently, one query at a time, each in auto-commit mode outside any transaction.
- **It blurs layer boundaries**: controllers and serializers quietly hit the database.

Turn it off with `spring.jpa.open-in-view=false`. Code that relied on it will start throwing `LazyInitializationException`, and that's a good thing: it points at exactly the places that need a fetch join, entity graph or DTO projection in the service.
:::

## Exercises

### Finish the pet project

**Task (paraphrased):** complete the e-learning pet project: every API you designed must work against real data, using JPQL/native queries wherever derived queries aren't enough. The overall brief and feature list are in [Hands-on pet project](/en/posts/pet-project-thuc-hanh).

I split it into four concrete tasks, each using one technique from this post.

**1. A course search screen with many filters** → Specifications + paging (section 4), plus `@EntityGraph` to load the teacher in the same query:

```java
public interface CourseRepository extends JpaRepository<Course, Long>, JpaSpecificationExecutor<Course> {
    @Override
    @EntityGraph(attributePaths = "teacher")
    Page<Course> findAll(Specification<Course> spec, Pageable pageable);
}
```

**2. Student counts per course for a given teacher** → JPQL with group by and a DTO projection:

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

**3. Enrolment with limited seats that's safe under concurrency** → conditional UPDATE + unique constraint:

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

**4. Archive expired courses in bulk** → a bulk update with `@Modifying`, triggered by a cron job (see [Cron jobs](/en/posts/cron-job)):

```java
@Modifying(clearAutomatically = true)
@Transactional
@Query("update Course c set c.status = :archived where c.status = :published and c.endDate < :today")
int archiveExpired(@Param("archived") CourseStatus archived,
                   @Param("published") CourseStatus published,
                   @Param("today") LocalDate today);
```

Verification: integration tests with Testcontainers MySQL, including one that fires 20 concurrent enrolment requests at a course with 5 seats and asserts that exactly 5 enrolments are created.

## Interview questions

### Junior

:::interview[How does JPQL differ from SQL?]{level=junior}
JPQL is written against entities and Java fields, and Hibernate translates it to your database's SQL, so it's database-agnostic. SQL (a native query) is written against tables and columns and runs as-is: it can use every database feature but ties you to that database.
:::

:::interview[What is @Modifying for?]{level=junior}
It marks a `@Query` as an UPDATE/DELETE (or INSERT for native queries) so Spring Data calls `executeUpdate()` instead of expecting results. It must run inside a transaction and returns the number of affected rows.
:::

:::interview[When do derived queries stop being a good fit?]{level=junior}
When method names get too long, when you need group by/having/subqueries/aggregates, or when filters are dynamic. At that point switch to `@Query` (JPQL or native) or Specifications.
:::

### Mid

:::interview[What side effects does a @Modifying bulk update have?]{level=mid}
It goes straight to the database, so the persistence context doesn't know: loaded entities keep stale values (use `clearAutomatically`) and unflushed changes can be overwritten (use `flushAutomatically`). It also bypasses `@Version`, cascades, lifecycle callbacks and auditing.
:::

:::interview[Why doesn't @Transactional work when a method calls another method in the same class?]{level=mid}
Transactions are applied by the proxy wrapping the bean. `this.method()` calls the real object directly, skipping the proxy, so the annotation is ignored. Fix it by moving the method to another bean or using `TransactionTemplate`.
:::

:::interview[Does a transaction roll back on a checked exception?]{level=mid}
Not by default: Spring rolls back only on `RuntimeException` and `Error`. Declare `rollbackFor` to roll back on checked exceptions. Also, if the exception is caught and swallowed inside the method, the proxy never sees it and the transaction commits.
:::

:::interview[How do optimistic and pessimistic locking differ?]{level=mid}
Optimistic locking takes no lock on read and uses a `@Version` column to detect conflicts at write time (`WHERE version = ?`); a conflict throws and you retry. Pessimistic locking locks the row on read with `SELECT ... FOR UPDATE` and other transactions wait. Optimistic suits rare conflicts and flows spanning several requests; pessimistic suits highly contended resources in short transactions.
:::

### Senior

:::interview[What is open-session-in-view and why turn it off?]{level=senior}
OSIV keeps the EntityManager open for the whole request so lazy loading works in controllers and during serialization. It holds database connections longer than needed (pool exhaustion under load), hides N+1 and lets the view layer hit the database outside a transaction. Turn it off with `spring.jpa.open-in-view=false`, fetch what you need in the service and return DTOs.
:::

:::interview[Explain UnexpectedRollbackException.]{level=senior}
An inner method with REQUIRED propagation joins the same transaction and throws a RuntimeException through its proxy, so Spring marks the transaction rollback-only. The outer method catches the exception and carries on; at commit Spring sees the rollback-only flag, rolls back and throws `UnexpectedRollbackException`. If the inner work should fail independently, use `REQUIRES_NEW` (accepting the extra connection) or move it to asynchronous processing.
:::

:::interview[What's the risk of REQUIRES_NEW under heavy load?]{level=senior}
The outer transaction is suspended but keeps its connection, and the new transaction needs a second one. If every pooled thread is in that state, nobody can get a second connection and the system hangs until timeouts fire. Mitigate by limiting REQUIRES_NEW, sizing the pool above the number of threads that can nest transactions, or redesigning to avoid nesting.
:::

:::interview[How would you design a "limited seats" booking feature that's correct under concurrency?]{level=senior}
It depends on contention. The simplest and fastest is a conditional UPDATE `set seats = seats - 1 where id = ? and seats > 0`, checking the affected row count. If you need rich entity logic, use `@Version` + retry for low contention, or `SELECT ... FOR UPDATE` with a lock timeout for high contention. Always back it with a unique constraint to block duplicate bookings. For a massive flash sale, move the counter to Redis (`DECR`) or a queue and write to the database asynchronously.
:::

## Useful phrases for interviews

- "Derived queries are fine for simple lookups, but for dynamic filters I compose Specifications."
- "A bulk update bypasses the persistence context, so I clear it afterwards to avoid reading stale entities."
- "The annotation was ignored because of self-invocation; the call never went through the proxy."
- "I keep transactions short and push slow side effects to an after-commit listener."
- "For low contention I'd go with optimistic locking and a bounded retry; for a hot row, a pessimistic lock with a timeout."
- "The simplest correct solution here is a conditional UPDATE and checking the affected row count."
- "We turned off open-in-view because it was holding connections for the entire request."

## Summary

- Derived queries for simple lookups; JPQL `@Query` for fixed queries with joins/aggregates; native SQL for vendor features; Specifications for dynamic filters.
- `@Modifying` for bulk update/delete: needs a transaction and bypasses the persistence context, `@Version`, cascades and callbacks.
- `@Transactional` is a proxy: watch out for self-invocation, checked exceptions, rollback-only, `REQUIRES_NEW` and long transactions.
- Prevent lost updates with `@Version`, `FOR UPDATE` or a conditional UPDATE, depending on contention.
- Turn off open-session-in-view and fetch data deliberately in the service.

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
