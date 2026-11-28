---
title: "What are LIMIT and OFFSET for? Why is a large OFFSET slow, and what do you use instead?"
level: mid
access: free
order: 440
tags: [pagination, performance, index]
posts: [database-phan-3]
related: [composite-index-leftmost-prefix, sql-logical-query-processing-order, slow-query-investigation-sql]
---

## Short answer

`LIMIT n OFFSET m` returns n rows after skipping the first m: the simplest way to paginate, fine for shallow pages. But `LIMIT 20 OFFSET 100000` makes the database **read and throw away** 100,000 rows before returning 20, so deeper pages get slower. Use **keyset pagination** instead: remember the sort values of the last row on the previous page and filter `WHERE (created_at, id) < (?, ?)` with a matching index. Each page is **one index seek**.

## 1. What do LIMIT and OFFSET do?

`LIMIT n` returns at most n rows, `OFFSET m` skips the first m rows: "page 3, 20 per page" is `LIMIT 20 OFFSET 40`.

```sql
SELECT id, title FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 40;  -- page 3
```

- **Always pair it with an `ORDER BY` on a unique column** (add `id`): without an order the database returns rows in any order, and two pages can repeat or miss rows.
- MySQL and PostgreSQL write `LIMIT ... OFFSET ...`; standard SQL is `OFFSET 40 ROWS FETCH FIRST 20 ROWS ONLY`.
- A good fit for **small tables, shallow pages**, admin screens that must jump to page N.

## 2. How do the two queries differ?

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

## 3. How do they compare?

| Aspect | Offset | Keyset |
|---|---|---|
| Deep pages | Increasingly slow | Stable |
| Jump to page N | Yes | No, only next/previous |
| Inserts/deletes in between | Duplicated or skipped rows | Stable |
| Unique tiebreaker column | Recommended | Required |

## 4. How do you use it in a product?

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

::::deep[Keyset with Spring Data, and a deferred join for admin screens]
Spring Data (3.1+) has keyset scrolling built in:

```java
interface PostRepository extends JpaRepository<Post, Long> {
    Window<Post> findFirst20ByOrderByCreatedAtDescIdDesc(ScrollPosition position);
}

Window<Post> page = repo.findFirst20ByOrderByCreatedAtDescIdDesc(ScrollPosition.keyset());
Window<Post> next = repo.findFirst20ByOrderByCreatedAtDescIdDesc(page.positionAt(page.size() - 1));
// page.hasNext(): there is a next page; hand the position to the client as an encoded cursor
```

A deferred join when page numbers are unavoidable: scan only the narrow index to get the `id`s, then read full rows for just 20 ids.

```sql
SELECT p.* FROM post p
JOIN (SELECT id FROM post ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 100000) t USING (id)
ORDER BY p.created_at DESC, p.id DESC;
```

It still walks 100,020 index entries, but doesn't read 100,000 data rows; much faster on wide tables. An approximate row count on PostgreSQL: `SELECT reltuples FROM pg_class WHERE relname = 'post'`.
::::
