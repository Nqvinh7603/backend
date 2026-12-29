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

The course list shows 50 rows, each with the teacher's name. On your machine it opens instantly. In production the database sits on another host, every SQL statement costs an extra 2 ms on the network, and this page sends 51 of them. That is over 100 ms of network time alone, and the request holds a connection the whole time. With 200 people opening the page together, the connection pool runs out of connections.

The code behind it looks perfectly ordinary:

```java
// N+1: 1 query for courses, then 1 query per course for its teacher
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()
            .map(c -> new CourseSummary(c.getId(), c.getTitle(), c.getTeacher().getName()))
            .toList();                              // 50 courses -> 51 statements
}
```

`findAll()` loads 50 courses in one statement. The `teacher` relationship is LAZY, so at this point Hibernate only knows the teacher's id and puts a placeholder object there, called a proxy. Only when you call `getName()` does it send the SQL that loads the teacher. The loop calls it 50 times, so there are 50 statements, and with the first one that makes 51. This is called the N+1 problem.

Many people try to fix it by switching the relationship to EAGER. With `findAll()` or JPQL the number of statements stays the same, because Hibernate runs your query first, notices the teachers are missing and runs the extra statements anyway. Worse, every other screen that reads a course now loads the teacher too, even if it never uses it. Keep everything LAZY, including `@ManyToOne` and `@OneToOne`, which are EAGER by default, and decide what to load screen by screen.

## DTO projections and join fetch fix N+1

This page only displays data, so I would select the three columns it needs into a DTO. The teacher's name is joined in the same SQL statement:

```java
// One statement: DTO projection, no entities loaded, no dirty checking
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t where c.status = :status""")
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);   // 1 statement
```

Where you need the entity itself in order to change it, write `join fetch c.teacher`, or put `@EntityGraph` on the method if you would rather not write JPQL. Both end up as the same kind of SQL.

As the project grows, you will forget to do this somewhere. Set `hibernate.default_batch_fetch_size` to around 50 from the start. When the code reads one unloaded teacher, Hibernate gathers the ids of the others into a single `in (...)` query. The page above drops to 2 statements. It costs a little more than the DTO, but a place you forgot no longer sends dozens of statements.

To catch this before production, [write a test that counts SQL statements](https://steelreed.com/en/interview/jpa-hibernate/jpa-n-plus-one-query-count-test/) for your list endpoints, and run it with 5 rows and then 50. Both runs should send the same number of statements.

## Dirty checking issues an UPDATE without save()

If all 50 courses had the same teacher, the first version would send only 2 statements. Hibernate remembers what it has loaded. Within a transaction it keeps a lookup from (entity type, id) to object, called the persistence context. Ask for the same id again and you get the same object back, with no SQL.

Keeping the objects around is also how it knows what you changed. When an entity is loaded, Hibernate takes a snapshot of its values. Before the commit it compares every object with its snapshot and issues an `UPDATE` for the row of each object that changed. The comparison is called dirty checking, and sending the SQL is called flushing. So inside a `@Transactional` method, loading a course and changing its title is enough, and the `save()` after it does nothing useful. A flush is still not a commit: if the transaction rolls back, everything just sent is gone.

It's convenient, but it can't tell whether you changed a field to store it or only to display it. Exercise 2 is one of those cases. Mark read-only methods `@Transactional(readOnly = true)` and Hibernate skips the comparison altogether.

## Entities become detached when the transaction closes

When the transaction closes, so does the persistence context. You still hold the object, but Hibernate no longer tracks it. That state is called detached.

```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Managed --> Detached: transaction ends / clear()
  Detached --> Managed: merge() (returns a new managed copy)
  [*] --> Managed: find() / query
```

Two things tend to go wrong here. Read a LAZY relationship that was never loaded and you get a `LazyInitializationException`. Load what you need in the service before returning; turning on `open-in-view` hides the error but moves the N+1 into the controller, as [part 5](https://steelreed.com/en/posts/orm-va-jpa-phan-2/) explains. The other one is `merge`. It copies your object into a different, managed instance and returns that one, so use the return value. Changes you keep making to the old object are never saved.

Spring Data's `save()` also goes through `merge` when the entity already has an id. If your app generates its own UUIDs, every insert gets an extra `SELECT` in front of it. Adding a `@Version` column or implementing `Persistable` fixes that.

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
