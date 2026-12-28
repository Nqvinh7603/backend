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

When a column has few values spread evenly, an index on it alone is usually useless. Put the column in a composite index, or build a partial index for the rare value.

```mermaid
flowchart LR
  L["Few distinct values"] --> S{"Selective enough?"}
  S -->|"no"| X["Seq scan or partial index"]
  S -->|"yes"| I["B-tree helps"]
```

**3 points to say:**

1. The fewer rows a condition keeps, the more an index helps.
2. Composite: `=` columns first, range or sort column after.
3. Read `EXPLAIN (ANALYZE, BUFFERS)` before adding an index.

## 1. An index on `status` alone still reads half the table

The `orders` table has 10 million rows and half of them are `ACTIVE`. For `WHERE status = 'ACTIVE'` the index returns 5 million locations, and PostgreSQL still has to visit the table for those rows. Reading the whole table in order is usually cheaper, so the planner picks a Seq Scan.

Skewed data is different. If 1% of rows have `is_deleted = true` and some query looks for exactly those, a partial index with `WHERE is_deleted = true` is small and filters well.

## 2. In a composite index, the `=` columns go first

```sql
-- tenant_id is selective, status is not
CREATE INDEX ON orders (tenant_id, status, created_at DESC);

-- queries only care about ACTIVE
CREATE INDEX ON orders (created_at DESC) WHERE status = 'ACTIVE';
```

The first index suits a query that filters by tenant and status, then takes the newest orders. If every query fixes `ACTIVE`, the second one is smaller.

`WHERE status = ?` on its own can't seek in the first index, because `tenant_id` leads and has no condition ([leftmost prefix](https://steelreed.com/en/interview/sql-queries/composite-index-leftmost-prefix/)). PostgreSQL 18 and later have skip scan, but it only pays off when `tenant_id` has few distinct values.

## 3. Stale statistics make the planner skip a good index

The planner guesses how many rows match from the table's statistics. After a big load, run `ANALYZE` and look at the plan again before you decide the index is useless. For choosing indexes from real queries, see [how to choose indexes](https://steelreed.com/en/interview/sql-queries/how-to-choose-indexes/).

## Follow-up questions

- **Does PostgreSQL have bitmap indexes like Oracle?** No. It builds bitmaps at run time from B-trees; partial and composite indexes usually fill the gap.
- **What about `IN` with 20 statuses?** If many rows match it is still a Seq Scan; consider a partial index for the group people actually query.
- **Trap:** Creating an index on `status` the moment you see `WHERE status`. Every write now maintains one more index, and the query may still use a Seq Scan.
