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

Offset (`?page=5&size=20` → `LIMIT 20 OFFSET 100`) is simple and allows jumping to any page, but the database reads and discards every row before the offset, so deep pages get slower, and inserts/deletes between calls cause duplicates or skipped rows. Cursor (keyset) remembers the sort values of the last row (`WHERE (created_at, id) < (?, ?)`) so it always seeks straight through the index and stays stable under changes, but cannot jump to page N. Use offset for small admin tables, cursor for feeds, large lists, infinite scroll and exports.

## Deep dive

### What a correct cursor needs
- **A total, unique sort order**: add a tie-breaker column (`id`) — `created_at` alone can skip rows sharing a timestamp.
- **An index matching the sort**: `INDEX (created_at DESC, id DESC)`, with filter columns in front.
- **An opaque cursor**: base64-encode `{createdAt, id}` (optionally HMAC-signed) so clients can't forge it and you can change sorting without breaking the contract.

```sql
SELECT id, title, created_at FROM posts
WHERE (created_at, id) < (:lastCreatedAt, :lastId)
ORDER BY created_at DESC, id DESC
LIMIT 21; -- fetch one extra to know if there's a next page
```

### Rescuing offset with a deferred join
```sql
SELECT p.* FROM posts p
JOIN (SELECT id FROM posts ORDER BY created_at DESC LIMIT 20 OFFSET 100000) t USING (id);
```
The subquery scans only a covering index (cheap), then fetches full rows for just 20 ids. It does not help without a suitable index for the sort/filter, or when offsets are already small.

### Contract details
- Document whether pages start at 0 or 1 (Spring Data `Pageable` defaults to 0) — off-by-one between frontend and backend is a classic bug.
- Cap `size` (e.g. max 100).
- **Whitelist sort fields**: map `sort=price` to a specific column; accepting arbitrary column names invites SQL injection (with concatenated `ORDER BY`) or sorting on unindexed columns that melts the DB.
- `COUNT(*)` totals on big tables are expensive — consider dropping `totalElements` and using `Slice` instead of `Page`.

## Tips & follow-ups

- Follow-up: can a cursor go backwards? Yes, keep the first-row cursor too and flip the comparison and sort.
- Senior point: prove it with `EXPLAIN ANALYZE` — offset 100k reads 100k rows, keyset reads exactly 21.
- **Common misconception:** offset only has a performance problem. The correctness issue (duplicates/skips as data changes) is often worse for real-time feeds.
