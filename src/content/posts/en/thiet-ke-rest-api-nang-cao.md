---
title: "Advanced REST API design: idempotent methods, gateway URLs, pagination and sorting"
description: "A reconciliation job walks through every page and still misses two transactions, because rows were deleted between two calls. From there to cursors, the places where page numbers still work, which methods are safe to call again, and what is hard to change once an API is public."
date: 2026-11-18
area: api-web
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [idempotent-method, cursor-pagination, deferred-join, api-gateway, sorting]
---

> **Advanced REST API** series: **1. Idempotent methods, URLs and pagination** · [2. Async jobs, Idempotency-Key and API docs](/en/posts/rest-api-async-job-va-idempotency-key)

:::summary
Paging by page number gets slower as it goes and misses rows when the data changes between two calls. Public APIs and sync jobs should remember the last row they read, which is called a cursor. When the network drops, only GET, PUT and DELETE can be called again without a second thought. Settle service names in URLs and the list of sortable columns early too, because changing them later breaks clients.
:::

::::sheet
### Safe and idempotent HTTP methods
A **safe** method doesn't change server state. An **idempotent** method leaves the same server state whether sent once or many times, even if responses differ.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD | Yes | Yes |
| PUT, DELETE | No | Yes |
| POST, PATCH | No | POST no, PATCH depends on the body |

### Retries on timeout and Idempotency-Key
Clients, proxies, HTTP libraries and service meshes may retry after a timeout. Retrying a money-transfer POST without an Idempotency-Key creates a second transaction.

- A second DELETE returning 404 is still idempotent
- A PATCH with the final value is idempotent, "add 10" isn't
- A POST with an Idempotency-Key is safe to retry

### URLs for an API behind a gateway
URLs use plural nouns, kebab-case and a version. A service name at the start of the path makes gateway routing easy but exposes internal structure.

| Style | Fits |
| --- | --- |
| `/order-service/v1/orders` | Internal APIs |
| `/v1/orders`, gateway maps it | Public, mobile, partner APIs |

### OFFSET makes pagination slow and skips rows
`OFFSET 100000` reads and discards 100,000 rows, so deep pages are slow. Deleting rows between two calls moves later rows into a page already read, so they get skipped.

```sql
... ORDER BY id LIMIT 5 OFFSET 0;  -- 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);
... ORDER BY id LIMIT 5 OFFSET 5;  -- 8..12, 6, 7 lost
... WHERE id > 5 ORDER BY id LIMIT 5; -- 6..10
```

### Cursor pagination and deferred joins
A **cursor** fetches the rows after the last row of the previous page, so deep pages stay fast. To jump to page 37, a **deferred join** reads about 10 times less but still slows with depth.

```mermaid
flowchart TD
  A{"Need to jump to page N?"} -->|"No"| B["Cursor: WHERE (created_at, id) < last"]
  B --> C["Unique sort key, matching index, opaque cursor"]
  A -->|"Yes"| D["Deferred join: ids from the index"]
  D --> E["PostgreSQL needs VACUUM to be fast"]
```

### Column allowlist for the sort parameter
The server sorts only by allowlisted fields, maps field names to real columns and always adds `id` to separate equal rows.

- The allowlist blocks SQL injection through column names
- Allowed columns need an index to avoid full scans
- Every request re-checks filters and permissions

### Remember
- The docs must state whether `page` starts at 0 or 1.
### Interview points
- Which methods are idempotent but not safe? → PUT and DELETE.
- What makes a cursor correct? → A unique sort key, matching index and opaque cursor.
- Should public URLs contain service names? → No, splitting a service would break clients.
### Common mistakes
- A sync job using OFFSET pages misses data when rows are deleted.
- Forcing a second DELETE to return 204, thinking responses must match.
- Sorting by `updated_at`, so rows jump between pages.
::::

A reconciliation job runs every night, calling `GET /transactions?page=N&size=100` from page 0 until there is nothing left. Last night, while it was reading, someone deleted two transactions on the first page. Every row after them moved up two places. The two transactions that should have opened the next page now sat at the end of the page it had just finished, and the job never went back.

The job reported no error, but those two transactions were never reconciled. Meanwhile page 1,500 takes 800 ms, because the database reads 150,000 rows and throws them away to fetch 100.

## Cursor pagination: remember the last row, not the page number

```mermaid
flowchart LR
  O["OFFSET 100000"] --> S["reads and discards 100,000 rows<br/>skips/repeats when data changes"]
  C["cursor: (created_at, id) < (...)"] --> F["reads exactly 10 rows<br/>nothing skipped"]
```

A page number is a position, and positions shift. If the client remembers the last row it read and asks for the rows after it, deletions further up make no difference. The database jumps straight to that spot in the index, so every page is as fast as the first. This is called cursor or keyset pagination.

```java
record Cursor(Instant createdAt, long id) {
    String encode() {
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString((createdAt + "|" + id).getBytes(UTF_8));   // keeps the microseconds
    }
}
static final Map<String, String> SORTABLE = Map.of("price", "p.price", "created_at", "p.created_at");

// index: (account_id, created_at DESC, id DESC)
String sql = """
    SELECT id, amount, created_at FROM transactions
    WHERE account_id = :accountId
      AND (created_at, id) < (:lastCreatedAt, :lastId)   -- MySQL: write the expanded OR form
    ORDER BY created_at DESC, id DESC
    LIMIT :limitPlusOne""";
// page 1 or page 10,000: about 0.02 ms; rows deleted between calls don't hide other rows
```

