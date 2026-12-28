---
title: "Paging in MyBatis: hand-written LIMIT/OFFSET, PageHelper or keyset? What are the common traps?"
level: mid
access: pro
order: 660
subtopic: mybatis
tags: [mybatis, pagination, pagehelper, keyset]
posts: [mybatis-nang-cao-dynamic-sql-cache-batch]
related: [offset-vs-keyset-pagination, mybatis-n-plus-one-nested-select, spring-data-pagination-pageable]
quiz:
  question: "Code calls `PageHelper.startPage(1, 20)`, then `if (!active) return List.of();`, and only then the mapper. What can happen?"
  options:
    - "Nothing: PageHelper clears itself when the method ends"
    - "A compile error because no mapper call follows `startPage`"
    - "The mapper runs twice: once to count, once for the page"
    - "Page 1 sticks to a different SQL query that runs later on the same thread"
  answer: 3
  why: "`startPage` stores the page in a ThreadLocal and only clears it when the next SQL query runs. After an early return it stays, and another query later on that thread gets a LIMIT added."
  wrong:
    - "PageHelper does not know the method ended: the page info stays in a ThreadLocal until some SQL statement runs."
    - "`startPage` is an ordinary static call; the compiler does not check what statement follows it."
    - "Running a `COUNT` and then the page is what PageHelper normally does once the mapper is called. Here the early return means it never ran."
---

## Short answer

MyBatis does not page by itself. You write `LIMIT/OFFSET`, or let the PageHelper plugin add `LIMIT` and a `COUNT` query. For big tables use keyset paging (`WHERE id > ?`).

```mermaid
flowchart TD
  Q{"What do you need?"} -->|"page numbers, first pages"| O["LIMIT/OFFSET or PageHelper"]
  Q -->|"infinite scroll, big table"| K["Keyset: WHERE id > ? LIMIT 20"]
  O --> C["One extra COUNT query"]
  K --> N["No COUNT, no jumping to a page"]
```

**3 points to say:**

1. The deeper the `OFFSET`, the slower it gets.
2. PageHelper uses a ThreadLocal: call `startPage` right before the mapper.
3. `ORDER BY` must use a unique column.

## 1. A large `OFFSET` reads extra rows, keyset does not

At 20 rows a page, page 5,001 becomes `OFFSET 100000`. The DB has to walk through the first 100,000 rows and throw them away. Keyset paging remembers the last id of the previous page and carries on from there:

```sql
SELECT id, name FROM users ORDER BY id LIMIT 20 OFFSET 100000; -- reads 100,020 rows
SELECT id, name FROM users WHERE id > ? ORDER BY id LIMIT 20;  -- jumps straight in via the index
```

The cost of keyset is that you can only move to the next page; there is no jumping to page 37.

## 2. Returning early after `startPage` breaks another query

`PageHelper.startPage(1, 20)` runs nothing. It puts the page number in a ThreadLocal (a variable private to each thread) and waits. The plugin intercepts the next SQL query on that thread: it runs `SELECT COUNT(*)`, adds `LIMIT`, then clears the ThreadLocal.

Now slip an `if (!active) return List.of();` between `startPage` and the mapper. No SQL runs, so the page number stays behind. The thread goes back to the pool, a later request picks it up, and that request's query is suddenly cut to 20 rows. So keep `startPage` on the line directly above the mapper call.

## 3. When to use `OFFSET` and when to use keyset

An admin page needs page numbers and few people go past the first pages, so PageHelper or `LIMIT/OFFSET` is fine. For infinite scroll, a mobile app or a table with tens of millions of rows, choose keyset and drop the total page count.

## Follow-up questions

- **`COUNT(*)` is slow on a big table?** Show "10,000+", or turn the count off (`startPage(page, size, false)`).
- **A page with a JOINed collection?** Page the parent table first, then load children with `IN`.
- **Trap:** With only `ORDER BY created_at`, rows sharing a timestamp can swap between pages, so users see one row twice and miss another. Add `id` at the end.
