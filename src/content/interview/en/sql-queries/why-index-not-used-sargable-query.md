---
title: "Why does a query still do a Seq Scan despite an index, and is a Seq Scan always bad?"
level: junior
access: free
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
---

## Short answer

There are two groups of reasons: the index **cannot be used** (a function wrapping the column, implicit casts, `LIKE '%abc'`, wrong composite column order), or the planner **chooses not to** (too many rows returned, small table, wrong statistics). A **Seq Scan is not bad** when reading most of the table.

```mermaid
flowchart TD
  Q["Index not used"] --> C["Cannot be used"]
  Q --> P["Planner skips it"]
  C --> C1["Function on column, cast,<br/>LIKE '%abc', wrong order"]
  P --> P1["Too many rows, small table,<br/>bad statistics"]
```

**3 points to say:**

1. **Never wrap the column in a function or arithmetic** in `WHERE`; **parameter types must match column types**.
2. When a function is unavoidable: an **expression index**; for special cases, partial indexes and trigram.
3. A **Seq Scan is right** when reading most of the table; compare estimated vs actual `rows` with `EXPLAIN ANALYZE`.

## 1. What does "sargable" mean?

**Sargable** (searchable with an index) means the condition compares **directly on the column**, with nothing wrapped around it.

```sql
WHERE DATE(created_at) = CURDATE()                          -- can't use the index
WHERE created_at >= CURDATE()
  AND created_at <  CURDATE() + INTERVAL 1 DAY              -- can
```

## 2. Which forms lose the index?

- **Arithmetic on the column**: `WHERE amount * 1.1 > 100`.
- **A function on the column**: `WHERE lower(email) = ?`.
- **Implicit casts**: `WHERE phone = 0912...` when `phone` is `varchar`.
- **`OR` to an unindexed column**: `WHERE a = ? OR b = ?`.
- **A leading wildcard**: `LIKE '%abc'`.

## 3. What if you must use a function?

| Index | Example | Use when |
|---|---|---|
| Expression index | `CREATE INDEX ON users (lower(email))` | You always query through the function |
| Partial index | `CREATE INDEX ON orders (created_at) WHERE status = 'PENDING'` | You only query a small subset; small and cheap to write |
| GIN + `pg_trgm` | `LIKE '%abc%'` | Substring search |

PostgreSQL: `LIKE 'abc%'` uses a B-tree **only if** the collation is `C` or the index uses `text_pattern_ops`.

## 4. When is a Seq Scan right?

- The condition matches **more than about 5–10%** of the table.
- The table is only a few pages.
- You need every column of many rows.

It's wrong when estimated `rows` is **far from actual**: run `ANALYZE`, review the statistics.

## Follow-up questions

- **Can you force the planner to use the index?** For experiments, yes, but fix the root cause.
- **Quick list of reasons?** Function on the column, casts, leading wildcard, leftmost prefix, low selectivity, stale statistics.
- **Trap:** "A Seq Scan means add an index." For a report reading 60% of the table, an index only makes it slower.
