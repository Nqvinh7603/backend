---
title: "Advanced REST API design: idempotent methods, gateway URLs, pagination and sorting"
description: "Senior-level REST API design, part 1: the design-first mindset, getting safe and idempotent right, URL conventions behind an API gateway, offset/cursor/deferred-join pagination with real PostgreSQL measurements, sort allowlists and modelling N-N relationships."
date: 2026-11-18
area: api-web
level: senior
kind: concept
series: backend-advanced
tags: [idempotent-method, cursor-pagination, deferred-join, api-gateway, sorting]
---

After [the basics](/en/posts/thiet-ke-rest-api-spring-boot), this post covers what it takes for an API to "work in production": method semantics, URLs behind a gateway, paginating tables with tens of millions of rows, sorting and relationships. [Part 2](/en/posts/rest-api-async-job-va-idempotency-key) covers exporting a 500 MB file, duplicate payment requests and API docs; read [Web and HTTP](/en/posts/web-va-rest-api) and [Indexes](/en/posts/database-phan-3) first.

:::summary
```mermaid
flowchart LR
  O["OFFSET 100000"] --> S["reads and discards 100,000 rows<br/>skips/repeats when data changes"]
  C["cursor: (created_at, id) < (...)"] --> F["reads exactly 10 rows<br/>nothing skipped"]
```

- **Idempotent** = calling 1 or N times leaves the **server state** the same; a second DELETE returning 404 is fine.
- PUT and DELETE are idempotent; POST isn't; PATCH isn't guaranteed. Automatic retries are only safe for idempotent methods.
- OFFSET costs O(offset) and **skips/repeats rows** when data changes; a sync job looping over page numbers loses data.
- **Cursors**: a unique sort key (add `id`), an index matching `ORDER BY`, an opaque cursor; the price is no page jumping.
- Sorting goes through a **whitelist**: it blocks SQL injection and full scans.

**Read on if:** your API has `?page=` and a sync job is looping over it.
:::

::::sheet
### Safe and idempotent
**Safe** = doesn't change server state; **idempotent** = sending it 1 or N times leaves the same server state. Both describe the server, not the response.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD | Yes | Yes |
| PUT, DELETE | No | Yes |
| POST, PATCH | No | POST no, PATCH not guaranteed |

### Why idempotency matters
Clients, proxies, HTTP libraries and service meshes **retry automatically** on timeout. Blindly retrying a money-transfer POST creates a second transaction.

- A second DELETE returning 404 is still idempotent
- JSON Merge Patch is idempotent, "add 10" isn't
- POST can be made idempotent with an Idempotency-Key
- Auto-retry only idempotent methods

### URLs through an API gateway
URLs are plural nouns, versioned, kebab-case. A **service name** at the start of the path lets the gateway route by prefix but exposes internal structure.

| Style | Fits |
| --- | --- |
| `/order-service/v1/orders` | Internal APIs |
| `/v1/orders`, gateway maps it | Public, mobile, partner APIs |

### The two problems with OFFSET
`OFFSET 100000` reads and discards 100,000 rows, so it's **O(offset)**. Rows deleted between two calls shift data across page boundaries: **skipped rows**.

```sql
... ORDER BY id LIMIT 5 OFFSET 0;  -- 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);
... ORDER BY id LIMIT 5 OFFSET 5;  -- 8..12, 6, 7 lost
... WHERE id > 5 ORDER BY id LIMIT 5; -- 6..10
```

### Cursors and deferred joins
A **cursor** filters rows after the last row of the previous page, so deep pages are as fast as the first. If you must "jump to page 37", a **deferred join** is about 10x cheaper but still O(offset).

```mermaid
flowchart TD
  A{"Need to jump to page N?"} -->|"No"| B["Cursor: WHERE (created_at, id) < last"]
  B --> C["Unique sort key, matching index, opaque cursor"]
  A -->|"Yes"| D["Deferred join: ids from the index"]
  D --> E["PostgreSQL needs VACUUM to be fast"]
```

