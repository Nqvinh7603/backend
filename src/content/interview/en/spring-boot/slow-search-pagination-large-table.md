---
title: "A list page with LIKE search and pagination gets slow on a large table. How do you fix it?"
level: senior
access: pro
order: 280
tags: [performance, pagination, search, index]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [spring-data-pagination-pageable, jpa-specification-dynamic-filtering]
---

## Short answer

There are three usual culprits: `LIKE '%term%'` with a leading wildcard can't use a B-tree index and scans the whole table; a large `OFFSET` makes the database read and discard hundreds of thousands of rows; and `COUNT(*)` reruns on every page. Fix: measure with `EXPLAIN ANALYZE` first, then switch to prefix search or a full-text/trigram index, use keyset pagination for deep pages, and drop or estimate the total. When search needs get complex (typos, ranking, accent-insensitive Vietnamese), move it to Elasticsearch/OpenSearch.

## Deep dive

**Search:**

| Approach | Fits when |
|---|---|
| `LIKE 'abc%'` + B-tree index | Prefix search (order codes, phone numbers) |
| PostgreSQL `pg_trgm` + GIN index | Substring search, a few million rows |
| Full-text (`tsvector`, MySQL `FULLTEXT`) | Word search with ranking |
| Elasticsearch | Fuzzy, accent folding, facets, large scale; accept a few seconds of lag (synced via CDC/outbox) |

For Vietnamese, normalise into an accent-free column (`unaccent`) so typing "dien thoai" still matches.

**Pagination:** `OFFSET 200000 LIMIT 20` must read 200,020 rows. Keyset uses the position of the last row of the previous page:

```sql
SELECT id, name, created_at FROM product
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;   -- needs an index on (created_at, id)
```

Cost is roughly constant for every page, at the price of not jumping to an arbitrary page; Spring Data 3.1+ supports this with `ScrollPosition`/`Window`.

**Counting:** use `Slice`, show "10,000+ results", cache the count for a few minutes, or use the planner's statistics as an estimate.

Also: select only the needed columns (projections), avoid N+1 when mapping DTOs, and enforce a minimum search length (e.g. 3 characters).

## Tips & follow-ups

- Follow-up: do real users ever go to page 5,000? Usually it's bots or crawlers; cap the maximum page.
- Senior point: quote before/after numbers (e.g. p95 from 2.4s to 40ms) and confirm with the plan.
- Trigram indexes slow down writes and take space; weigh them against the write load.
- **Common misconception:** "add an index on name and `LIKE '%x%'` becomes fast". A B-tree can't help when the wildcard is at the start.
