---
title: "Besides B-tree, what index types does PostgreSQL offer (Hash, GIN, GiST, BRIN), and when?"
level: mid
access: pro
order: 480
subtopic: indexes
tier: extended
tags: [index, postgresql]
posts: [explain-analyze-postgres-thuc-hanh]
related: [how-database-index-works-btree, why-index-not-used-sargable-query, table-partitioning-pitfalls]
quiz:
  question: "PostgreSQL: a `tags text[]` column queried with `WHERE tags @> ARRAY['sale']`. Which index type fits?"
  options:
    - "B-tree on `tags`"
    - "GIN on `tags`"
    - "BRIN on `tags`"
    - "Hash on `tags`"
  answer: 1
  why: "GIN indexes each element inside an array or JSONB value, so it serves `@>`. B-tree and hash only compare the whole array value; BRIN only fits columns naturally ordered by storage position."
  wrong:
    - "A B-tree only compares whole array values (equal, greater, less); it cannot look inside for `@>`."
    - "BRIN stores min/max summaries per block range, good for columns that follow physical order like time, not for array elements."
    - "A hash index only serves `=` on the whole value; it does not know which elements an array contains."
---

## Short answer

Choose by the operator in the query. B-tree for `=`, ranges and sorting; GIN for JSONB and arrays; GiST for overlapping ranges and coordinates; BRIN for very large tables written in time order.

```mermaid
flowchart TD
  Q["Which operator<br/>does the query use?"] -->|"=, range, ORDER BY"| B["B-tree"]
  Q -->|"JSONB, arrays, full-text"| G["GIN"]
  Q -->|"overlapping ranges, spatial"| S["GiST"]
  Q -->|"huge logs, time series"| R["BRIN"]
```

**3 points to say:**

1. B-tree is the default.
2. GIN for JSONB, arrays, text search.
3. BRIN is tiny but needs a natural order.

## 1. The operator in `WHERE` decides the index type

A `tags text[]` column has a B-tree, yet `WHERE tags @> ARRAY['sale']` still scans the whole table. A B-tree can only compare one whole array with another. GIN makes an entry for each element, so it can find every row that contains `sale`. The price is that writing one row updates many entries.

| Type | Example query | Trade-off |
|---|---|---|
| B-tree | `id = 5`, `created_at > ...` | general purpose |
| GIN | `tags @> ARRAY['sale']`, `jsonb @> ...` | fast reads, slow writes |
| GiST | overlapping time ranges, coordinates | matches sometimes need a recheck |
| BRIN | `created_at` on an append-only log table | very small, coarse filter |

BRIN only records the smallest and largest value in each range of blocks, then skips the ranges that can't match.

## 2. Syntax for GIN and BRIN indexes

```sql
CREATE INDEX ON product USING gin (attributes jsonb_path_ops);  -- attributes @> '{"color":"red"}'
CREATE INDEX ON users   USING gin (name gin_trgm_ops);          -- name ILIKE '%nguyen%'
CREATE INDEX ON events  USING brin (created_at);                -- billions of rows
```

`gin_trgm_ops` needs the `pg_trgm` extension.

## 3. GiST blocks two overlapping room bookings

A regular unique constraint only blocks equal values. A 9:00–11:00 booking and a 10:00–12:00 booking are different values, so both get in. An exclusion constraint uses GiST to reject two overlapping ranges for the same room:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- lets GiST compare room_id with =
ALTER TABLE booking ADD EXCLUDE USING gist (room_id WITH =, stay WITH &&);
```

Since PostgreSQL 18 you can also write `UNIQUE (room_id, stay WITHOUT OVERLAPS)`, which is still GiST underneath.

## Follow-up questions

- **When does BRIN stop helping?** When rows are inserted out of order, every block range covers almost all values.
- **Is PostgreSQL full-text search enough?** `tsvector` with GIN covers many cases; use Elasticsearch for complex ranking.
- **Trap:** Choosing a hash index for speed because you only need `=`. The gain over a B-tree is usually negligible, and you give up ranges and sorting.
