---
title: "What are LIMIT and OFFSET for? Why is a large OFFSET slow, and what do you use instead?"
level: mid
access: free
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
---

## Short answer

`LIMIT 20 OFFSET 100000` forces the database to **read and throw away** 100,000 rows before returning 20, so deeper pages get slower. **Keyset pagination** remembers the sort values of the previous page's last row and filters `WHERE (created_at, id) < (?, ?)`: each page is **one index seek**.

```mermaid
flowchart TD
  O["OFFSET 100000<br/>LIMIT 20"] --> R["Reads 100,020 rows<br/>discards 100,000"]
  K["Keyset: filter after<br/>last row, LIMIT 20"] --> S["One index seek<br/>reads 20 rows"]
```

**3 points to say:**

1. **`OFFSET n` reads and discards n rows**: deeper pages get slower, linearly.
2. **Keyset** filters on the previous page's last row, **one index seek** per page; always add **`id` as a tiebreaker**.
3. Need page numbers: **cap the depth** or use a **deferred join**.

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

## Follow-up questions

- **What if you sort by a non-unique column?** Add `id` to the `ORDER BY`, the index and the condition.
- **What does Elasticsearch use?** `search_after`, the same idea.
- **What shape does the client get as a cursor?** **Opaque**: base64 of `{createdAt, id}`, optionally HMAC-signed, so clients can't forge it and you can change the sort without breaking the contract.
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

::::deep[The API contract for pagination]
- **Do pages start at 0 or 1** (Spring Data `Pageable` defaults to 0): off-by-one between frontend and backend is a classic bug.
- **Cap `size`**, e.g. at most 100.
- **Whitelist sort fields**: map `sort=price` to a specific column. Accepting arbitrary column names leads to SQL injection (string-built `ORDER BY`) or sorting on an unindexed column that takes the DB down.
- **`COUNT(*)` on a big table is expensive**: consider dropping `totalElements` and using `Slice` instead of `Page`.
- **Fetch one extra row** (`LIMIT 21` for a page of 20) to know whether a next page exists without counting.
- **Going back a page**: keep the first cursor too, and flip the comparison and the sort.

Offset suits small admin tables that need page jumps; cursors fit feeds, large lists, infinite scroll and exports. For real-time feeds, duplicated or skipped rows when data changes between calls are usually a worse problem than speed.
::::
