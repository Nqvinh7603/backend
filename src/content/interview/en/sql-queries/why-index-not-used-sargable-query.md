---
title: "Why does a query still do a Seq Scan despite an index, and is a Seq Scan always bad?"
level: junior
access: pro
order: 420
subtopic: indexes
tags: [index, query-optimization, explain]
posts: [explain-analyze-postgres-thuc-hanh, sql-chay-the-nao-va-execution-plan, bai-tap-sql-join-group-by]
related: [how-database-index-works-btree, composite-index-leftmost-prefix, planner-row-estimate-statistics]
quiz:
  question: "There is an index on `created_at`, yet `WHERE DATE(created_at) = '2024-05-01'` still does a Seq Scan. How should you rewrite it?"
  options:
    - "Keep the condition and add `ORDER BY created_at` to force the planner"
    - "`WHERE created_at = '2024-05-01'`"
    - "`WHERE CAST(created_at AS DATE) = '2024-05-01'`"
    - "`WHERE created_at >= '2024-05-01' AND created_at < '2024-05-02'`"
  answer: 3
  why: "Wrapping the column in a function stops the index on the raw column from being used; a range on the column itself can seek. `CAST` is also a function wrap, and `=` against a date only matches exactly 00:00."
  wrong:
    - "`ORDER BY` cannot force the planner. The condition still wraps the column in a function, so there is no seek by date."
    - "`=` against a date matches only the exact instant 00:00:00, missing every row from the rest of the day."
    - "`CAST` is still an expression wrapped around the column, so the index on raw `created_at` still does not match."
---

## Short answer

Two groups of reasons: the index **can't be used** (a function around the column, an implicit cast, `LIKE '%abc'`), or the planner **chooses not to** (too many rows, tiny table). **A full scan isn't bad** when reading most of the table.

```mermaid
flowchart TD
  Q["Index not used"] --> C["Cannot be used"]
  Q --> P["Planner skips it"]
  C --> C1["Function on column, cast,<br/>LIKE '%abc', wrong order"]
  P --> P1["Too many rows, small table,<br/>bad statistics"]
```



**3 points to say:**

1. Don't wrap the column in a function.
2. Parameter types must match the column.
3. Reading most of the table, a scan is right.

## 1. What does "sargable" mean?

**Sargable** means the condition compares **directly on the column**, so an index can be used. Like a phone book: "names starting with An" is quick, "names spelled backwards starting with nA" means reading everything.

```sql
WHERE DATE(created_at) = '2024-05-01'                       -- can't use the index
WHERE created_at >= '2024-05-01'
  AND created_at <  '2024-05-02'                            -- can
```

## 2. What patterns lose the index?

- **Math or functions on the column**: `amount * 1.1 > 100`, `lower(email) = ?`.
- **Implicit casts**: `phone = 0912...` when `phone` is `varchar` (MySQL; PostgreSQL raises an error instead).
- **Leading wildcard**: `LIKE '%abc'`.
- If you must use a function: create an **expression index**, like `CREATE INDEX ON users (lower(email))`.

## 3. When is a full scan right?

- The condition matches **more than about 5–10%** of the table.
- The table is only a few pages.

It's wrong when estimated `rows` in `EXPLAIN ANALYZE` are **far from actual**: run `ANALYZE` to refresh statistics.

## Follow-up questions

- **Can you force the index?** To experiment, yes, but fix the root cause.
- **Is `CAST(created_at AS date)` OK?** No, it still wraps the column in a function.
- **Trap:** "A full scan means add an index." For a report reading 60% of the table, an index only makes it slower.
