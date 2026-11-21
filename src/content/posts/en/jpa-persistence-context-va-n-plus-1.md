---
title: "ORM and JPA: the persistence context, dirty checking and N+1"
description: "The persistence context and first-level cache, the four entity states, persist vs merge, dirty checking and flushing, lazy vs eager loading, the N+1 problem and four ways to fix it: fetch joins, entity graphs, batch fetching and DTO projections."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [persistence-context, entity-lifecycle, dirty-checking, lazy-loading, n-plus-1]
---

> **ORM and JPA** series: [1. Entities and repositories](/en/posts/orm-va-jpa) · [2. Entity relationships](/en/posts/jpa-quan-he-va-persistence-context) · [3. The E-Learning schema, DTOs, JSON](/en/posts/jpa-anh-xa-e-learning-va-json) · **4. Persistence context and N+1** · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

Once entities point at each other ([part 2](/en/posts/jpa-quan-he-va-persistence-context), [part 3](/en/posts/jpa-anh-xa-e-learning-va-json)), Hibernate does a lot behind your back: a changed field becomes an UPDATE without `save`, an endpoint listing 50 courses fires 51 SQL statements, and `LazyInitializationException` shows up out of nowhere. After this post you can explain the persistence context, dirty checking and flushing, and you can detect and fix N+1. Read [part 1](/en/posts/orm-va-jpa) (entities, repositories) and [part 2](/en/posts/jpa-quan-he-va-persistence-context) (entity relationships) first.

:::summary
- The persistence context is a first-level cache tied to one transaction: one database row maps to exactly one Java object.
- Four states: transient, managed, detached, removed. `merge` returns a **new** managed instance; the argument stays detached.
- Dirty checking: change a managed entity and an UPDATE happens on flush, no `save` needed. A flush is not a commit.
- Make every association LAZY and fetch deliberately per use case. EAGER is a static decision every screen pays for.
- N+1: one query loads N parents, then N lazy queries load the association. Fix it with a fetch join, `@EntityGraph`, batch fetching or a DTO projection.
- Trap #1: a collection `join fetch` with `Pageable` pages in memory; on a large table that's an OOM.

**Picture it:** the persistence context is a librarian's desk. Files already checked out stay on the desk (no second trip to the archive), the librarian notes every edit, and only at the end of the day (commit) are the changes filed back.
:::

::::sheet
### The persistence context
Memory tied to one `EntityManager`; in Spring it lives for **one transaction** by default. It is a map `(entity type, id) → object`.

- **First-level cache**: `findById(1)` twice runs one SQL
- **Identity**: one DB row maps to exactly one object
- Tracks changes to UPDATE automatically on flush
- When the transaction ends, entities become detached

### The four entity states
Only **managed** entities are tracked. `merge` **copies** into a managed instance and returns it; the object you passed in stays detached.

```mermaid
flowchart TD
  T["Transient: new Course()"] -->|"persist()"| M["Managed"]
  M -->|"remove()"| R["Removed: DELETE on flush"]
  M -->|"context closed"| D["Detached"]
  D -->|"merge() returns a new one"| M
```

### Dirty checking and flush
Hibernate keeps a **snapshot** at load time; on flush, every field that differs produces an UPDATE. **Flush is not commit**: flush sends SQL, commit makes it durable.

```java
@Transactional
public void rename(long id, String title) {
  Course c = repo.findById(id).orElseThrow();
  c.rename(title);
  // no save() needed: c is managed,
  // the UPDATE runs on flush before commit
}
```

### What N+1 is
Keep every relation **LAZY** and fetch deliberately per use case. N+1 is the price of touching a lazy relation in a loop: 50 courses become **51 queries**.

```mermaid
sequenceDiagram
  participant A as Service
  participant D as Database
  A->>D: SELECT * FROM courses (1 query)
  loop each course
    A->>D: SELECT teacher WHERE id=? (N queries)
  end
```

### Four ways to fix N+1
Fetch the relation **in batches** or **in the same SQL**. Detect it with SQL logs or a test that counts queries.

| Fix | Queries | Note |
| --- | --- | --- |
| `join fetch` | 1 | Collection + paging: pages in RAM |
| `@EntityGraph` | 1 | No JPQL needed |
| Batch size 50 | 1 + N/50 | Safe with paging |
| DTO projection | 1 | Lightest, read-only |

