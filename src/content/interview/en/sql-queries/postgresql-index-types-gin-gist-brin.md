---
title: "Besides B-tree, what index types does PostgreSQL offer (Hash, GIN, GiST, BRIN), and when?"
level: senior
access: pro
order: 470
subtopic: indexes
tags: [index, postgresql]
posts: [explain-analyze-postgres-thuc-hanh]
related: [how-database-index-works-btree, why-index-not-used-sargable-query, table-partitioning-pitfalls]
---

## Short answer

**Choose by the operator** your query uses. **B-tree** is the default for `=`, ranges and sorting. **GIN** is for values containing many elements (JSONB, arrays, full-text, trigrams). **GiST** is for spatial data, time ranges and exclusion constraints. **BRIN** is for huge tables naturally ordered by storage position (logs, time series).

## 1. What is each type good for?

| Type | Operators | Example | Trade-off |
|---|---|---|---|
| B-tree | `= < > BETWEEN ORDER BY` | id, dates, email | General purpose |
| Hash | `=` | long tokens | No range/sort; WAL-safe since PG 10 |
| GIN | `@> ? && @@`, `LIKE '%x%'` (pg_trgm) | `jsonb`, `text[]`, `tsvector` | Fast reads, slow writes, large |
| GiST | `&& <-> @>` | PostGIS, `tstzrange`, nearest neighbour | Lossy, needs a recheck |
| SP-GiST | Unbalanced partitioning | IPs, quadtrees | Niche |
| BRIN | Min/max per block range | `created_at` of an append-only log | Tiny, only good with physical correlation |

## 2. What does it look like?

```sql
CREATE INDEX ON product USING gin (attributes jsonb_path_ops);  -- attributes @> '{"color":"red"}'
CREATE INDEX ON users   USING gin (name gin_trgm_ops);          -- name ILIKE '%nguyen%'
CREATE INDEX ON events  USING brin (created_at);                -- 2-billion-row table
```

## 3. What does an exclusion constraint block that unique can't?

Unique only blocks **equal values**. GiST can block **two overlapping ranges**:

```sql
-- needs the btree_gist extension
ALTER TABLE booking ADD EXCLUDE USING gist (room_id WITH =, stay WITH &&);
-- two bookings for the same room with overlapping stays: error
```

## 4. When does BRIN break down?

BRIN only stores min/max per block range. **Updates or out-of-order inserts** destroy physical correlation, each range covers almost the whole value span, and the index becomes useless. Then go back to B-tree or partitioning.

## Summary

- B-tree by default; hash is rarely worth it.
- GIN for JSONB, arrays, full-text, trigrams; fast reads, slow writes.
- GiST for ranges, spatial data and exclusion constraints.
- BRIN is tiny, for ordered append-only tables.
- Pick the index by the query's operator.

## Follow-up questions

- **Is PostgreSQL full-text enough, or do you need Elasticsearch?** `tsvector` + GIN covers many cases; split out when you need complex ranking, fuzzy matching, many languages.
- **What does MySQL have?** InnoDB is mostly B-tree, plus FULLTEXT, spatial (R-tree), and an internal adaptive hash index.
- **Trap:** "Hash indexes are faster than B-tree for `=`." The difference is usually negligible, and you lose ranges and sorting.

::::deep[GIN pending list and BRIN size]
GIN writes are slow because one JSONB or `tsvector` value produces many entries. The `fastupdate` option (on by default) collects new entries in a pending list and merges them into the main tree during vacuum or when the list exceeds `gin_pending_list_limit`; reads must scan that list too. A BRIN on a table of hundreds of GB is usually tens to hundreds of KB, since each 128-page range stores just one min/max pair.
::::
