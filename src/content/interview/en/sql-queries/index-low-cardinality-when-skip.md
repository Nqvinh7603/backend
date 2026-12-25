---
title: "Should you index a low-cardinality column (status, gender)? Where does it go in a composite index?"
level: mid
access: pro
order: 440
subtopic: indexes
tier: extended
tags: [index, selectivity, cardinality, composite-index]
posts: [index-ben-trong-b-tree-clustered-heap]
related: [composite-index-leftmost-prefix, how-to-choose-indexes, why-index-not-used-sargable-query, postgres-index-not-used-like-collation-partial-stats]
quiz:
  question: "A 10M-row table has `status` with only ACTIVE/INACTIVE (50/50). Query: `WHERE status = 'ACTIVE' AND created_at > now() - interval '7 days'`. Which index is most reasonable?"
  options:
    - "A single-column index on `status` because it filters first"
    - "`(created_at, status)`, because the column with more distinct values always goes first"
    - "`(status, created_at)`, or a partial index on `created_at` for ACTIVE rows only"
    - "No index: the planner always sequential-scans low-cardinality columns"
  answer: 2
  why: "An index on `status` alone still touches about half the table. With `(status, created_at)` the equality column comes first, so the scan reads one tight range of recent ACTIVE rows; the partial index does the same. With `created_at` first, the scan also walks the INACTIVE entries of those 7 days."
  wrong:
    - "`status = 'ACTIVE'` matches half the table, 5 million rows. That index filters almost nothing; `created_at` is checked afterwards."
    - "There is no such always rule. The `=` column goes before the range column, or the scan also walks INACTIVE entries of those 7 days."
    - "The planner decides by estimated rows, not one column's cardinality. The 7-day condition is selective enough for an index to pay off."
---

## Short answer

**Low cardinality** hurts single-column indexes; composite order and partial indexes fix real queries.

```mermaid
flowchart LR
  L["Few distinct values"] --> S{"Selective enough?"}
  S -->|"no"| X["Seq scan or partial index"]
  S -->|"yes"| I["B-tree helps"]
```

**3 points to say:**

1. Selectivity is the fraction of rows left after the predicate, not “index = fast”.
2. Composite order: equality columns first, range or sort column last; cardinality does not decide this.
3. Read `EXPLAIN (ANALYZE, BUFFERS)` before adding an index.

## 1. Why do indexes on `gender` / `is_deleted` disappoint?

Like a phone book split only into two sections: an index on gender still leaves you flipping through roughly half the book.

- B-trees help when the predicate **eliminates most rows**.
- Two or three values with even distribution → index + heap fetch can **cost more** than a seq scan.
- Exception: huge tables + **partial index** on the rare value (`WHERE is_deleted = true` when 1% are deleted).

## 2. Composite indexes with a low-cardinality column?

Standard order: **equality columns first**, then range/sort; see [leftmost prefix](https://steelreed.com/en/interview/sql-queries/composite-index-leftmost-prefix/).

```sql
-- tenant_id is selective, status is not
CREATE INDEX ON orders (tenant_id, status, created_at DESC);

-- queries only care about ACTIVE
CREATE INDEX ON orders (created_at DESC) WHERE status = 'ACTIVE';
```

`WHERE status = ?` alone **cannot seek** in `(tenant_id, status)`: the leading column has no condition. PostgreSQL 18 can skip scan, but that only pays off when `tenant_id` has few distinct values.

## 3. What else do interviewers ask?

- **Covering indexes** still need selectivity; a wide index scanning half the table wastes I/O.
- Stale **histograms / statistics**: planner skips a good index; run `ANALYZE` after bulk loads.
- Index design workflow: [how to choose indexes](https://steelreed.com/en/interview/sql-queries/how-to-choose-indexes/).

## Follow-ups

- **Bitmap indexes (Oracle) vs B-tree (PostgreSQL)?** Postgres does not use Oracle-style bitmap indexes on arbitrary columns; partial and multicolumn indexes cover similar cases.
- **`IN (20 statuses)`?** Seq scan may still win; consider partial indexes per real query shape.
- **Trap:** “Any `WHERE status` needs an index on `status`.” It can be slower than a seq scan; prove it with the plan.