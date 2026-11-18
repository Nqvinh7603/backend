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

Once entities point at each other ([part 2](/en/posts/jpa-quan-he-va-persistence-context), [part 3](/en/posts/jpa-anh-xa-e-learning-va-json)), Hibernate starts doing things behind your back that surprise newcomers. Why does changing a field produce an UPDATE even though you never called `save`? Why does an endpoint listing 50 courses fire 51 SQL statements? Where does `LazyInitializationException` come from? Understanding what Hibernate *actually* does here is what separates a junior from a senior.

What's covered: the persistence context and the four entity states, dirty checking and flushing, lazy vs eager loading and the N+1 problem. Read [part 1](/en/posts/orm-va-jpa) (entities, repositories) and [part 2](/en/posts/jpa-quan-he-va-persistence-context) (entity relationships) first. After this, [part 5](/en/posts/orm-va-jpa-phan-2) covers JPQL, native queries, `@Transactional`, locking and open-session-in-view.

## 1. The persistence context and entity lifecycle

The slides don't cover this, but it comes up in almost every senior interview. The examples use the `Course`, `Teacher` and `Tag` entities from [part 2](/en/posts/jpa-quan-he-va-persistence-context).

### 1.1. What the persistence context is

The **persistence context** is a memory area tied to an `EntityManager` (a `Session` in Hibernate terms) that holds the entities currently being managed, essentially a map from `(entity type, id)` to object. In Spring, by default one persistence context lives as long as **one transaction**.

It guarantees two things:

- **First-level cache**: calling `findById(1)` twice in the same transaction runs one SQL statement; the second call is served from the context.
- **Identity**: within one context, a database row corresponds to exactly **one** Java object, so `em.find(Course.class, 1) == em.find(Course.class, 1)` is `true`.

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

| State | Has an id? | Tracked by the context? | Notes |
| --- | --- | --- | --- |
| **Transient (new)** | Usually not | No | A plain Java object, unrelated to the database |
| **Managed (persistent)** | Yes | Yes | Every change is written automatically on flush |
| **Detached** | Yes | No | The context is closed; changing it does nothing |
| **Removed** | Yes | Yes, scheduled for deletion | The DELETE runs on flush |

`persist` vs `merge`:

- `persist(entity)`: makes *that very object* managed.
- `merge(entity)`: **copies** the state of the (usually detached) object onto a managed instance (loading it from the database if needed) and **returns that managed instance**. The argument stays detached. A common bug is to keep modifying the original object after merging.

:::pitfall[`save()` with an assigned id always runs `merge` and an extra SELECT]{level=senior}
Spring Data's `save()` calls `persist` if the entity is "new" (null id, or null `@Version`), otherwise `merge`. Consequence: if you **assign ids yourself** (say, UUIDs generated in the app), `save` always goes down the `merge` path and fires an extra SELECT before every INSERT. Fix it by implementing `Persistable<ID>` or adding a `@Version` field.
:::

### 1.3. Dirty checking and flushing

When an entity is loaded into the context, Hibernate keeps a **snapshot** of its initial state. On **flush**, it compares each field with the snapshot and issues an UPDATE for anything that changed. That's **dirty checking**.

```java
@Transactional
public void rename(long courseId, String newTitle) {
    Course course = courseRepository.findById(courseId).orElseThrow();
    course.rename(newTitle);
    // No save() needed: course is managed, so on commit Hibernate flushes
    // and issues UPDATE courses SET title=? ... on its own
}
```

With the default `FlushMode.AUTO`, a flush happens:

1. Before the transaction commits.
2. Before running a query that could be affected by pending changes (so the query sees them).
3. When you call `flush()` or `saveAndFlush()` explicitly.

Note that **flush is not commit**. A flush sends SQL to the database inside the current transaction; only the commit makes it durable and visible to others. A rollback after a flush still undoes everything.

Consequences worth remembering:

- Calling `save()` on a managed entity is redundant (harmless, but misleading).
- Accidentally changing a field on a managed entity (say, to "format" it for the response) is a **real database change**. One more reason to map to DTOs early.

