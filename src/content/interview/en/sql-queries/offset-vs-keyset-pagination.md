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

`LIMIT 20 OFFSET 100000` makes the database **read and throw away** 100,000 rows before returning 20, so deeper pages get slower. Use **keyset pagination** instead: remember the sort values of the last row on the previous page and filter `WHERE (created_at, id) < (?, ?)` with a matching index. Each page is **one index seek**.

## 1. How do the two queries differ?

```sql
-- Offset: page 5000 reads 100,020 rows
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000;

-- Keyset: always reads ~20 index entries
CREATE INDEX ON post (created_at DESC, id DESC);
SELECT id, title FROM post
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC LIMIT 20;
```

PostgreSQL uses the index directly for `(a, b) < (x, y)`. MySQL 8 supports it but sometimes needs the expanded form `a < x OR (a = x AND b < y)`.

## 2. How do they compare?

| Aspect | Offset | Keyset |
|---|---|---|
| Deep pages | Increasingly slow | Stable |
| Jump to page N | Yes | No, only next/previous |
| Inserts/deletes in between | Duplicated or skipped rows | Stable |
| Unique tiebreaker column | Recommended | Required |

## 3. How do you use it in a product?

- **APIs, infinite scroll**: keyset, returning an encoded **cursor** (base64 of `created_at,id`) instead of a page number. Spring Data has `ScrollPosition` / `Window`.
- **Admin pages that need page numbers**: cap the maximum page, or use a **deferred join**: fetch `id`s via a covering index with the offset, then join for the full columns.
- **Total page count**: `COUNT(*)` is expensive too; show an estimate or drop it.

## Summary

- `OFFSET n` reads and discards n rows; linear slowdown.
- Keyset filters by the last row's values, one seek per page.
- Always add `id` as a tiebreaker.
- Need page numbers: cap the depth or use a deferred join.

## Follow-up questions

- **What if you sort by a non-unique column?** Add `id` to the `ORDER BY`, the index and the condition.
- **What does Elasticsearch use?** `search_after`, the same idea.
- **Trap:** "With an index, OFFSET is fast." The index avoids the sort; you still walk every skipped entry.