### Safe sorting and filtering
Allow sorting only by **whitelisted** fields, map API field names to real columns, and always add `id` as a tie-breaker.

- Blocks SQL injection through column names
- Stops sorting on unindexed columns, which full-scans
- The server re-applies filters and permissions, never trusts the cursor

### Remember
- State whether `page` starts at 0 or 1.
- Fetch `limit + 1` rows for `has_next`, skip `COUNT(*)`.
- Base64 isn't encryption: clients can edit the cursor.
- Run an OpenAPI diff in CI to block breaking changes.
### Interview points
- Idempotent but not safe? → PUT, DELETE.
- What makes a cursor correct? → Unique sort key, matching index, opaque cursor.
- Service names in public URLs? → No, splitting a service becomes breaking.
### Common mistakes
- A sync job looping over OFFSET pages loses data when rows are deleted.
- Forcing a second DELETE to return 204 "for idempotency".
- Sorting by `updated_at`: rows jump between pages.
::::

## 1. The problem

A reconciliation job loops over `GET /transactions?page=N&size=100`. Between two calls, 2 transactions on the first page are deleted and every row shifts up by 2: **2 transactions are never reconciled**. Page 1,500 also takes 800 ms because the DB reads and discards 150,000 rows.

## 2. Key idea

Public APIs are the hardest thing to change because you don't control the clients. Designing first (an OpenAPI spec, review, OpenAPI diff in CI) costs less than fixing later.

| Method | Safe | Idempotent | Use for |
| --- | --- | --- | --- |
| GET, HEAD | yes | yes | reads |
| PUT | no | yes | replacing a whole resource |
| DELETE | no | yes | deletes |
| POST | no | no | creates, actions; made idempotent with an Idempotency-Key |
| PATCH | no | not guaranteed | `{"age": 34}` is idempotent, "add 10 to balance" isn't |

Proxies and service meshes retry on timeout: retrying a money-transfer POST without a key is a second transfer.

### 2.1 Which pagination?

| Kind | Use when | Don't use when |
| --- | --- | --- |
| Cursor (keyset) | public APIs, feeds, sync jobs | you need "jump to page 37" |
| OFFSET + deferred join | admin pages that need page numbers | jobs that walk all the data |
| Plain OFFSET | small tables, rarely changing data | deep pages, constantly changing data |

Cursors need three things: a **unique** sort key (add `id`), an **index matching** `ORDER BY`, an **opaque** cursor (`next_cursor`, not `last_id`). Fetch `limit + 1` rows to know `has_next` and skip `COUNT(*)`.

### 2.2 URLs and sorting

- Plural nouns with a version: `/v1/orders`, `POST /orders/145/cancellation`; kebab-case in URLs.
- A service name in the URL (`/order-service/v1/orders`) lets the gateway route by prefix but leaks internal structure: splitting the service becomes a breaking change. For public APIs, let the gateway map by resource.
- Column names in `ORDER BY` can't be bound: sort only by whitelisted, indexed fields, with an `id` tie-breaker.
- Document whether `page` starts at 0 or 1; return `400` when `size` exceeds the limit.

## 3. In Java

```java
record Cursor(Instant createdAt, long id) {
    String encode() {
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString((createdAt.toEpochMilli() + ":" + id).getBytes(UTF_8));
    }
}
static final Map<String, String> SORTABLE = Map.of("price", "p.price", "created_at", "p.created_at");

// index: (account_id, created_at DESC, id DESC)
String sql = """
    SELECT id, amount, created_at FROM transactions
    WHERE account_id = :accountId
      AND (created_at, id) < (:lastCreatedAt, :lastId)   -- MySQL: expand into an OR
    ORDER BY created_at DESC, id DESC
    LIMIT :limitPlusOne""";
// page 1 or page 10,000 both take ~0.02 ms; rows deleted between calls don't make others vanish
```

Base64 isn't encryption: clients can decode and edit cursors. Reapply filters and authorization on every request; never put `tenant_id` in a cursor and trust it. Other languages: the same SQL.

