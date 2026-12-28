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

`OFFSET 100000` makes the database read and discard 100,000 rows. Keyset filters from the last row of the previous page, `WHERE (created_at, id) < (?, ?)`, so every page is one index seek.

```mermaid
flowchart TD
  O["OFFSET 100000<br/>LIMIT 20"] --> R["Reads 100,020 rows<br/>discards 100,000"]
  K["Keyset: filter after<br/>last row, LIMIT 20"] --> S["One index seek<br/>reads 20 rows"]
```



**3 points to say:**

1. OFFSET gets slower the deeper you go.
2. Keyset: filter by the previous page's last row.
3. Always add `id` for a unique order.

## 1. `OFFSET 100000` reads 100,020 rows to return 20

`LIMIT` is how many rows to return and `OFFSET` is how many to skip. At 20 rows a page, page 5001 skips 5,000 × 20 = 100,000 rows, and the database still walks through each of them.

```sql
-- Offset: page 5001 reads 100,020 rows
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;
-- Keyset: always reads about 20 rows
SELECT id, title FROM post WHERE (created_at, id) < (:lastAt, :lastId)
ORDER BY created_at DESC, id DESC LIMIT 20;
```

The keyset query needs an index on `(created_at DESC, id DESC)` to jump to the spot right after the previous page.

## 2. A new row makes OFFSET repeat a post

Someone finishes page 1, and a new post is published. Every post moves down one place, so the last post of page 1 shows up again at the top of page 2. Keyset avoids this because it starts from a specific row. The price is that you can only go to the next or previous page; jumping to page 37 is out.

## 3. Keyset for APIs, OFFSET for admin pages

For APIs and infinite scroll, choose keyset. The server packs `created_at,id` of the last row into a base64 cursor, and the client sends it back to get the next page. Spring Data ships `ScrollPosition` and `Window` for this.

An admin page that needs page numbers can use `OFFSET`, with a cap on the highest page.

## Follow-up questions

- **Why add `id`?** Many rows can share `created_at`, so the order isn't unique and pages can repeat or skip rows.
- **Is OFFSET fast with an index?** It only avoids the sort; it still walks every skipped row.
- **Trap:** Base64 doesn't protect a cursor, since clients can decode and edit it. Check permissions on every request, and add an HMAC signature if you need to detect tampering.