### Remember
- Calling `save()` on a managed entity is redundant.
- Tweaking a managed entity to format a response changes the DB.
- Big jobs: `flush()` + `clear()` after each chunk.
- Read-only: `@Transactional(readOnly = true)` skips dirty checking.
### Interview points
- persist vs merge? → persist makes that object managed; merge returns a new managed copy.
- Fixing `LazyInitializationException`? → Fetch enough in the service; not EAGER or open-in-view.
- Detecting and fixing N+1? → Count queries; fetch join, entity graph, batching, DTOs.
### Common mistakes
- `join fetch` a collection with `Pageable`: loads everything, pages in RAM, OOM.
- Editing the old object after `merge`; the change is never saved.
- Leaving `@ManyToOne` at its EAGER default: JPQL adds a query per row.
::::

::::lab
**Task:** Write `GET /accounts/{id}/transfers` for MiniWallet (Phase 1, `wallet-service`): each row carries the sender's and the receiver's name; count SQL statements to see N+1, then fix it.

**Write yourself:** `TransferHistoryService` (four ways to read), the queries in `TransferRepository`, the SQL-counting test · **Agent may help with:** two read-only `@ManyToOne(fetch = LAZY)` `sender`/`receiver` on `Transfer`, test data.

1. Insert data: An sends 10 transfers to 10 different accounts; turn on `hibernate.generate_statistics` in the test.
2. Write the naive `@Transactional(readOnly = true)` version: a derived query, then read `getSender().getOwner()`; print `getPrepareStatementCount()`.
3. Fix it three ways, `join fetch`, `@EntityGraph`, a `select new …` DTO projection; print the statement count for each.
4. Inside one transaction call `em.find(Account.class, 1L)` twice, compare with `==` and count statements.
5. Return entities out of the service and read `getReceiver().getOwner()` outside, with the starter's `open-in-view: false`.

### What you should see
```text
naive        rows=10 statements=12  first=TransferRow[transferId=10, from=An, to=User11, amount=10.00]
join fetch   rows=10 statements=1  first=TransferRow[transferId=10, from=An, to=User11, amount=10.00]
entity graph rows=10 statements=1  first=TransferRow[transferId=10, from=An, to=User11, amount=10.00]
projection   rows=10 statements=1  first=TransferRow[transferId=10, from=An, to=User11, amount=10.00]
same tx: find(1) == find(1) -> true, statements=1
```

### Break it
Step 5 throws `org.hibernate.LazyInitializationException: Could not initialize proxy [miniwallet.service.domain.Account#11] - no session`. Don't fix it by turning `open-in-view` back on: the error goes away but the N+1 stays, it just runs in the controller.

### Questions the agent asks you
- 10 rows with two names each: why does the naive version run 12 statements and not 21?
- What does Hibernate do with `join fetch` on a collection plus a `Limit`?
- When do you choose a DTO projection over `@EntityGraph`?
::::

## 1. The persistence context and entity lifecycle

**Key idea:** the persistence context is where Hibernate keeps the entities it manages during a transaction. Any change to a managed entity is written to the database automatically on flush.

The slides don't cover this, but senior interviews often do. The examples use the `Course`, `Teacher` and `Tag` entities from [part 2](/en/posts/jpa-quan-he-va-persistence-context).

### 1.1. What the persistence context is

The **persistence context** is a memory area tied to an `EntityManager` (a `Session` in Hibernate terms), essentially a map from `(entity type, id)` to object. In Spring, by default it lives as long as **one transaction**. It guarantees two things:

- **First-level cache**: calling `findById(1)` twice in the same transaction runs one SQL statement; the second call is served from the context.
- **Identity**: within one context, a database row maps to exactly **one** object, so `em.find(Course.class, 1) == em.find(Course.class, 1)` is `true`.

### 1.2. The four entity states

```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Removed --> Managed: persist()
  Managed --> Detached: transaction ends / clear() / detach()
  Detached --> Managed: merge() (returns a new managed copy)
  Removed --> [*]: flush + commit (DELETE)
  [*] --> Managed: find() / query
```