::::deep[Deferred join when you must use OFFSET]
```sql
SELECT u.* FROM (
    SELECT id FROM users ORDER BY created_at DESC, id DESC
    LIMIT 10 OFFSET 150000
) page JOIN users u ON u.id = page.id
ORDER BY u.created_at DESC, u.id DESC;
```

Paginate over the small index fetching only `id`, then join the full columns for exactly 10 rows: measured on a 200,000-row table, buffer reads drop about 10×. But it's **still O(offset)**. On PostgreSQL it's only fast when the Index Only Scan needn't read the heap, i.e. the table is vacuumed.
::::

## 4. Working with AI

**Give the AI:** an OpenAPI spec from your endpoint list, MockMvc tests for pagination, OpenAPI diff in CI.

**Check in AI-written code:**

- [ ] No `Sort.by(param)` or `sort` concatenated into `ORDER BY` without a whitelist.
- [ ] Public list APIs use cursors; `ORDER BY` has an `id` tie-breaker.
- [ ] An index matches the `ORDER BY` and filters.
- [ ] Jobs walking all data iterate by an increasing key, not page numbers.
- [ ] No "auto-retried" POST without an Idempotency-Key.

## 5. Exercises

### Exercise 1: URLs for classes

`course-service` manages classes and students. The AI proposes `POST /course-service/v1/addStudentToClass?classId=7&studentId=s9`. Rewrite it for: listing class 7's students, adding s9, adding many students at once, removing s9.

::::deep[Solution to Exercise 1]
```text
GET    /course-service/v1/classes/7/students?limit=20&cursor=...
PUT    /course-service/v1/classes/7/students/s9     # idempotent, 204 whether or not already there
POST   /course-service/v1/classes/7/students        # {"student_ids": ["s1","s2"]}, max 100
DELETE /course-service/v1/classes/7/students/s9     # 204; a repeat 404 is still idempotent
```

Bulk add: choose all-or-nothing (one transaction) for small batches, or per-item results with `ON CONFLICT DO NOTHING` for large ones; document which.
::::

### Exercise 2: Moving to cursors

Back to section 1. Redesign `GET /v1/transactions` so the reconciliation job misses nothing and deep pages stay fast, without breaking old clients right away.

::::deep[Solution to Exercise 2]
- `GET /v1/transactions?limit=50&cursor=<opaque>`, `ORDER BY created_at DESC, id DESC`.
- Index `(account_id, created_at DESC, id DESC)`, since you always filter by account.
- Return `next_cursor` and `has_next` (fetch 51 rows).
- The reconciliation job iterates `id > :last_id` in increasing order.
- Keep `?page=` for a while with a `Deprecation` header, and measure which clients still use it.
::::

## Summary

- Idempotency is about server state, not responses.
- Automatic retries are only safe for idempotent methods or with an Idempotency-Key.
- OFFSET is slow and skips rows; public APIs use cursors.
- Cursors: unique key, matching index, opaque cursor, never trust its contents.
- Sort only through a whitelist, always with an `id` tie-breaker.

Read more: [Async jobs and Idempotency-Key](/en/posts/rest-api-async-job-va-idempotency-key).

## Useful phrases for interviews

- "Strictly speaking, idempotency is about the server's state, not about getting the same response back."
- "We work design-first: the OpenAPI spec gets reviewed before anyone writes a controller."
- "Offset pagination degrades linearly with depth, and it also skips rows when data changes between page loads."
- "We switched to keyset pagination with an opaque cursor and an id tie-breaker, so every page costs the same."
- "When the product insists on page numbers, a deferred join keeps the offset scan on the index instead of on full rows."
- "Sortable fields go through an allowlist; otherwise you're one query parameter away from SQL injection or a full table scan."
- "Putting the service name in a public URL leaks our topology, so the gateway maps resources to services instead."
- "For bulk endpoints we return a result per item and make retries idempotent with an upsert."