:::til[Hibernate updates every column by default; `@DynamicUpdate` writes only changed ones]{level=mid}
When dirty checking finds a changed entity, Hibernate by default updates **all columns**, not just the changed ones, so it can reuse a prepared statement. `@DynamicUpdate` writes only the changed columns, which helps on wide tables.
:::

- Loading 10,000 entities in one transaction means 10,000 snapshots on the heap and a flush that compares 10,000 objects. For big jobs, work in chunks with `flush()` + `clear()` after each chunk, or use `@Transactional(readOnly = true)` when only reading (Hibernate then skips snapshots and dirty checking).

## 2. Lazy, eager and the N+1 problem

### 2.1. Lazy vs eager

- **EAGER**: loading the entity loads the association too (via a JOIN or an extra query).
- **LAZY**: the association is replaced by a **proxy** (for `@ManyToOne`) or a **wrapper collection** (`PersistentBag`, `PersistentSet` for `@OneToMany`). Hibernate runs the query only when you actually access the data.

:::tradeoff[LAZY vs EAGER for entity associations]{level=mid}
Why LAZY everywhere (including `@ManyToOne`/`@OneToOne`, which default to EAGER): EAGER is a **static** decision applied to **every** use case. Screens that need the teacher pay for it, and screens that don't pay for it anyway. And with JPQL, EAGER associations aren't joined; they're loaded with a separate query per row, which is N+1 in disguise. LAZY plus deliberate, per-use-case fetching keeps you in control.
:::

**`LazyInitializationException`** is thrown when you touch a lazy association after the persistence context has closed (the entity is detached), typically when an entity is returned to the controller and Jackson serializes `course.getTeacher().getName()`. The right fix is to fetch what you need inside the service (fetch join, entity graph, DTO projection), **not** to switch to EAGER or enable `open-in-view` (see [part 5 of the series](/en/posts/orm-va-jpa-phan-2)).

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

One query loads N courses, then each course triggers another query for its teacher: **N+1** queries in total. For 50 rows that's 51 database round trips. It's fast on localhost so nobody notices; in production, with network latency and concurrent traffic, it falls over.

How to catch it: log SQL in development; turn on `hibernate.generate_statistics=true`; write tests that assert the number of statements (libraries such as *datasource-proxy* or *Hypersistence Utils* make that easy).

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

**3. Batch fetching**: still lazy, but when initialisation happens Hibernate groups many ids into one `WHERE id IN (...)`. N+1 becomes 1 + ceil(N/batch).

```yaml
spring.jpa.properties.hibernate.default_batch_fetch_size: 50
```

Or put `@BatchSize(size = 50)` on specific collections/entities. This is a safety net worth enabling by default.

**4. DTO projection**: select only the columns you need, without loading entities or dirty checking. The fastest option for read-only screens.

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

Fetch-join traps with collections:


:::pitfall[A collection `join fetch` with `Pageable` pages in memory]{level=senior}
**Collection fetch join + `Pageable`**: Hibernate can't apply `LIMIT` (each teacher is multiplied into several rows), so it loads everything and pages in memory, logging warning `HHH90003004`. On a large table that's an OOM. Instead, query a page of ids first, then fetch-join by those ids; or rely on batch fetching.
:::

- **`MultipleBagFetchException`**: fetch-joining two `List` collections in one query. Switching to `Set` silences the error but produces a **Cartesian product** (10 tags × 100 enrolments = 1,000 rows for one course). Fetch each collection in its own query.

:::til[Hibernate 6 de-duplicates fetch-join results]{level=mid}
In Hibernate 6, collection `join fetch` results are de-duplicated automatically; you no longer need `DISTINCT` as in Hibernate 5.
:::

## Exercises

### Exercise 6 (extra practice, not in the slides): count and fix the N+1 in the course list API

**Task:** `GET /courses` returns each course's name with its teacher's username. Write a test proving the current code has an N+1, then fix it so the number of SQL statements doesn't grow with the number of courses.

