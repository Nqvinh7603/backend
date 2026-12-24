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

MyBatis does not page by itself. Three ways: hand-written **`LIMIT/OFFSET`**, the **PageHelper** plugin that adds `LIMIT` and a `COUNT` query, or **keyset** paging (`WHERE id > ?`) for big tables.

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

## 1. Why are deep pages slow?

Like counting 100,000 sheets of paper before taking 20. `OFFSET 100000` reads and drops 100,000 rows.

```sql
SELECT id, name FROM users ORDER BY id LIMIT 20 OFFSET 100000; -- reads 100,020 rows
SELECT id, name FROM users WHERE id > ? ORDER BY id LIMIT 20;  -- jumps straight in via the index
```

## 2. How does PageHelper work?

- `PageHelper.startPage(page, size)` stores the page in a **ThreadLocal** (a variable private to each thread).
- The plugin intercepts the next SQL query: it adds `LIMIT` and runs an extra `SELECT COUNT(*)`.
- After that it clears the ThreadLocal.

If no SQL query runs after `startPage`, the page info stays and attaches to some other query.

## 3. Which one to choose?

| Screen | Approach |
| --- | --- |
| Admin page, few pages | PageHelper or `LIMIT/OFFSET` |
| Infinite scroll, mobile app | keyset |
| Table with tens of millions of rows | keyset, drop the total page count |

## Follow-up questions

- **`COUNT(*)` is slow on a big table?** Show "10,000+", or turn the count off (`startPage(page, size, false)`).
- **A page with a JOINed collection?** Page the parent table first, then load children with `IN`.
- **Trap:** "`ORDER BY created_at` is enough." Rows with the same timestamp swap between pages; add `id`.
