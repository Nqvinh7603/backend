---
title: "What are LIMIT and OFFSET for? Why is a large OFFSET slow, and what do you use instead?"
level: mid
access: pro
order: 540
subtopic: query-tuning
tags: [pagination, performance, index]
posts: [database-phan-3, thiet-ke-rest-api-nang-cao, thiet-ke-rest-api-spring-boot]
related: [composite-index-leftmost-prefix, sql-logical-query-processing-order, slow-query-investigation-sql, rest-resource-design-stateless]
quiz:
  question: "Why is `LIMIT 20 OFFSET 100000` slow while keyset `WHERE (created_at, id) < (?, ?) LIMIT 20` is fast?"
  options:
    - "OFFSET reads and discards 100,000 rows; keyset seeks the index straight past the last row"
    - "OFFSET can never use an index, while keyset can"
    - "OFFSET locks the skipped rows to keep the page stable"
    - "The database caches every keyset page in memory"
  answer: 0
  why: "With OFFSET the database still walks the first n rows and throws them away, even via an index, so deeper pages get slower. Keyset filters on the last row of the previous page, so each page is a single index seek."
  wrong:
    - "OFFSET can follow an index. It is slow because it must walk all 100,000 entries before taking 20 rows."
    - "OFFSET locks nothing, and pages are not stable either: a newly inserted row shifts them."
    - "No such page cache exists. Keyset is fast because each page is a single index seek."
---

## Short answer

`LIMIT 20 OFFSET 100000` makes the database **read and throw away** 100,000 rows before returning 20. **Keyset** remembers the last row of the previous page and filters `WHERE (created_at, id) < (?, ?)`: every page is **one index seek**.

```mermaid
flowchart TD
  O["OFFSET 100000<br/>LIMIT 20"] --> R["Reads 100,020 rows<br/>discards 100,000"]
  K["Keyset: filter after<br/>last row, LIMIT 20"] --> S["One index seek<br/>reads 20 rows"]
```



**3 points to say:**

1. OFFSET gets slower the deeper you go.
2. Keyset: filter by the previous page's last row.
3. Always add `id` for a unique order.

## 1. How do the two differ?

Like reading a book: OFFSET counts from page 1 every time to find your place; keyset puts in a bookmark and opens right there.

```sql
-- Offset: page 5000 reads 100,020 rows
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;
-- Keyset: always reads about 20 rows
SELECT id, title FROM post WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC LIMIT 20;
```

It needs an index on `(created_at DESC, id DESC)`.

## 2. Comparison?

| | Offset | Keyset |
|---|---|---|
| Deep pages | slower and slower | steady |
| Jump to page N | yes | only next/previous |
| Rows added meanwhile | duplicates or gaps | stable |

## 3. How do you use it in a product?

- **APIs, infinite scroll**: keyset, returning an encoded **cursor** (base64 of `created_at,id`) to the client. Spring Data has `ScrollPosition` / `Window`.
- **Admin pages that need page numbers**: offset, but cap the maximum page.

## Follow-up questions

- **Why add `id`?** Many rows can share `created_at`, so the order isn't unique and pages can repeat or skip rows.
- **Is OFFSET fast with an index?** It only avoids the sort; it still walks every skipped row.
- **Trap:** "A readable cursor is convenient." Encode it so clients can't forge it and you can change the sort without breaking the API.
