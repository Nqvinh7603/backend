---
title: "API pagination: how do offset and cursor differ, and when do you use each?"
level: mid
access: pro
order: 100
tags: [pagination, rest, sql, performance]
posts: [thiet-ke-rest-api-nang-cao, thiet-ke-rest-api-spring-boot]
related: [rest-resource-design-stateless, http-caching-cache-control-etag]
---

## Short answer

**Offset** (`?page=5&size=20` → `LIMIT 20 OFFSET 100`) is simple and allows jumping to any page, but the DB must **read and discard** every row before the offset, so deep pages get slower, and inserts/deletes between calls cause **duplicate or missing rows**. **Cursor** (keyset) remembers the sort values of the last row, so it always goes straight through the index and stays stable as data changes, but **can't jump to a page**. Offset for small admin tables; cursor for feeds, large lists, infinite scroll, exports.

## 1. What makes a cursor correct?

- **A total, unique sort order**: add an `id` tie-breaker; with only `created_at`, two rows with the same timestamp can be skipped.
- **An index matching the sort**: `INDEX (created_at DESC, id DESC)`, with filter columns first.
- **An opaque cursor**: base64 of `{createdAt, id}`, optionally HMAC-signed, so clients can't forge it and you can change the sort without breaking the contract.

```sql
SELECT id, title, created_at FROM posts
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 21;                 -- fetch one extra to know if there's a next page
```

## 2. How can you rescue offset?

**Deferred join**: the subquery scans only a covering index, then full rows are fetched for just 20 ids.

```sql
SELECT p.* FROM posts p
JOIN (SELECT id FROM posts ORDER BY created_at DESC LIMIT 20 OFFSET 100000) t USING (id);
```

It doesn't help without an index for the sort/filter, or when offsets are small anyway.

## 3. What must the API contract spell out?

- **Pages start at 0 or 1** (Spring Data `Pageable` defaults to 0): an off-by-one is the classic frontend/backend bug.
- **A `size` cap**, e.g. 100 at most.
- **A sort-field whitelist**: map `sort=price` to a specific column. Accepting arbitrary column names invites SQL injection (concatenated `ORDER BY`) or unindexed sorts that take the DB down.
- **`COUNT(*)` on large tables is expensive**: consider dropping `totalElements` and using `Slice` instead of `Page`.

## Summary

- Offset: simple, page jumps, slower with depth, duplicates/gaps when data changes.
- Cursor: consistently fast, stable, no page jumps.
- Cursors need a unique sort, a matching index, an opaque token.
- Whitelist sort columns, cap the size.

## Follow-up questions

- **Can a cursor go back a page?** Yes: keep the first cursor too, and reverse the comparison and sort.
- **Proving the difference?** `EXPLAIN ANALYZE`: offset 100k reads 100k rows, keyset reads exactly 21.
- **Does Spring Data support keyset?** Yes, `ScrollPosition`/`Window` (since Spring Data 3.1).
- **Trap:** "Offset is only a performance problem." The correctness problem (duplicates/gaps as data changes) is often worse for real-time feeds.
