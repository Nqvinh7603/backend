---
title: "A list page with LIKE search and pagination gets slow on a large table. How do you fix it?"
level: senior
access: pro
order: 560
subtopic: query-tuning
tags: [performance, pagination, search, index]
posts: [phan-trang-va-loc-dong-jpa-specification]
related: [spring-data-pagination-pageable, jpa-specification-dynamic-filtering, offset-vs-keyset-pagination]
quiz:
  question: "PostgreSQL: `WHERE name LIKE '%phone%'` still scans the whole table despite a B-tree on `name`. What is a sensible fix?"
  options:
    - "Add a second B-tree on `lower(name)`"
    - "Change it to `LIKE 'phone%'`; the results stay the same"
    - "Raise `work_mem` so the full scan runs faster"
    - "A trigram (`pg_trgm`) GIN index, or full-text search"
  answer: 3
  why: "A B-tree can only search by prefix, so a leading `%` makes it useless; a trigram GIN index can find substrings. `LIKE 'phone%'` is fast but changes the meaning: it misses names with `phone` in the middle."
---

## Short answer

Three common sources of slowness: **`LIKE '%word%'`** cannot use a B-tree, a **large `OFFSET`** reads and discards hundreds of thousands of rows, and **`COUNT(*)`** reruns on every page. Measure with `EXPLAIN ANALYZE` first, then fix each source.

```mermaid
flowchart TD
  S["Slow search page"] --> L["LIKE '%word%'<br/>→ trigram, full-text"]
  S --> O["Large OFFSET<br/>→ keyset pagination"]
  S --> C["COUNT(*) every page<br/>→ drop, estimate, cache"]
```

**3 points to say:**

1. **Measure with `EXPLAIN ANALYZE`** before fixing anything.
2. **`LIKE '%x%'`** needs **trigram/full-text** (a search engine for complex search); deep pages use **keyset instead of OFFSET**.
3. Totals: use a **`Slice`**, an estimate or a cache instead of `COUNT(*)` on every page.

## 1. What do you replace a slow search with?

| Approach | Fits when |
|---|---|
| `LIKE 'abc%'` + B-tree | Prefix search (order codes, phone numbers) |
| PostgreSQL `pg_trgm` + GIN | Substring search, a few million rows |
| Full-text (`tsvector`, MySQL `FULLTEXT`) | Word search with ranking |
| Elasticsearch/OpenSearch | Typos, accent folding, facets, large scale; data lags a few seconds (synced via CDC/outbox) |

Vietnamese text: add an **accent-free** column (`unaccent`) so typing "dien thoai" still finds "điện thoại".

## 2. Why is a large OFFSET slow, and how does keyset fix it?

`OFFSET 200000 LIMIT 20` has to read and throw away **200,020 rows**. Keyset filters `WHERE (created_at, id) < (:last...)` from the last row of the previous page, so every page is equally fast; the trade-off is that you can't jump to an arbitrary page. Details in [why a large OFFSET is slow and what replaces it](/en/interview/sql-queries/offset-vs-keyset-pagination/).

## 3. What about the total count?

- Use a **`Slice`** (only knows whether there is a next page).
- Show "more than 10,000 results" instead of an exact number.
- Cache the count for a few minutes, or take an **estimate** from the planner's statistics.

## 4. Other small things?

- **Projection**: select only the columns you need.
- **No N+1** when mapping to DTOs.
- **Minimum length** for the search term, for example 3 characters.

## Follow-up questions

- **Do users really page to page 5,000?** Usually it's bots or crawlers; cap the maximum page.
- **What does a trigram index cost?** Slower writes and more disk; weigh it against write load.
- **How do you present the result convincingly?** Give before/after numbers (for example p95 from 2.4s to 40ms) and confirm with the plan.
- **Trap:** "An index on `name` makes `LIKE '%x%'` fast." A B-tree can't help when the wildcard comes first.
