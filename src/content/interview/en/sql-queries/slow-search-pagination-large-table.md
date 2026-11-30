---
title: "A list page with LIKE search and pagination gets slow on a large table. How do you fix it?"
level: senior
access: pro
order: 560
subtopic: query-tuning
tags: [performance, pagination, search, index]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [spring-data-pagination-pageable, jpa-specification-dynamic-filtering]
---

## Short answer

Three usual culprits: **`LIKE '%term%'`** has a leading wildcard, so it can't use a B-tree index; a **large `OFFSET`** makes the DB read and throw away hundreds of thousands of rows; and **`COUNT(*)`** reruns on every page. Measure with `EXPLAIN ANALYZE` first, then change how you search (prefix, trigram, full-text), use **keyset pagination** for deep pages, and drop or estimate the total.

## 1. What do you replace a slow search with?

| Approach | Fits when |
|---|---|
| `LIKE 'abc%'` + B-tree | Prefix search (order codes, phone numbers) |
| PostgreSQL `pg_trgm` + GIN | Substring search, a few million rows |
| Full-text (`tsvector`, MySQL `FULLTEXT`) | Word search with ranking |
| Elasticsearch/OpenSearch | Typos, accent folding, facets, large scale; data lags a few seconds (synced via CDC/outbox) |

Vietnamese text: add an **accent-free** column (`unaccent`) so typing "dien thoai" still finds "điện thoại".

## 2. Why is a large OFFSET slow, and how does keyset fix it?

`OFFSET 200000 LIMIT 20` has to read **200,020 rows**. Keyset starts from the last row of the previous page:

```sql
SELECT id, name, created_at FROM product
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;                      -- needs an index (created_at, id); every page is equally fast
```

The trade-off: you can't jump to an arbitrary page. Spring Data (since 3.1) supports it with `ScrollPosition`/`Window`.

## 3. What about the total count?

- Use a **`Slice`** (only knows whether there is a next page).
- Show "more than 10,000 results" instead of an exact number.
- Cache the count for a few minutes, or take an **estimate** from the planner's statistics.

## 4. Other small things?

- **Projection**: select only the columns you need.
- **No N+1** when mapping to DTOs.
- **Minimum length** for the search term, for example 3 characters.

## Summary

- Measure with `EXPLAIN ANALYZE` before fixing.
- `LIKE '%x%'` needs trigram/full-text; complex search needs a search engine.
- Deep pages: keyset instead of OFFSET.
- Totals: `Slice`, estimates or caching.

## Follow-up questions

- **Do users really page to page 5,000?** Usually it's bots or crawlers; cap the maximum page.
- **What does a trigram index cost?** Slower writes and more disk; weigh it against write load.
- **How do you present the result convincingly?** Give before/after numbers (for example p95 from 2.4s to 40ms) and confirm with the plan.
- **Trap:** "An index on `name` makes `LIKE '%x%'` fast." A B-tree can't help when the wildcard comes first.