**Solution.** Turn on Hibernate statistics (`spring.jpa.properties.hibernate.generate_statistics=true`) and count prepared statements:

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

Why: the loop touches each course's `teacher` proxy, one `SELECT ... FROM teacher WHERE id = ?` at a time. The fetch join loads both tables in one JOIN; batch fetching stays lazy but groups 50 ids into one `IN (...)` query.

What a senior would add: return a `CourseSummary` (DTO projection) instead of entities for read-only screens; keep a query-count test on every important list endpoint so the N+1 doesn't sneak back after a refactor; enable `default_batch_fetch_size` project-wide as a safety net.

## Interview questions

### Junior

:::interview[What is JPA's first-level cache?]{level=junior}
It's the persistence context tied to one `EntityManager`, which in Spring usually lives for one transaction. Within that transaction a second `findById(1)` runs no SQL and returns the object already loaded, and one database row always maps to exactly one Java object. It isn't shared across transactions or requests; a cache shared between requests is the second-level cache, a different thing you have to enable explicitly.
:::

:::interview[How is a flush different from a commit?]{level=junior}
A flush sends pending SQL (the INSERTs, UPDATEs and DELETEs produced by dirty checking) to the database, but still inside the current transaction: other transactions can't see it yet, and a rollback still undoes it. A commit ends the transaction and makes the changes durable. Hibernate flushes automatically before commit and before queries that pending changes could affect.
:::

### Mid

:::interview[Name the entity states. How do persist and merge differ?]{level=mid}
Transient (new, not managed), managed (in the persistence context, changes are written automatically), detached (the context has closed), removed (scheduled for deletion). `persist` makes the object itself managed. `merge` copies the object's state onto a managed instance and returns that instance; the argument stays detached.
:::

:::interview[What is dirty checking? Why does changing an entity produce an UPDATE without calling save?]{level=mid}
When an entity is loaded, Hibernate keeps a snapshot. On flush (before commit or before a related query) it compares the entity to the snapshot and issues UPDATEs for changed entities. A managed entity inside a transaction doesn't need `save`. The flip side: modifying an entity just for display also gets persisted.
:::

:::interview[When does LazyInitializationException happen and how do you fix it?]{level=mid}
When you access a lazy association after the persistence context has closed, usually in the controller or while Jackson serializes an entity. Fix it by fetching everything you need inside the service's transaction (fetch join, `@EntityGraph`, DTO projection) and returning DTOs. Don't "fix" it with EAGER or open-in-view; that hides the problem and causes N+1.
:::

### Senior

:::interview[What is N+1, and how do you detect and fix it?]{level=senior}
One query loads N parent rows, then each row triggers a lazy query for an association: N+1 round trips. Detect it with SQL logging, Hibernate statistics or tests that assert the statement count. Fix it per use case: fetch join or `@EntityGraph` for to-one associations, batch fetching (`default_batch_fetch_size`) as a safety net, DTO projections for read-only screens. For collections with pagination, query a page of ids first and then fetch by id, to avoid in-memory paging.
:::

:::interview[A JPA batch job processing a million rows runs out of memory and gets slower over time. Why, and what do you do?]{level=senior}
The persistence context keeps every loaded entity plus its snapshot, so heap usage grows linearly and every flush dirty-checks everything. Fix: process in chunks (read with keyset pagination), `flush()` + `clear()` after each chunk, enable `hibernate.jdbc.batch_size` with `order_inserts/order_updates`, use SEQUENCE ids so inserts can batch, use `readOnly` or a `StatelessSession` when you don't need dirty checking, or use bulk UPDATEs / plain JDBC for mass operations.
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

## Summary

- The persistence context is the first-level cache and where dirty checking happens; know the four entity states and the persist/merge difference; a flush isn't a commit.
- LAZY by default, fetch deliberately per use case; spot N+1 with SQL logs and query-count tests, and fix it with fetch joins, entity graphs, batch size or projections.

Next up: [ORM and JPA part 5: JPQL, native queries, @Transactional and locking](/en/posts/orm-va-jpa-phan-2).

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
