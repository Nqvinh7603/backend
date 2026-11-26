---
title: "Why is a large OFFSET slow, and what do you use instead?"
level: mid
access: free
order: 440
tags: [pagination, performance, index]
posts: [database-phan-3]
related: [composite-index-leftmost-prefix, sql-logical-query-processing-order, slow-query-investigation-sql]
---

## Short answer

`LIMIT 20 OFFSET 100000` forces the database to read and discard 100,000 rows before returning 20, so deeper pages get linearly slower. Use keyset (seek) pagination instead: remember the sort values of the last row on the previous page and filter `WHERE (created_at, id) < (?, ?)` with a matching index — each page is one index seek, with roughly constant time.

## Deep dive

```sql
-- Offset: page 5000 reads 100,020 rows
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;

-- Keyset: always reads ~20 index entries
CREATE INDEX ON post (created_at DESC, id DESC);
SELECT id, title FROM post
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

PostgreSQL uses the index directly for the row-value comparison `(a, b) < (x, y)`; MySQL 8 supports it but sometimes needs the expanded form `a < x OR (a = x AND b < y)`.

| | Offset | Keyset |
|---|---|---|
| Deep-page performance | Degrades | Stable |
| Jump to page N | Yes | No (next/previous only) |
| Inserts/deletes in between | Duplicated or skipped rows | Stable |
| Unique tie-breaker column | Recommended | Required |

In practice:

- APIs/infinite scroll: keyset, returning an encoded cursor (base64 of `created_at,id`) instead of page numbers. Spring Data offers `ScrollPosition`/`Window` for keyset.
- Admin screens needing page numbers: cap the maximum page, or use a **deferred join** — fetch `id`s via a covering index with the offset, then join for full columns.
- A total `COUNT(*)` for page counts is expensive too; show an approximation or drop it.

## Tips & follow-ups

- Mention offset's duplicated/skipped rows when data changes between pages.
- Follow-up: "Sorting by a non-unique column?" → always add `id` as a tie-breaker.
- Elasticsearch's `search_after` follows the same idea.
- **Common misconception:** "with an index, OFFSET is fast" — the index avoids the sort, but every skipped entry is still walked.
