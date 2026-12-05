---
title: "ORM and JPA: the persistence context, dirty checking and N+1"
description: "The persistence context and first-level cache, the four entity states, persist vs merge, dirty checking and flushing, lazy vs eager loading, the N+1 problem and four ways to fix it: fetch joins, entity graphs, batch fetching and DTO projections."
date: 2026-11-17
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [persistence-context, entity-lifecycle, dirty-checking, lazy-loading, n-plus-1]
---

> **ORM and JPA** series: [1. Entities and repositories](/en/posts/orm-va-jpa) · [2. Entity relationships](/en/posts/jpa-quan-he-va-persistence-context) · [3. The E-Learning schema, DTOs, JSON](/en/posts/jpa-anh-xa-e-learning-va-json) · **4. Persistence context and N+1** · [5. JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2)

:::summary
```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Managed --> Detached: transaction ends / clear()
  Detached --> Managed: merge() (returns a new managed copy)
  [*] --> Managed: find() / query
```

- The **persistence context** is a per-transaction first-level cache: one DB row maps to exactly one object.
- Four states: transient, managed, detached, removed; `merge` returns a **new** managed instance.
- **Dirty checking**: changing a managed entity produces an UPDATE on flush, no `save` needed; flush isn't commit.
- **N+1**: 1 query for N parents, then N lazy queries; fix with fetch joins, `@EntityGraph`, batching, DTOs.
- A collection `join fetch` with `Pageable` paginates **in memory**: on a big table, OOM.

**Read on if:** your list endpoints slow down as rows grow, or you've seen UPDATEs appear "by themselves".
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

## 1. The problem

`GET /courses` returns 50 courses with teacher names: Hibernate fires **51 SQL statements**. Locally it's fast, so nobody notices; in production, with 2 ms of network latency per statement and 200 concurrent requests, the connection pool runs dry. The same week, a controller "formats" titles for the response, and the titles in the DB change too.

## 2. Key idea

The persistence context is a map `(entity type, id) → object` tied to an `EntityManager`; in Spring it lives for one transaction by default. `findById(1)` twice issues one SQL statement and returns the same object.

On load, Hibernate keeps a **snapshot**; on **flush**, any field that differs produces an UPDATE. Flush sends SQL but stays within the transaction; only commit makes it durable. So changing a managed entity's field to "format" a response really changes the DB.

| N+1 fix | Use when | Don't use when |
| --- | --- | --- |
| Fetch join (`join fetch`) | one use case needs the relationship, no collection paging | collections + `Pageable`; two `List`s at once |
| `@EntityGraph` | derived queries, no JPQL wanted | same limits as fetch join |
| `default_batch_fetch_size` | an app-wide safety net that works with paging | you need exactly 1 query |
| DTO projection | read-only screens, a few columns | you need to modify entities |
| EAGER | almost never | every screen pays; with JPQL, EAGER is N+1 too |

Default every relationship to LAZY, including `@ManyToOne` and `@OneToOne` (EAGER by default). Touching a lazy relationship after the context closes throws `LazyInitializationException`: fetch what you need in the service, don't switch to EAGER or `open-in-view`.

## 3. In Java

The same screen two ways: N+1 and a single statement.

```java
// N+1: 1 query for courses, then 1 query per course for its teacher
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()
            .map(c -> new CourseSummary(c.getId(), c.getTitle(), c.getTeacher().getName()))
            .toList();                              // 50 courses -> 51 statements
}

// One statement: DTO projection, no entities loaded, no dirty checking
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t where c.status = :status""")
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);   // 1 statement
```

Detecting N+1: `spring.jpa.properties.hibernate.generate_statistics=true` and a test counting prepared statements (datasource-proxy). Other languages: Django has `select_related` and `prefetch_related`; TypeORM has `relations` and `leftJoinAndSelect`.

::::deep[merge, save with assigned ids, and paging with fetch joins]
- `merge(entity)` **copies** the object into a managed instance and returns that; the object you passed stays detached. A common bug: carrying on modifying the old object after merging.
- Spring Data's `save()` calls `persist` for a "new" entity (`null` id), otherwise `merge`. With app-assigned ids (UUIDs) `save` always merges, adding a SELECT before each INSERT. Fix: implement `Persistable<ID>` or add `@Version`.
- A collection `join fetch` with `Pageable`: Hibernate can't use `LIMIT` (each parent multiplies into several rows), so it loads everything and pages in memory, warning `HHH90003004`. Fix: query a page of ids first, then fetch join by id, or use `@BatchSize`.
- Fetch joining two `List`s at once throws `MultipleBagFetchException`; switching to `Set` gives a Cartesian product. Fetch each collection in its own query.
- `@Transactional` on a test keeps the session open, so lazy loading works in tests and throws in production.
::::

## 4. Working with AI

**Hand to AI:** query-counting tests for every list endpoint, moving read queries to DTO projections.

**Check in AI-written code:**

- [ ] No `FetchType.EAGER`; `@ManyToOne` states `LAZY` explicitly.
- [ ] List endpoints have query-count tests; the count doesn't grow with rows.
- [ ] No collection `join fetch` together with `Pageable`.
- [ ] No managed entity fields modified just to format a response.
- [ ] `spring.jpa.open-in-view` isn't enabled to "fix" `LazyInitializationException`.

## 5. Exercises

### Exercise 1: Review an "N+1 fix"

The AI fixed N+1 on an admin page with the code below, saying "1 query, with paging". The table has 2 million orders. Find the bug, name the log signature, fix it.

```java
@Query("select o from Order o join fetch o.lines")
Page<Order> findAllWithLines(Pageable pageable);
```

::::deep[Solution to Exercise 1]
A collection fetch join with `Pageable`: SQL can't apply `LIMIT` because each order multiplies into several rows. Hibernate loads **all** 2 million orders with their lines into memory, then cuts the page; the log shows `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory`. Small test data runs fine; production runs out of memory.

Fix: the list page only needs totals and status, so page over `orders` without lines (or a DTO projection). If you need lines: fetch a page of ids first (`select o.id from Order o ...` with `Pageable`), then `join fetch` with `where o.id in :ids`; or enable `default_batch_fetch_size`.
::::

### Exercise 2: Read a "spontaneous UPDATE" incident

Production logs show thousands of `UPDATE courses SET title=?, ...` per hour though nobody edits courses. Every title in the DB is now upper case. `GET /courses/{id}`: a `@Transactional` service calls `course.setTitle(course.getTitle().toUpperCase())` and returns the entity. Diagnose and fix.

::::deep[Solution to Exercise 2]
- **Diagnosis:** `course` is managed in the transaction. Dirty checking sees `title` differ from the snapshot and issues an UPDATE on commit: a GET endpoint is writing to the DB.
- **Fix:** map to a DTO and format the DTO: `new CourseResponse(c.getId(), c.getTitle().toUpperCase())`. Mark read services `@Transactional(readOnly = true)`: Hibernate skips dirty checking and doesn't flush. Run a script to restore titles from a backup or the audit log.
::::

## Summary

- The persistence context is a first-level cache: one DB row, one object.
- Modifying a managed entity produces an UPDATE on flush, no `save` needed.
- LAZY by default; fetch deliberately per use case.
- Fix N+1 with fetch joins, `@EntityGraph`, batching or DTO projections.
- Never `join fetch` a collection together with `Pageable`.

Read more: [Part 5: JPQL, @Transactional, locking](/en/posts/orm-va-jpa-phan-2).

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