::::deep[The four states: does it have an id, is it tracked]
| State | Has an id? | Tracked by the context? | Notes |
| --- | --- | --- | --- |
| **Transient (new)** | Usually not | No | A plain Java object, unrelated to the database |
| **Managed (persistent)** | Yes | Yes | Every change is written automatically on flush |
| **Detached** | Yes | No | The context is closed; changing it does nothing |
| **Removed** | Yes | Yes, scheduled for deletion | The DELETE runs on flush |
::::

- `persist(entity)`: makes *that very object* managed.
- `merge(entity)`: **copies** the state of the (usually detached) object onto a managed instance (loading it if needed) and **returns that instance**. The argument stays detached. A common bug: keep modifying the original object after merging.

:::pitfall[`save()` with an assigned id always runs `merge` and an extra SELECT]{level=senior}
Spring Data's `save()` calls `persist` if the entity is "new" (null id, or null `@Version`), otherwise `merge`. If you **assign ids yourself** (say, UUIDs generated in the app), `save` always goes down the `merge` path and fires an extra SELECT before every INSERT. Fix: implement `Persistable<ID>` or add a `@Version` field.
:::

### 1.3. Dirty checking and flushing

When an entity is loaded, Hibernate keeps a **snapshot** (a copy of its initial state). On **flush**, it compares each field with the snapshot and issues an UPDATE for anything that changed. That's **dirty checking**.

```java
@Transactional
public void rename(long courseId, String newTitle) {
    Course course = courseRepository.findById(courseId).orElseThrow();
    course.rename(newTitle);
    // No save() needed: course is managed, so on commit Hibernate flushes
    // and issues UPDATE courses SET title=? ... on its own
}
```

**Flush is not commit.** A flush sends SQL to the database but stays inside the current transaction; only the commit makes it durable and visible to others. A rollback after a flush still undoes everything.

- Calling `save()` on a managed entity is redundant (harmless, but misleading).
- Accidentally changing a field on a managed entity (say, to "format" it for the response) is a **real database change**. One more reason to map to DTOs early.

::::deep[When flushes happen, updating every column, and the cost for big jobs]
With the default `FlushMode.AUTO`, a flush happens:

1. Before the transaction commits.
2. Before running a query that could be affected by pending changes (so the query sees them).
3. When you call `flush()` or `saveAndFlush()` explicitly.

The exception: with `GenerationType.IDENTITY`, `persist` must INSERT immediately to get the id, without waiting for a flush, so Hibernate also can't group those INSERTs into a JDBC batch. [The common errors post](/en/posts/loi-thuong-gap-spring-boot-va-cach-debug) shows a unique-constraint error thrown by `save()` rather than `flush()`.

:::til[Hibernate updates every column by default; `@DynamicUpdate` writes only changed ones]{level=mid}
By default Hibernate updates **all columns** of a changed entity, not just the changed ones, so it can reuse a prepared statement. `@DynamicUpdate` writes only the changed columns, which helps on wide tables.
:::

Loading 10,000 entities in one transaction means 10,000 snapshots on the heap and a flush that compares 10,000 objects. For big jobs, work in chunks with `flush()` + `clear()` after each chunk, or use `@Transactional(readOnly = true)` when only reading (Hibernate then skips snapshots and dirty checking).
::::

## 2. Lazy, eager and the N+1 problem

**Key idea:** keep associations LAZY and fetch exactly what each use case needs. N+1 is the price of touching lazy associations in a loop; fix it by loading the association in batches or in the same SQL statement.

### 2.1. Lazy vs eager

- **EAGER**: loading the entity loads the association too (via a JOIN or an extra query).
- **LAZY**: the association is replaced by a **proxy** (a stand-in object, for `@ManyToOne`) or a **wrapper collection** (`PersistentBag`, `PersistentSet` for `@OneToMany`). Hibernate runs the query only when you access the data.

:::tradeoff[LAZY vs EAGER for entity associations]{level=mid}
Go LAZY everywhere, including `@ManyToOne`/`@OneToOne` (which default to EAGER). EAGER is a **static** decision applied to **every** use case: screens that need the teacher pay for it, and so do screens that don't. With JPQL, EAGER associations aren't joined; they're loaded with a separate query per row, which is N+1 in disguise. LAZY plus deliberate, per-use-case fetching keeps you in control.
:::

