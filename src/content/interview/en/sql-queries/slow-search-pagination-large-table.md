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

Three common causes: **`LIKE '%word%'`** can't use a B-tree, a **large `OFFSET`** reads and discards many rows, and **`COUNT(*)`** reruns on every page. Measure with `EXPLAIN ANALYZE` first, then fix each one.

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

## 1. What replaces a slow search?

Like a dictionary: looking up by first letter is fast, finding letters in the middle of words means flipping every page, unless you have a separate index of word fragments.

| Approach | Fits |
|---|---|
| `LIKE 'abc%'` + B-tree | prefix search (order codes, phone numbers) |
| `pg_trgm` + GIN | substring search, a few million rows |
| Full-text, Elasticsearch | word search, typos, accents, large scale |

Changing `'%phone%'` to `'phone%'` is fast but **changes the meaning**: names with `phone` in the middle are missed.

## 2. Large OFFSET and the count query?

- `OFFSET 200000` reads and discards 200,000 rows; **keyset** filters by the previous page's last row. Details in [why large OFFSET is slow and what to use](https://steelreed.com/en/interview/sql-queries/offset-vs-keyset-pagination/).
- Replace `COUNT(*)` with a **`Slice`** (only knows whether there's a next page), show "more than 10,000 results", or cache the count.

## Follow-up questions

- **Do users really go to page 5,000?** Usually it's a bot; cap the maximum page.
- **What do trigram indexes cost?** Slower writes and more storage.
- **Trap:** "An index on `name` makes `LIKE '%x%'` fast." A B-tree can't help when `%` comes first.
