---
title: "A list page with LIKE search and pagination gets slow on a large table. How do you fix it?"
level: senior
access: max
order: 560
subtopic: query-tuning
tier: extended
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
  wrong:
    - "`lower(name)` only helps case-insensitive matching. With a leading `%`, no B-tree can seek."
    - "The results change: `LIKE 'phone%'` misses names with `phone` in the middle, such as `iphone 15`."
    - "`work_mem` is memory for sorts and hashes; it does not make reading the whole table faster."
---

## Short answer

Measure with `EXPLAIN ANALYZE` first. There are usually three slow spots: `LIKE '%word%'` can't use a B-tree, a large `OFFSET` reads and discards many rows, and `COUNT(*)` reruns on every page.

```mermaid
flowchart TD
  S["Slow search page"] --> L["LIKE '%word%'<br/>→ trigram, full-text"]
  S --> O["Large OFFSET<br/>→ keyset pagination"]
  S --> C["COUNT(*) every page<br/>→ drop, estimate, cache"]
```

**3 points to say:**

1. Measure before fixing.
2. `%x%` needs trigrams; deep pages use keyset.
3. Drop `COUNT(*)` on every page.

## 1. `LIKE '%phone%'` scans the table despite a B-tree on `name`

A user types `phone` and the backend runs `WHERE name LIKE '%phone%'`. A B-tree orders names by their first characters, and with a leading `%` there is no place to start, so PostgreSQL reads the whole table.

With `'phone%'` an index can help, but the results lose `iphone 15`. That form suits order codes and phone numbers.

For substring search on a few million rows, create a GIN index with `pg_trgm`. It cuts names into three-character pieces and looks those up. For word search that ignores accents and tolerates typos at large scale, move to full-text search or Elasticsearch.

## 2. `OFFSET 200000` reads and discards 200,000 rows

The database has to pass the first 200,000 rows before it reaches the page you asked for. Keyset pagination remembers the last row of the previous page and filters from there, so deep pages stay as fast as the first one, given an index in the right order. The catch is that users can't jump straight to an arbitrary page. Details in [why large OFFSET is slow and what to use](https://steelreed.com/en/interview/sql-queries/offset-vs-keyset-pagination/).

## 3. Spring Data's `Page` runs an extra `COUNT(*)`

To return a `Page`, Spring Data usually has to count every matching row, and that count can be slower than fetching the data. If the screen only needs a "Next" button, return a `Slice`. If you still want a number, show "more than 10,000 results" or cache the count.

## Follow-up questions

- **Does anyone go to page 5,000?** Usually it's a bot; cap the maximum page.
- **What does a trigram index cost?** Slower writes and more storage.
- **Trap:** Adding a B-tree on `name` to speed up `LIKE '%x%'`. The plan still scans the whole table, and every write now maintains one more index.
