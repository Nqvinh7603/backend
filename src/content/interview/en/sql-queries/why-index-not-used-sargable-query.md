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

Either the condition is written so the index can't be used (a function around the column, an implicit cast, `LIKE '%abc'`), or the planner finds a full read cheaper. When you need most of the table, a Seq Scan is right.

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

## 1. A sargable condition compares the column directly

An index on `created_at` keeps timestamps in ascending order. It holds no `DATE(created_at)` values, so for the first condition below the database must compute the function for every row. Rewritten as a range, it jumps to the start of May 1 and reads until the day ends.

```sql
WHERE DATE(created_at) = '2024-05-01'                       -- can't use the index
WHERE created_at >= '2024-05-01'
  AND created_at <  '2024-05-02'                            -- can
```

The second form is called sargable, meaning it can be used to search an index.

## 2. Ways of writing a condition that lose the index

- `amount * 1.1 > 100`: write `amount > 100 / 1.1`.
- `lower(email) = ?`: create an expression index, `CREATE INDEX ON users (lower(email))`.
- `phone = 0912...` when `phone` is `varchar`: MySQL casts the column to a number and skips the index, PostgreSQL raises an error.
- `LIKE '%abc'`: the first characters are unknown, so the search has nowhere to start.

## 3. The planner picks a Seq Scan when many rows match

Through an index, each row may cost an extra jump to its data page. When the condition matches more than about 5–10% of the table, or the table is only a few pages, reading straight through is usually cheaper. The threshold shifts with the disk and the data.

The planner chooses badly when it misjudges the row count. Run `EXPLAIN ANALYZE`, and if the estimated `rows` are far from the actual ones, run `ANALYZE` to refresh the statistics.

## Follow-up questions

- **Can you force the index?** To experiment, yes, with `SET enable_seqscan = off`, but still fix the root cause.
- **Is `CAST(created_at AS date)` OK?** No, in PostgreSQL it is still an expression around the column.
- **Trap:** Adding an index for a report that reads 60% of the table won't speed it up, and every write now has one more index to update.
