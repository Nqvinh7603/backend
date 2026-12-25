---
title: "The query is sargable and indexed, yet PostgreSQL still does a Seq Scan: `LIKE 'abc%'`, a partial index, a freshly loaded table. How do you read EXPLAIN and fix it?"
level: senior
access: pro
order: 500
subtopic: indexes
tier: extended
tags: [postgresql, index, explain, collation, partial-index, statistics]
posts: [explain-analyze-postgres-thuc-hanh, index-ben-trong-b-tree-clustered-heap]
related: [why-index-not-used-sargable-query, planner-row-estimate-statistics, query-fast-in-psql-slow-in-java, how-to-choose-indexes]
quiz:
  question: "The database uses the `en_US.UTF-8` collation. Column `code` has a plain B-tree. `WHERE code LIKE 'HD2024%'` still does a Seq Scan on 5 million rows. What fixes it?"
  options:
    - "Run `VACUUM FULL` to compact the index"
    - "Create an index on `(code text_pattern_ops)` or one with `COLLATE \"C\"`"
    - "Switch to `ILIKE` so the planner picks the index"
    - "Raise `work_mem` so the index looks cheaper"
  answer: 1
  why: "With a non-C collation, a plain B-tree's sort order does not match LIKE's prefix comparison, so the planner cannot use it. The `text_pattern_ops` operator class compares byte by byte and lets LIKE 'abc%' use the index."
  wrong:
    - "`VACUUM FULL` only rewrites the table and indexes compactly, locking the table. The index order still does not fit `LIKE`."
    - "`ILIKE` matches case-insensitively, which a plain B-tree is even less able to serve."
    - "`work_mem` is memory for sorts and hashes. It does not make a B-tree in this collation usable for `LIKE`."
---

## Short answer

Three less obvious causes: under a non-C collation a plain B-tree **cannot serve `LIKE 'abc%'`**; a **partial index** needs a condition that **matches at plan time**; a freshly loaded table **without `ANALYZE`** gets wrong estimates.

```mermaid
flowchart TD
  Q["Seq Scan despite an index"] --> A{"LIKE 'abc%'?"}
  A -->|"collation ≠ C"| A1["text_pattern_ops"]
  Q --> B{"Partial index?"}
  B -->|"parameter $1"| B1["Write the constant in SQL"]
  Q --> C{"rows far from actual?"}
  C -->|"freshly loaded"| C1["ANALYZE the table"]
```

**3 points to say:**

1. Prefix LIKE: a `text_pattern_ops` index.
2. Partial index: write the constant in the SQL.
3. After a large load, run `ANALYZE`.

## 1. Prefix LIKE and collation

Like a dictionary sorted by language rules: accented letters sit in odd places, so a byte-by-byte lookup lands in the wrong spot.

```sql
EXPLAIN SELECT * FROM invoices WHERE code LIKE 'HD2024%';   -- Seq Scan
CREATE INDEX CONCURRENTLY ON invoices (code text_pattern_ops);
-- Index Cond: ((code ~>=~ 'HD2024') AND (code ~<~ 'HD2025'))
```

A `text_pattern_ops` index does not serve `ORDER BY code` in the collation's order; if you need both, keep both indexes.

## 2. A partial index that is not used

```sql
CREATE INDEX ON jobs (created_at) WHERE status = 'PENDING';
SELECT * FROM jobs WHERE status = $1 ORDER BY created_at LIMIT 50;   -- generic plan: cannot use it
```

The planner must know **at plan time** that the query's condition falls inside the index's `WHERE`. With a parameter, a generic plan does not know the value. Write `status = 'PENDING'` directly in the SQL.

## 3. Freshly loaded table, stale statistics

Load 3 million rows and query right away: autovacuum has not run `ANALYZE` yet, so the statistics know nothing about the new values. The planner sees the new file size but guesses wrong on how many rows match.

```sql
EXPLAIN ANALYZE ...;       -- rows=120 but actual rows=2800000: stale statistics
ANALYZE invoices;
SELECT most_common_vals, most_common_freqs FROM pg_stats
WHERE tablename = 'jobs' AND attname = 'status';
```

Add an `ANALYZE` at the end of every large load job.

## Follow-up questions

- **Fast in psql, slow from Java?** See [generic plans and parameter types](https://steelreed.com/en/interview/sql-queries/query-fast-in-psql-slow-in-java/).
- **`status` is 97% `DONE`?** Scanning the table for `DONE` is right; for a rare value, add a partial index for that value.
- **Trap:** `SET enable_seqscan = off` in production. Use it only to test whether the index is usable, then fix the cause.
