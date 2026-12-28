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

Check three things: a B-tree in a non-C collation can't serve `LIKE 'abc%'`; a partial index can't be matched to a `$1` parameter in a generic plan; a freshly loaded table without `ANALYZE` gets wrong estimates.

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

## 1. A B-tree in the `en_US` collation can't serve `LIKE 'HD2024%'`

The B-tree on `code` sorts strings by the collation's language rules, while `LIKE` compares character by character. Under `en_US.UTF-8`, codes starting with `HD2024` are not guaranteed to sit together in the index, so the planner ignores it. `text_pattern_ops` builds an index in byte order:

```sql
EXPLAIN SELECT * FROM invoices WHERE code LIKE 'HD2024%';   -- Seq Scan
CREATE INDEX CONCURRENTLY ON invoices (code text_pattern_ops);
-- Index Cond: ((code ~>=~ 'HD2024') AND (code ~<~ 'HD2025'))
```

The new index doesn't serve `ORDER BY code` in the collation's order. If you need both, keep both indexes.

## 2. A generic plan can't use the partial index

```sql
CREATE INDEX ON jobs (created_at) WHERE status = 'PENDING';
SELECT * FROM jobs WHERE status = $1 ORDER BY created_at LIMIT 50;   -- generic plan: cannot use it
```

To use this index, the planner has to prove at plan time that the query only wants `PENDING` rows. A generic plan is shared by every value of `$1`, so it can't prove that. Writing `status = 'PENDING'` directly in the SQL solves it.

## 3. A table with 3 million new rows still has old statistics

The load job finishes and a query runs right away, before autovacuum gets to `ANALYZE`. The planner sees that the file has grown but knows nothing about the new values, so it misjudges how many rows match.

```sql
EXPLAIN ANALYZE ...;       -- rows=120 but actual rows=2800000: stale statistics
ANALYZE jobs;
SELECT most_common_vals, most_common_freqs FROM pg_stats
WHERE tablename = 'jobs' AND attname = 'status';
```

Put an `ANALYZE` at the end of every large load job.

## Follow-up questions

- **Fast in psql, slow from Java?** See [generic plans and parameter types](https://steelreed.com/en/interview/sql-queries/query-fast-in-psql-slow-in-java/).
- **`status` is 97% `DONE`?** For `DONE`, scanning the whole table is right; for a rare value, add a partial index.
- **Trap:** Leaving `SET enable_seqscan = off` on in production. Other queries slow down and the real cause is still there. Use it only in a test session.
