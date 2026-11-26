---
title: "Besides B-tree, what index types does PostgreSQL offer (Hash, GIN, GiST, BRIN), and when?"
level: senior
access: pro
order: 350
tags: [index, postgresql]
posts: [explain-analyze-postgres-thuc-hanh]
related: [how-database-index-works-btree, why-index-not-used-sargable-query, table-partitioning-pitfalls]
---

## Short answer

B-tree is the default for equality, ranges and sorting. Hash supports only `=`; GIN is for "multi-element" values such as JSONB, arrays, full-text and trigrams; GiST is for spatial data, ranges and exclusion constraints; BRIN is for huge tables whose data is naturally ordered by physical position (logs, time series). Choose by the operators your queries use.

## Deep dive

| Type | Operators | Example | Trade-off |
|---|---|---|---|
| B-tree | `= < > BETWEEN ORDER BY` | id, dates, email | General purpose |
| Hash | `=` | long tokens | No range/sort; WAL-safe only since PG 10; rarely much better than B-tree |
| GIN | `@> ? && @@`, `LIKE '%x%'` (pg_trgm) | `jsonb`, `text[]`, `tsvector` | Fast reads, slower writes (fastupdate/pending list), large |
| GiST | `&& <-> @>` | PostGIS, `tstzrange`, nearest neighbour | Lossy, needs recheck |
| SP-GiST | unbalanced partitioning | IPs, quadtrees | Niche |
| BRIN | per-block ranges | `created_at` of an append-only log | Tiny (KBs for hundreds of GB), only effective with high physical correlation |

```sql
CREATE INDEX ON product USING gin (attributes jsonb_path_ops);   -- attributes @> '{"color":"red"}'
CREATE INDEX ON users USING gin (name gin_trgm_ops);             -- name ILIKE '%nguyen%'
CREATE INDEX ON events USING brin (created_at);                  -- 2-billion-row table
ALTER TABLE booking ADD EXCLUDE USING gist (room_id WITH =, stay WITH &&);  -- no double booking
```

The GiST exclusion constraint (needs the `btree_gist` extension) is how the database itself prevents two overlapping bookings for the same room — something a unique index can't do.

BRIN breaks down if updates or out-of-order inserts destroy physical correlation; then fall back to B-tree or partitioning.

## Tips & follow-ups

- Follow-up: "Is PostgreSQL full-text search enough or do you need Elasticsearch?" → `tsvector` + GIN covers many cases; split out only for complex ranking/fuzzy or multilingual needs.
- Mentioning exclusion constraints is a senior scoring point.
- MySQL: InnoDB is mostly B-tree, plus FULLTEXT, spatial (R-tree) and an internal adaptive hash index.
- **Common misconception:** "Hash indexes are faster than B-tree for `=`" — the difference is usually negligible, and you lose ranges and sorting.
