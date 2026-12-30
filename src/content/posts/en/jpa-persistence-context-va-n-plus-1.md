---
title: "ORM and JPA: the persistence context, dirty checking and N+1"
description: "A list page with 50 courses sends 51 SQL statements. Following it explains the persistence context, why an entity gets an UPDATE without save, and when to pick a fetch join, batching or a DTO."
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
N+1 is when one query fetches a list and every row then triggers another query. For read-only screens, select straight into a DTO with one statement; when you need entities, use `join fetch`, and keep batch fetching on as a net for the rest. Hibernate watches every entity loaded in a transaction, so changing one changes the database, even if you never call `save`.
:::

::::sheet
### The persistence context is Hibernate's first-level cache
The **persistence context** maps `(entity type, id)` to an object and by default lives for one transaction.

- Calling `findById(1)` twice runs one SQL statement
- Each DB row maps to exactly one object
- Hibernate tracks changes and issues the UPDATE on flush
- When the transaction ends, entities become detached

### The four JPA entity states
Hibernate tracks only **managed** entities. `merge` returns a managed copy, and the object you passed in stays detached.

```mermaid
flowchart TD
  T["Transient: new Course()"] -->|"persist()"| M["Managed"]
  M -->|"remove()"| R["Removed: DELETE on flush"]
  M -->|"context closed"| D["Detached"]
  D -->|"merge() returns a new one"| M
```

### Dirty checking issues the UPDATE on flush
In **dirty checking**, Hibernate compares each entity with its snapshot from load time and issues an UPDATE if they differ. A flush only sends the SQL, and the commit makes it permanent.

```java
@Transactional
public void rename(long id, String title) {
  Course c = repo.findById(id).orElseThrow();
  c.rename(title);
  // no save() needed: c is managed,
  // the UPDATE runs on flush before commit
}
```

### What the N+1 query problem is
**N+1** happens when a loop reads a LAZY relationship that isn't loaded, so 50 courses need 51 queries. Keep relationships LAZY and choose what to load for each screen.

```mermaid
sequenceDiagram
  participant A as Service
  participant D as Database
  A->>D: SELECT * FROM courses (1 query)
  loop each course
    A->>D: SELECT teacher WHERE id=? (N queries)
  end
```

### Four ways to fix the N+1 query problem
Load the relationship in the same SQL statement or in batches. SQL logs or a query-count test reveal it.

| Fix | Queries | Note |
| --- | --- | --- |
| `join fetch` | 1 | A collection with paging is paged in RAM |
| `@EntityGraph` | 1 | No JPQL needed |
| Batch size 50 | 1 + N/50 | Works with paging |
| DTO projection | 1 | Lightest, read-only |

### Remember
- Calling `save()` on a managed entity is redundant.
- Changing a managed entity to format a response also changes the DB.
- Big jobs should call `flush()` and `clear()` after each chunk.
- `@Transactional(readOnly = true)` skips dirty checking.
### Interview points
- How do persist and merge differ? → persist makes that object managed, merge returns a different managed copy.
- How do you fix `LazyInitializationException`? → Load what you need in the service, without EAGER or open-in-view.
- How do you find and fix N+1? → Count queries, then use a fetch join, entity graph, batching or a DTO.
### Common mistakes
- Using `join fetch` on a collection with `Pageable`, so memory runs out.
- Editing the old object after `merge`, so the change is never saved.
- Leaving `@ManyToOne` at its EAGER default, so JPQL adds a query per row.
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

The course list shows 50 rows, each with the teacher's name. On your machine it opens instantly. In production every SQL statement costs an extra 2 ms on the network, and this page sends 51 of them while holding a connection. With 200 people opening it together, the connection pool runs out.

```java
// N+1: 1 query for courses, then 1 query per course for its teacher
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()
            .map(c -> new CourseSummary(c.getId(), c.getTitle(), c.getTeacher().getName()))
            .toList();                              // 50 courses -> 51 statements
}
```

## DTO projections and join fetch fix N+1

**A loop that touches a LAZY relationship adds one SQL statement per row. Load everything with a JOIN in the first statement.**

`findAll()` only gets the teacher's id and puts a placeholder object there, called a proxy. Hibernate loads the teacher when you call `getName()`. 50 calls plus the first statement make 51, hence the name N+1.

```java
// One statement: DTO projection, no entities loaded, no dirty checking
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t where c.status = :status""")
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);   // 1 statement
```

| Method | Use it when |
| --- | --- |
| DTO projection | You only display data |
| `join fetch c.teacher` or `@EntityGraph` | You need the entity itself to change it |
| `hibernate.default_batch_fetch_size` around 50 | Set it from the start for places you forget: ids go into one `in (...)` query, and this page drops to 2 statements |