Getting any of these three points wrong makes a cursor miss rows again. Two transactions can share a `created_at`, so `id` has to come along to separate them. The index must be in the same order as the `ORDER BY`. And don't convert the time to milliseconds when you pack the cursor: PostgreSQL stores microseconds, and the part you cut off is enough for a few rows in that same millisecond to disappear.

Fetch one extra row to know whether there is a next page, and skip the `COUNT(*)`. Return the cursor as `next_cursor` and treat it as a string the client doesn't need to understand, so you can change the sort later without breaking anyone. But anybody can decode Base64, so every request still checks permissions and applies the filters again. Don't put a `tenant_id` in the cursor and trust it.

## Deferred join: a cheaper OFFSET when you need page numbers

A cursor only fetches the next page and can't jump straight to page 37. An admin page with page numbers still needs `OFFSET`, and a deferred join makes it cheaper: page over the index to get ten `id`s first, then fetch the full columns for those ten rows.

```sql
SELECT u.* FROM (
    SELECT id FROM users ORDER BY created_at DESC, id DESC
    LIMIT 10 OFFSET 150000
) page JOIN users u ON u.id = page.id
ORDER BY u.created_at DESC, u.id DESC;
```

Measured on a table of 200,000 rows, this reads about 10 times less. It still slows down as the page number grows, and on PostgreSQL it is only fast once the table has been through `VACUUM`. Don't use it for a job that scans all the data.

## Idempotent methods: safe to retry after a timeout

A timeout doesn't tell you whether the server did the work. HTTP libraries, proxies and service meshes often call again on your behalf, and whether that's safe depends on the method.

A method is idempotent when calling it once or five times leaves the server in the same final state. PUT overwrites everything, so it is. DELETE is as well, even though the second call returns 404, because the word is about the data and says nothing about the response. GET doesn't change anything in the first place. POST creates something new each time, so repeating a transfer sends the money twice, unless there is an `Idempotency-Key` as in [part 2](https://steelreed.com/en/posts/rest-api-async-job-va-idempotency-key/).

PATCH depends on what's inside. `{"age": 34}` gives the same result however often you send it. "Add 10 to the balance" doesn't. When you design one, try to have clients send the final value they want and never the difference.

## URLs, versions and the sort parameter in a public API

When an API changes, an internal client can be fixed right away, but a partner's client may take a year. So write the OpenAPI spec and show it to the people who will use it before you code, then have CI compare the new version with the old one and flag changes that break clients.

URLs use plural nouns with a version: `/v1/orders`. If an action doesn't match any method, turn it into a noun, as in `POST /v1/orders/145/cancellation`. Many teams put the service name in the path, `/order-service/v1/orders`, because it makes routing easy for the gateway. For internal calls that's fine. In a public API, splitting `order-service` in two would force every partner to change code, so let the gateway map `/v1/orders` to whatever is inside.

The `sort` parameter should be settled early too. A column name in `ORDER BY` can't be passed as a bound parameter, and pasting in the client's string creates a SQL injection vulnerability. Keep a map of allowed names like `SORTABLE` above, make sure each of those columns has an index, and always add `id` at the end.

## Exercises

### Exercise 1: REST URLs for classes and students

`course-service` manages classes and students, and only internal services call it. An AI suggests `POST /course-service/v1/addStudentToClass?classId=7&studentId=s9`. Rewrite it for four tasks: list the students of class 7, add s9, add several people at once, remove s9.

::::deep[Solution to Exercise 1]
```text
GET    /course-service/v1/classes/7/students?limit=20&cursor=...
PUT    /course-service/v1/classes/7/students/s9     # idempotent, 204 either way
POST   /course-service/v1/classes/7/students        # {"student_ids": ["s1","s2"]}, max 100
DELETE /course-service/v1/classes/7/students/s9     # 204; a second call's 404 is still idempotent
```

Adding one person is a PUT because the client already knows its address, and if the network drops it can just call again.

Adding several forces a decision: does one bad id cancel the whole batch, or do you add the rest and report each result? For small batches, cancel it all, which is easier to understand. Whichever you choose, put it in the documentation.
::::

### Exercise 2: Move from OFFSET to a cursor without breaking clients

Redesign the `GET /v1/transactions` from the beginning so that the job misses nothing and deep pages stay fast. A few old clients still use `?page=`.

::::deep[Solution to Exercise 2]
Add `GET /v1/transactions?limit=50&cursor=<opaque>`, sorted by `created_at DESC, id DESC`, with the index `(account_id, created_at DESC, id DESC)` because you always filter by account. Return `next_cursor` and `has_next`, fetching 51 rows to find out.

The reconciliation job follows `id > :last_id` in ascending order. Leave the last few minutes for the next run: an `id` is handed out before the commit, so a transaction with a smaller id can still show up later.

Keep `?page=` for a while with a `Deprecation` header, and log who still calls it. Turn it off once nobody does, after writing to the last few personally.
::::

## Useful phrases for interviews

- "Strictly speaking, idempotency is about the server's state, not about getting the same response back."
- "We work design-first: the OpenAPI spec gets reviewed before anyone writes a controller."
- "Offset pagination degrades linearly with depth, and it also skips rows when data changes between page loads."
- "We switched to keyset pagination with an opaque cursor and an id tie-breaker, so every page costs the same."
- "When the product insists on page numbers, a deferred join keeps the offset scan on the index instead of on full rows."
- "Sortable fields go through an allowlist; otherwise you're one query parameter away from SQL injection or a full table scan."
- "Putting the service name in a public URL leaks our topology, so the gateway maps resources to services instead."
- "For bulk endpoints we return a result per item and make retries idempotent with an upsert."
