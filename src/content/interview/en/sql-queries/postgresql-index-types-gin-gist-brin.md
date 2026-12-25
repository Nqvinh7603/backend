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

Pick the index type **by the operator** the query uses: **B-tree** for `=`, ranges, sorting; **GIN** for values holding many elements (JSONB, arrays); **GiST** for time ranges and geometry; **BRIN** for huge tables with a natural order.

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

## 1. What does each type fit?

Like organizing storage: by number (B-tree), by each item inside the boxes (GIN), by area on a map (GiST), a "from date… to date…" label on each shelf (BRIN).

| Type | Example query | Trade-off |
|---|---|---|
| B-tree | `id = 5`, `created_at > ...` | general purpose |
| GIN | `tags @> ARRAY['sale']`, `jsonb @> ...` | fast reads, slow writes |
| GiST | overlapping time ranges, coordinates | results need a recheck |
| BRIN | `created_at` on an append-only log table | very small |

## 2. How do you write them?

```sql
CREATE INDEX ON product USING gin (attributes jsonb_path_ops);  -- attributes @> '{"color":"red"}'
CREATE INDEX ON users   USING gin (name gin_trgm_ops);          -- name ILIKE '%nguyen%'
CREATE INDEX ON events  USING brin (created_at);                -- billions of rows
```

## 3. What can GiST block that unique can't?

Unique only blocks **equal** values. GiST blocks **two overlapping ranges**, such as two bookings of the same room at overlapping times:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- lets GiST compare room_id with =
ALTER TABLE booking ADD EXCLUDE USING gist (room_id WITH =, stay WITH &&);
```

## Follow-up questions

- **When does BRIN break?** Data inserted out of order loses its physical order; each range then covers almost every value.
- **Is PostgreSQL full-text enough?** `tsvector` + GIN covers many cases; use Elasticsearch for complex ranking.
- **Trap:** "Hash indexes beat B-trees for `=`." The difference is usually negligible, and you lose ranges and sorting.