**`LazyInitializationException`**: you touched a lazy association after the persistence context closed, e.g. Jackson serializing `course.getTeacher().getName()` in the controller. The right fix is to fetch what you need inside the service (fetch join, entity graph, DTO projection), **not** to switch to EAGER or enable `open-in-view` (see [part 5 of the series](/en/posts/orm-va-jpa-phan-2)).

This bug often slips past tests: `@Transactional` on a test keeps the session open until the test ends, so lazy loading still works there while production throws; see [the Spring Boot testing post](/en/posts/test-spring-boot-slice-va-testcontainers).

### 2.2. What N+1 is

```java
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()                 // 1 query: SELECT * FROM courses
            .map(c -> new CourseSummary(c.getTitle(),
                                        c.getTeacher().getName())) // N queries: SELECT * FROM teacher WHERE id=?
            .toList();
}
```

Each course triggers one more query for its teacher: **N+1** queries, so 50 rows means 51 database round trips. It's fast on localhost so nobody notices; in production, with network latency and concurrent traffic, it falls over.

How to catch it: log SQL in development, turn on `hibernate.generate_statistics=true`, write tests that assert the statement count (*datasource-proxy* or *Hypersistence Utils* make that easy).

### 2.3. How to fix it

**1. Fetch join in JPQL**: load the association in the same SQL statement with a JOIN.

```java
@Query("select c from Course c join fetch c.teacher where c.status = :status")
List<Course> findWithTeacherByStatus(@Param("status") CourseStatus status);
```

**2. `@EntityGraph`**: declare which associations to fetch without writing JPQL; works with derived queries.

```java
@EntityGraph(attributePaths = {"teacher", "tags"})
List<Course> findByStatus(CourseStatus status);
```

**3. Batch fetching**: still lazy, but many ids are grouped into one `WHERE id IN (...)`. N+1 becomes 1 + ceil(N/batch). Worth enabling by default as a safety net, or put `@BatchSize(size = 50)` on specific collections/entities.

```yaml
spring.jpa.properties.hibernate.default_batch_fetch_size: 50
```

**4. DTO projection**: select only the columns you need, with no entities and no dirty checking. The fastest option for read-only screens.

```java
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t
       where c.status = :status
       """)
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);
```

:::tradeoff[Fixing N+1: fetch join vs `@EntityGraph` vs batch size vs DTO projection]{level=mid}
| Approach | Queries | Pros | Cons |
| --- | --- | --- | --- |
| Fetch join | 1 | Precise control | Collection fetch + paging pages in memory; can't fetch two `List`s at once |
| `@EntityGraph` | 1 | No JPQL needed | Same limits as fetch join |
| Batch size | 1 + N/size | Configure once, safe with paging | Still more than one query |
| DTO projection | 1 | Lightest, exactly the columns needed | Can't modify entities, you write the query |
:::

:::pitfall[A collection `join fetch` with `Pageable` pages in memory]{level=senior}
Hibernate can't apply `LIMIT` (each teacher is multiplied into several rows), so it loads everything and pages in memory, logging warning `HHH90003004`. On a large table that's an OOM (out of heap memory). Instead, query a page of ids first, then fetch-join by those ids; or rely on batch fetching (`@BatchSize`). [The cart and checkout post](/en/posts/gio-hang-va-dat-hang-spring) hits this exact warning on the admin orders page.
:::

::::deep[Two more fetch-join gotchas with collections]
- **`MultipleBagFetchException`**: fetch-joining two `List` collections in one query. Switching to `Set` silences the error but produces a **Cartesian product** (10 tags × 100 enrolments = 1,000 rows for one course). Fetch each collection in its own query.

:::til[Hibernate 6 de-duplicates fetch-join results]{level=mid}
In Hibernate 6, collection `join fetch` results are de-duplicated automatically; you no longer need `DISTINCT` as in Hibernate 5.
:::
::::

## Exercises

### Exercise 6 (extra practice, not in the slides): count and fix the N+1 in the course list API

**Task:** `GET /courses` returns each course's name with its teacher's username. Write a test proving the current code has an N+1, then fix it so the number of SQL statements doesn't grow with the number of courses.

::::deep[Solution to Exercise 6: a query-count test and measurements on Hibernate 6.6]
Turn on Hibernate statistics (`spring.jpa.properties.hibernate.generate_statistics=true`) and count prepared statements:

```java
@SpringBootTest
@Transactional
class CourseListQueryCountTest {
    @Autowired CourseRepository courseRepository;
    @Autowired EntityManagerFactory emf;

    @Test
    void listing_courses_uses_a_constant_number_of_queries() {
        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.clear();

        courseRepository.findAllWithTeacher()          // the fixed query
                .forEach(c -> c.getTeacher().getUsername());

        assertThat(stats.getPrepareStatementCount()).isEqualTo(1);
    }
}
```

```java
public interface CourseRepository extends JpaRepository<Course, Long> {
    @Query("select c from Course c join fetch c.teacher")
    List<Course> findAllWithTeacher();
}
```

I ran the same mapping on Hibernate 6.6 + H2 with 50 courses, each with its own teacher:

| How the data is loaded | SQL statements |
| --- | --- |
| `from Course`, then `getTeacher().getUsername()` in a loop | 51 |
| Same, with `default_batch_fetch_size = 50` | 2 |
| `join fetch c.teacher` | 1 |

The loop touches each course's `teacher` proxy, one `SELECT ... FROM teacher WHERE id = ?` at a time. The fetch join loads both tables in one JOIN; batch fetching stays lazy but groups 50 ids into one `IN (...)` query.

What a senior would add: return a `CourseSummary` (DTO projection) for read-only screens; keep a query-count test on every important list endpoint so the N+1 doesn't sneak back after a refactor; enable `default_batch_fetch_size` project-wide as a safety net.
::::

## Remember

- Can you explain the two guarantees of the persistence context, and how long it lives in Spring?
- Do you know why changing the object after `merge` does nothing, and why `save()` with an assigned id adds a SELECT?
- Can you explain why changing an entity without `save` still produces an UPDATE, and how a flush differs from a commit?
- Can you name the four N+1 fixes and when to pick each?
- Do you know why a collection `join fetch` with `Pageable` is dangerous, and what to do instead?

## Interview questions

### Junior