Don't fix it with EAGER. With `findAll()` or JPQL the number of statements stays the same, and every screen that reads a course now loads the teacher too. Keep everything LAZY, including `@ManyToOne` and `@OneToOne`, which are EAGER by default.

To catch this early, [write a test that counts SQL statements](https://steelreed.com/en/interview/jpa-hibernate/jpa-n-plus-one-query-count-test/) with 5 rows and then 50. Both runs must match.

## Dirty checking issues an UPDATE without save()

**Within a transaction, Hibernate remembers every entity it loaded and sends an `UPDATE` for each one you changed, so you don't need `save()`.**

1. Loading an entity: Hibernate keeps it in the persistence context, a lookup from (entity type, id) to object, and takes a snapshot of its values. Asking for the same id again sends no SQL.
2. Before the commit: it compares every object with its snapshot, called dirty checking.
3. Flush: it sends an `UPDATE` for each changed object. If the transaction rolls back, these are gone.

Hibernate can't tell whether you changed a field to store it or only to display it, as in Exercise 2. Mark read-only methods `@Transactional(readOnly = true)` to skip the comparison altogether.

## Entities become detached when the transaction closes

**When the transaction closes, Hibernate stops tracking the entity, so unloaded LAZY relationships can't be read and changes aren't saved.**

```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Managed --> Detached: transaction ends / clear()
  Detached --> Managed: merge() (returns a new managed copy)
  [*] --> Managed: find() / query
```

- Reading an unloaded LAZY relationship throws `LazyInitializationException`. Load what you need in the service. Turning on `open-in-view` only moves the N+1 into the controller; see [part 5](https://steelreed.com/en/posts/orm-va-jpa-phan-2/).
- `merge` copies your object into a different, managed instance and returns that one. Use the return value, because later changes to the old object are never saved.
- Spring Data's `save()` calls `merge` when the entity already has an id. If your app generates its own UUIDs, every insert gets an extra `SELECT`. A `@Version` column or implementing `Persistable` fixes that.

## Exercises

### Exercise 1: join fetch on a collection with Pageable

An AI fixed N+1 on an admin page with the code below and noted "1 query, with paging". The table has 2 million orders. Where does it break, what will the log say, and how do you fix it?

```java
@Query("select o from Order o join fetch o.lines")
Page<Order> findAllWithLines(Pageable pageable);
```

::::deep[Solution to Exercise 1]
An order has several lines, so after the join one order becomes several result rows and `LIMIT 20` no longer means 20 orders. Hibernate has no choice but to load all 2 million orders into memory and cut the page there. The log shows `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory`. With a little test data it runs fine; production runs out of memory.

A list page usually needs only the total and the status, so page over `orders` and leave the lines out. If you really need them, fetch a page of ids first (`select o.id from Order o ...` with `Pageable`), then `join fetch` with `where o.id in :ids`. Turning on `default_batch_fetch_size` also works.
::::

### Exercise 2: UPDATEs from a read-only API

After a deploy, the production log fills up with `UPDATE courses SET title=?, ...` although nobody edits courses, and one by one the titles in the database turn upper case. `GET /courses/{id}` calls a `@Transactional` service that runs `course.setTitle(course.getTitle().toUpperCase())` and returns the entity. What is happening, and how do you fix it?

::::deep[Solution to Exercise 2]
`course` is a managed entity, so Hibernate tracks it. At commit, Hibernate sees that `title` differs from the snapshot and issues an `UPDATE`. The author only wanted upper case on screen, and the read API has been writing to the database.

Map to a DTO and upper-case it there: `new CourseResponse(c.getId(), c.getTitle().toUpperCase())`. Put `readOnly = true` on read services so the next slip doesn't reach the database. Restore the damaged titles from a backup or the audit log, since you can't work out the original casing from upper case.
::::

## Useful phrases for interviews

- "I default every association to LAZY and decide what to fetch per use case."
- "That endpoint had a classic N+1: one query for the courses and one more per course for the teacher."
- "Because the entity is managed, dirty checking picks up the change on flush, so there's no need to call save."
- "We use a DTO projection for read-only screens; it skips the persistence context entirely."
- "Turning off open-in-view surfaced every place where we were lazily loading outside a transaction."
- "Flush isn't commit: the SQL has been sent, but nobody else sees it until the transaction commits."
- "The second lookup didn't hit the database; it came straight from the first-level cache."
- "We keep a query-count assertion on our list endpoints, so an N+1 fails the build instead of reaching production."