:::interview[What is JPA's first-level cache?]{level=junior}
**It's the persistence context tied to one `EntityManager`, which in Spring usually lives for one transaction.**

Within that transaction a second `findById(1)` runs no SQL and returns the object already loaded, and one database row always maps to exactly one Java object. It isn't shared across transactions or requests; a cache shared between requests is the second-level cache, a different thing you have to enable explicitly.
:::

:::interview[How is a flush different from a commit?]{level=junior}
**A flush sends pending SQL to the database but stays inside the transaction; a commit ends the transaction and makes the changes durable.**

After a flush, other transactions can't see the changes yet and a rollback still undoes them. Hibernate flushes automatically before commit and before queries that pending changes could affect.
:::

### Mid

:::interview[Name the entity states. How do persist and merge differ?]{level=mid}
**Transient, managed, detached, removed. `persist` makes the object itself managed; `merge` copies it onto a managed instance and returns that.**

Transient is new and not managed; managed lives in the persistence context and its changes are written automatically; detached means the context has closed; removed is scheduled for deletion. After `merge`, the argument stays detached.
:::

:::interview[What is dirty checking? Why does changing an entity produce an UPDATE without calling save?]{level=mid}
**Hibernate compares each managed entity with the snapshot taken at load time and issues UPDATEs for changed ones on flush.**

Flushes run before commit or before a related query, so a managed entity inside a transaction doesn't need `save`. The flip side: modifying an entity just for display also gets persisted.
:::

:::interview[When does LazyInitializationException happen and how do you fix it?]{level=mid}
**When you access a lazy association after the persistence context has closed; fix it by fetching what you need in the service and returning DTOs.**

It usually happens in the controller or while Jackson serializes an entity. Fetch with a fetch join, `@EntityGraph` or a DTO projection inside the service's transaction. Don't "fix" it with EAGER or open-in-view; that hides the problem and causes N+1.
:::

:::interview[Why can an EntityManagerFactory be shared but an EntityManager can't? How is injecting an EntityManager into a singleton safe in Spring?]{level=mid}
**The `EntityManagerFactory` (Hibernate's `SessionFactory`) holds metadata that's immutable after start-up, so it's thread-safe; the `EntityManager` (`Session`) holds a stateful persistence context, so it's one per transaction. Spring injects a proxy that routes every call to the `EntityManager` bound to the thread's current transaction.**

The factory is heavy (reads mappings, builds the metamodel) and is created once per application. The `EntityManager` holds the entity map, dirty-checking snapshots and the queue of unflushed SQL, with no internal synchronisation. Two threads sharing one mix up dirty checking and flush order. `@PersistenceContext` (or constructor injection in Spring Boot) gives you a shared proxy: each call looks up the `EntityManager` of the transaction running on that thread. That's why a singleton repository is safe, as long as you don't keep a hand-made `EntityManager` in a field.
:::

:::interview[What are projections in Spring Data JPA, and why not just load the entity?]{level=mid}
**A projection selects only the columns you need and returns an interface or a DTO/record instead of a managed entity; it's lighter because there's no persistence context, no dirty checking and no lazy loading.**

- Interface projection: declare getters, e.g. `List<OrderSummary> findByStatus(Status s)`. A "closed" interface (getters matching properties) makes the SQL select just those columns; `@Value` with SpEL (an open projection) makes Spring load the whole entity anyway.
- DTO/record: `@Query("select new com.shop.OrderRow(o.id, o.total) from Order o ...")`, or use a record as the return type of a derived query.
- Benefits: fewer columns and less data over the wire, possible Index Only Scans, no lazy proxies so no N+1, no snapshots held in memory. Good for list screens and read APIs; load entities only when you need to change data.
:::

### Senior

:::interview[What is N+1, and how do you detect and fix it?]{level=senior}
**One query loads N parent rows, then each row triggers a lazy query: N+1 round trips. Fix it per use case.**

Detect it with SQL logging, Hibernate statistics or tests that assert the statement count. Fix: fetch join or `@EntityGraph` for to-one associations, batch fetching (`default_batch_fetch_size`) as a safety net, DTO projections for read-only screens. For collections with pagination, query a page of ids first and then fetch by id, to avoid in-memory paging.
:::

:::interview[A JPA batch job processing a million rows runs out of memory and gets slower over time. Why, and what do you do?]{level=senior}
**The persistence context keeps every loaded entity plus its snapshot, so the heap grows linearly and every flush dirty-checks everything.**

Fix:

- Process in chunks (read with keyset pagination), `flush()` + `clear()` after each chunk.
- Enable `hibernate.jdbc.batch_size` with `order_inserts/order_updates`, and use SEQUENCE ids so inserts can batch.
- Use `readOnly` or a `StatelessSession` when you don't need dirty checking, or bulk UPDATEs / plain JDBC for mass operations.
:::

:::interview[How does Hibernate's second-level cache differ from the first-level cache? When do you enable it?]{level=senior}
**The first-level cache is the persistence context: it lives within one transaction and is always on. The second-level cache is shared by every session of a `SessionFactory` and must be enabled and configured; it only suits read-mostly, rarely changed data.**

- It stores the entity's "disassembled" state (column values), not the objects. It needs a provider (JCache with Ehcache, Infinispan...) and entities marked with `@Cache(usage = READ_WRITE)`.
- `findById` can hit the cache; JPQL can't unless you also enable the query cache. The query cache is wiped whenever a related table is written.
- Traps: writes through native SQL or another application aren't seen by the cache, so you read stale data. With several instances, each has its own local cache, so you need a distributed cache or accept staleness within the TTL.

I enable it for reference data (categories, configuration, daily exchange rates), not for orders or balances. For data that must be correct immediately, a service-level cache with an explicit invalidation strategy is easier to control.
:::

## Useful phrases for interviews

- "I default every association to LAZY and decide what to fetch per use case."
- "That endpoint had a classic N+1: one query for the courses and one more per course for the teacher."
- "Because the entity is managed, dirty checking picks up the change on flush, so there's no need to call save."
- "We use a DTO projection for read-only screens; it skips the persistence context entirely."
- "Turning off open-in-view surfaced every place where we were lazily loading outside a transaction."
- "Flush isn't commit: the SQL has been sent, but nobody else sees it until the transaction commits."
- "The second lookup didn't hit the database; it came straight from the first-level cache."
- "We keep a query-count assertion on our list endpoints, so an N+1 fails the build instead of reaching production."

Next up: [ORM and JPA part 5: JPQL, native queries, @Transactional and locking](/en/posts/orm-va-jpa-phan-2) (open-session-in-view is covered there).

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
