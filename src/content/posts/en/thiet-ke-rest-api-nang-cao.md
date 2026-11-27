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
- Idempotent = once or N times leaves the **server state** the same; responses may differ (a second DELETE returning 404 is fine).
- PUT and DELETE are idempotent; POST isn't; PATCH isn't guaranteed. Automatic retries are only safe for idempotent methods.
- A service name in the URL lets the gateway route by prefix but leaks internal structure: splitting a service becomes a breaking change.
- OFFSET costs O(offset) and **skips/duplicates rows** when data changes. Trap #1: a sync job that walks page numbers loses data.
- Cursor: unique sort key (add `id`), an index matching the `ORDER BY`, an opaque cursor; the price is no jumping to arbitrary pages.
- A deferred join reads ~10× fewer pages but is still O(offset); on PostgreSQL it only pays off after VACUUM.
- Sorting goes through an allowlist: it blocks SQL injection and full scans.

**Picture it:** OFFSET is "count 100,000 pages of the book, then keep reading"; a cursor is "open the book where the bookmark is".
:::

**Summary diagram:**

```mermaid
mindmap
  root((Advanced REST API))
    Idempotency
      PUT, DELETE are idempotent
      POST not, PATCH not guaranteed
      Retry only idempotent calls
    URLs
      Service name only internally
    Pagination
      OFFSET slow, skips rows
      Cursor: rows after last one
      Deferred join still offset-bound
    Sort via whitelist
```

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

## 1. Mindset: design first, code second

**Key idea:** a public API is the hardest thing to change because you don't control the clients, so designing first is cheaper than fixing later.

| Review principle | Question |
| --- | --- |
| **Scalable** | Does it still hold when data grows 100×? |
| **Consistency** | Do all services share field names, pagination, error codes? |
| **Inspect every single aspect** | Have errors, permissions, idempotency, timeouts, rate limits been covered? |
| **No one fits all** | Does this trade-off fit the context? |

:::tradeoff[Design-first vs code-first OpenAPI]{level=mid}
Design-first (spec OpenAPI first, review, generate stubs) for public APIs or many teams; code-first (generate the spec with springdoc-openapi) is fine for an internal API owned by one team. Either way, run an **OpenAPI diff** in CI.
:::

::::deep[Why design first]
- Design-first: write the OpenAPI spec (YAML), review it, then generate server/client stubs or check the code against the spec. Pros: early contract review, the frontend mocks it right away, breaking changes show up in the spec diff. Cons: one more artefact to keep in sync, and you need tooling (openapi-generator, spec checks in CI).
- Code-first: write the controllers and generate the spec. Pros: fast, the spec always matches the code. Cons: nobody sees the contract until it's implemented, and internals (class names, fields) leak easily. The OpenAPI diff catches breaking changes.
- Scalable: OFFSET, synchronous exports and unbounded responses usually break here. Consistency includes the error format. Inspect every single aspect covers errors, pagination, sorting, authentication, authorisation, idempotency, timeouts, rate limits, payload size. No one fits all: only trade-offs that fit a context.
- (The "soft" in software means *easy to change*.)
- Think at a high level: cover errors, pagination, retries and permissions up front.
- Fix things cheaply: changing a line of design beats changing an API a shipped mobile app depends on.
- Work in parallel: frontend, mobile and partners build against the contract and a mock server generated from the spec.
::::

## 2. Safe and idempotent: getting the definitions right

**Key idea:** safe = doesn't change server state; idempotent = once or N times leaves the same final state. Both are about the server, not the response.

| Method | Safe | Idempotent | Used for |
| --- | --- | --- | --- |
| GET, HEAD, OPTIONS, TRACE | Yes | Yes | Reading |
| PUT | No | Yes | Replacing a whole resource |
| DELETE | No | Yes | Deleting, disabling |
| POST | No | No | Creating, actions |
| PATCH | No | Not guaranteed | Partial updates |

:::pitfall[Idempotency is about server state, not identical responses]{level=mid}
RFC 9110 talks about the *effect on the server*: `DELETE /users/34` returns `204`, then `404`, and user 34 is still gone, so it's idempotent. Don't force the second DELETE to return `204`.
:::

- **PATCH**: a JSON Merge Patch `{"age": 34}` is idempotent, "increment `balance` by 10" is not.
- **POST** can be made idempotent with an Idempotency-Key ([part 2](/en/posts/rest-api-async-job-va-idempotency-key)); proxies and service meshes retry, and retrying a money-transfer POST without a key is a second transaction.

::::deep[More on safe and idempotent]
- Writing a log line or bumping a statistics counter doesn't count as "changing state".
- You often see idempotent defined as "the response is the same", which is imprecise. `GET /time` returns a different body every time and is still safe and idempotent.
- PATCH isn't forbidden from being idempotent, it just isn't guaranteed. Clients retry automatically on timeouts.
- POST made idempotent with a key is the server's guarantee, not HTTP's. HTTP libraries retry too.
::::

## 3. URL conventions and routing through an API gateway

**Key idea:** plural nouns, a version, one company-wide convention; a service name at the start of the path belongs on internal APIs only.

| Convention | Example |
| --- | --- |
| Nouns, not verbs | `/orders`, not `/createOrder`; `POST /orders/145/cancellation` |
| Plural, nested at most two levels | `/users/34`, `/posts/{post_id}/comments` |
| Version in the path | `/v1/...` |
| **kebab-case** for URLs, **snake_case** (or camelCase) for JSON | `/order-items`, `total_amount` |

::::deep[A small exercise: URLs behind an API gateway]
An API gateway sits in front of User Service (team A) and Order Service (team B). The first path segment is the service name so the gateway can route by prefix:

| Requirement | Method + URL |
| --- | --- |
| Create an order | `POST /order-service/v1/orders` |
| Get the details of order 145 | `GET /order-service/v1/orders/145` |
| Update only the age of user 34 | `PATCH /user-service/v1/users/34` with body `{"age": 35}` |
| Disable user 34 | `DELETE /user-service/v1/users/34` (even if it's a soft delete underneath) |
::::

:::tradeoff[Service name in public URLs vs gateway mapping]{level=senior}
`/order-service/v1/orders` needs only one prefix rule but exposes your internal topology: pulling `payment` out of `order-service` is a breaking change. `/v1/orders` → order-service keeps URLs stable, at the cost of maintaining a route table. Internal APIs keep the service name; public APIs are mapped at the gateway or a BFF (a backend dedicated to one kind of client).
:::

::::deep[URL and gateway notes]
- Actions outside CRUD become sub-resources. What matters is consistent field naming; this post uses snake_case. Nest URLs to show relationships.
- Service name in the path: each team owns its namespace. Gateway mapping by resource: business-oriented URLs, but two teams can fight over a prefix; internal re-architecture doesn't affect clients. Public APIs are for mobile or partners.
- [Reverse proxying with Nginx](/en/posts/reverse-proxy-nginx-routing) builds the exercise above with Docker Compose (Nginx strips the service name and forwards `/v1/...`), plus the `proxy_pass` with/without URI mistake and the `X-Forwarded-*` headers.
::::

## 4. Pagination at scale

**Key idea:** public APIs use cursors; use OFFSET only when you must "jump to page N", together with a deferred join.

### 4.1. Two parameter styles

`page` + `size` (`GET /users?page=0&size=20`, admin screens) and `offset` + `limit` (`GET /events?offset=40&limit=20`, infinite scroll, logs) are both offset pagination in SQL.

Common bug: not **documenting whether `page` starts at 0 or 1** (Spring Data defaults to 0, many frontends assume 1). Cap `size` (say, 100) and return `400`.

### 4.2. The two problems with `OFFSET`

**Performance**: `OFFSET 100000 LIMIT 10` reads and throws away 100,000 rows; a `SELECT COUNT(*)` counts every matching row.

**Resource skipping**: tested on PostgreSQL 16, a `users` table with ids 1..200000, 5 rows per page:

```sql
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 0;     -- page 1: 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);                   -- someone deletes two rows from page 1
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 5;     -- page 2: 8,9,10,11,12  (6 and 7 are gone!)
SELECT id FROM users WHERE id > 5 ORDER BY id LIMIT 5; -- keyset: 6,7,8,9,10
```

Rows 6 and 7 slide onto page 1, already read; inserts at the head do the reverse and rows get **duplicated**. For a sync job that walks pages, it's **data loss**.

::::deep[Parameter styles and OFFSET details]
- In Spring Boot, `spring.data.web.pageable.one-indexed-parameters=true` makes `?page=1` the first page, while `max-page-size` quietly clamps `size` to the cap rather than returning 400 ([the DTOs, responses and validation post](/en/posts/dto-response-va-validation-rest-spring)). A 0/1 mismatch makes the first page silently disappear; don't truncate `size` quietly.
- OFFSET costs O(offset). Neither PostgreSQL nor InnoDB stores a row count, because of MVCC (the database keeps several versions of each row, so every transaction may see a different number of rows).
- Example `/users`. Resource skipping means missed records when rows are deleted or inserted between two calls. In a feed it's merely annoying.
::::

### 4.3. Cursor (keyset) pagination

Filter for "rows **after** the last row of the previous page": a deep page is as fast as the first.

```sql
-- index: (created_at DESC, id DESC)
SELECT id, name, created_at
FROM users
WHERE (created_at, id) < (:last_created_at, :last_id)   -- MySQL: use the expanded OR form
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

| Requirement | Why |
| --- | --- |
| Unique, stable sort key | Add an `id` tie-breaker; avoid often-changed columns like `updated_at` |
| Index matching the `ORDER BY` | Reads exactly 10 rows, 0.02 ms |
| Opaque cursor | Return `next_cursor`, not `last_id`: changing the sort key isn't breaking |

Response: `{"data": [...], "meta": {"next_cursor": "MTc5MzUyNzIwMDAwMDo5ODE", "has_next": true}}`, fetching `limit + 1` rows to know `has_next`. Never trust the cursor: always re-apply filters and permissions.

::::deep[Java code to encode/decode the cursor, and the base64 trap]

```java
record Cursor(Instant createdAt, long id) {
    String encode() {
        String raw = createdAt.toEpochMilli() + ":" + id;
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString(raw.getBytes(StandardCharsets.UTF_8));
    }

    static Cursor decode(String token) {
        try {
            String raw = new String(Base64.getUrlDecoder().decode(token), StandardCharsets.UTF_8);
            String[] parts = raw.split(":", 2);
            return new Cursor(Instant.ofEpochMilli(Long.parseLong(parts[0])), Long.parseLong(parts[1]));
        } catch (RuntimeException e) {
            throw new IllegalArgumentException("invalid cursor"); // map to 400, don't let it become a 500
        }
    }
}
```

:::pitfall[Base64 is not encryption: clients can edit the cursor]{level=senior}
A base64 cursor is only "opaque" as a contract; anyone can decode and modify it. If it only carries a position (`created_at`, `id`), that's fine, because the server re-applies every filter and permission check on each request. It's dangerous to stuff filters or a `tenant_id` into the cursor and trust them: edit the cursor and you read another tenant's data. The fix: keep authorisation conditions out of the cursor, or sign it with an HMAC and reject tampered ones; let cursors expire when you change their format.
:::
- `created_at` can repeat, so `id` is needed. The plan on the test table: `Index Cond: ROW(created_at, id) < ROW(...)`, however deep the cursor is. The server can change the sort key without a breaking change.
- A tie-breaker is an extra column that breaks ties; often-changed columns make rows jump between pages. An opaque cursor keeps clients from depending on internals. Fetching `limit + 1` avoids a `COUNT(*)`.
- [The Threads-style news feed design](/en/posts/thiet-ke-news-feed-threads) uses exactly this kind of cursor (the id of the last post seen), because new posts inserted at the top make OFFSET return repeats.
- Anyone can decode and edit a base64 cursor.
::::

### 4.4. Deferred join when you're stuck with OFFSET

Paginate over a small index that only returns `id`, then join back for full rows for just those 10: ~10× cheaper but **still O(offset)**. Use it when an admin screen needs "jump to page 37".

```sql
-- runs on both PostgreSQL and MySQL
SELECT u.*
FROM (
    SELECT id FROM users
    ORDER BY created_at DESC, id DESC
    LIMIT 10 OFFSET 150000
) AS page
JOIN users u USING (id)
ORDER BY u.created_at DESC, u.id DESC;   -- a join doesn't preserve order, so sort again
```

::::deep[Deferred join measurements on PostgreSQL 16 and the visibility-map trap]
A common mistake is SQL that mixes `USING id` with `JOIN ... ON`, which doesn't run; the version above runs on both PostgreSQL and MySQL. It's cheaper only because it walks the index instead of full rows; on PostgreSQL, before VACUUM, it can even be slower.

200,000 rows, each with a 500-byte `bio` column, index `(created_at DESC, id DESC)`, after `VACUUM`:

| Query | Main plan node | Buffers read |
| --- | --- | --- |
| `SELECT * ... LIMIT 10 OFFSET 150000` | Index Scan, fetches 150,010 full rows from the heap | ~11,900 pages |
| Deferred join | Index Only Scan (Heap Fetches: 0) + 10 PK lookups | ~1,200 pages |

:::pitfall[On PostgreSQL a deferred join only pays off once the visibility map is vacuumed]{level=senior}
A deferred join relies on an **index-only scan** (answering from the index alone, without reading the table). PostgreSQL indexes carry no visibility information, so an index-only scan can skip the heap only for pages the visibility map marks as "all-visible". I ran it right after loading the data (before any VACUUM): the plan said `Heap Fetches: 150010` and the deferred join was actually **slower** than plain OFFSET (12 ms vs 5 ms). After `VACUUM ANALYZE` it showed `Heap Fetches: 0` and read about 10× fewer pages.

On a heavily updated table don't assume the trick always helps; measure it with `EXPLAIN (ANALYZE, BUFFERS)`. MySQL InnoDB doesn't have this issue, because secondary indexes always contain the primary key and can be read directly.
:::
::::

A page total costs a `COUNT(*)` on every request; the default for public APIs is `has_next` + cursor.

::::deep[Ways to return a page total]
:::tradeoff[Return a total count or not]{level=mid}
- **Exact `total`**: the UI can render "page 1 of 523". Cost: an extra `COUNT(*)` scanning every matching row on every request, sometimes slower than the data query itself.
- **Only `has_next`** (fetch `limit + 1` rows): cheap, enough for infinite scroll and a "Next" button.
- **An estimate**: PostgreSQL's `reltuples` in `pg_class` or the row estimate from `EXPLAIN`; show "about 52,000 results" like search engines do.
- **A capped count**: `SELECT count(*) FROM (SELECT 1 FROM ... LIMIT 10001) t`, rendered as "10,000+".
Default for public APIs: `has_next` + cursor. Admin screens that need page numbers get a capped count or a cached count.
:::
::::

## 5. Sorting and filtering

**Key idea:** only sort by fields on an **allowlist**, map API field names to real columns, always append an `id` tie-breaker.

Syntax `GET /products?sort=price:asc,name:desc` or `sort=+price,-name`. Allowlist because column names in `ORDER BY` can't be bound like values (concatenating is injection), and every sortable field needs an index.

::::deep[Java code: building ORDER BY from an allowlist]
```java
static final Map<String, String> SORTABLE = Map.of(
        "price", "p.price", "name", "p.name", "created_at", "p.created_at");

static String orderBy(String sort) {
    if (sort == null || sort.isBlank()) return "p.created_at DESC, p.id DESC";
    String[] items = sort.split(",");
    if (items.length > 3) throw new IllegalArgumentException("too many sort fields");
    StringJoiner sql = new StringJoiner(", ");
    for (String item : items) {
        String[] kv = item.trim().split(":");
        String column = SORTABLE.get(kv[0]);   // API field name -> real column
        if (column == null) throw new IllegalArgumentException("unsupported sort field: " + kv[0]);
        String dir = kv.length > 1 ? kv[1].toLowerCase(Locale.ROOT) : "asc";
        if (!dir.equals("asc") && !dir.equals("desc")) throw new IllegalArgumentException("bad direction: " + dir);
        sql.add(column + " " + dir.toUpperCase(Locale.ROOT));
    }
    return sql.add("p.id ASC").toString();   // tie-breaker: the order is always deterministic
}
// orderBy("price:desc,name") -> "p.price DESC, p.name ASC, p.id ASC"
```
::::

:::pitfall[Sorting by arbitrary fields is an injection hole and a full scan]{level=mid}
Passing `sort` straight into `ORDER BY`, even through Spring Data's `Sort.by(param)`, opens the door to injection and full scans. Map through an allowlist, limit the number of fields (say, 3), append an `id` tie-breaker.
:::

## 6. Modelling relationships

**Key idea:** express relationships with nested URLs; add one item with `PUT` (idempotent), add many with a bulk endpoint that caps the batch size.

| Job | Endpoint |
| --- | --- |
| 1-N, N-N | `GET /articles/123/comments`, `GET /classes/{class_id}/students` |
| Add, remove **one** | `PUT` / `DELETE /classes/{id}/students/{student_id}` |
| Add **many** | `POST /classes/{id}/students` body `{"student_ids": ["s1", "s2", "s3"]}` |

:::tradeoff[Bulk endpoints: all-or-nothing or per-item results]{level=senior}
When you add 3 students and s2 doesn't exist:

| | All-or-nothing | Partial success |
| --- | --- | --- |
| How | One transaction, any error rolls everything back | `207 Multi-Status`, or `200` with `{"student_id": "s2", "status": "NOT_FOUND"}` |
| Fits | Small batches, the client retries the whole batch | Large batches; retries must be idempotent (`ON CONFLICT DO NOTHING`) |

Whichever you pick, **cap the batch size** (say, 100) and document the behaviour.
:::

::::deep[Why PUT for a single item]
- A common choice is `POST /classes/{id}/students/{student_id}`. I prefer `PUT`: the URL fully identifies the relationship, and repeating the call changes nothing (exactly idempotent semantics).
- 1-N example: articles and comments; N-N example: classes and students. Removing with `DELETE` is also safe to repeat.
- All-or-nothing is easy to reason about; it doesn't fit large batches or cases where partial failure is normal. Partial success uses upserts or `ON CONFLICT DO NOTHING`.
- Partial success is flexible, but the client handles each result; re-adding s1 must not fail.
::::

## Exercises

### Exercise 1: URLs for a class management system

Task: a `course-service` manages classes and students. Write method + URL for: listing the students of class 7, adding student s9 to class 7, adding several students at once, removing s9 from the class, renaming the class.

::::deep[Solution to exercise 1]
```text
GET    /course-service/v1/classes/7/students?limit=20&cursor=...
PUT    /course-service/v1/classes/7/students/s9          # idempotent, 204 whether or not s9 was there
POST   /course-service/v1/classes/7/students             # {"student_ids": ["s1","s2"]}, max 100
DELETE /course-service/v1/classes/7/students/s9          # 204; a repeat may return 204 or 404, both fine
PATCH  /course-service/v1/classes/7                      # {"name": "Advanced Java K12"}
```

A senior would also ask: what do we return when the class is full (`409` or `422` with a clear `type`), and is the bulk add all-or-nothing or per item?
::::

### Exercise 2: Move a transaction list API to cursors

Task: `GET /v1/transactions?page=&size=` is slow on deep pages and the reconciliation job misses transactions. Redesign it.

::::deep[Solution to exercise 2]
- `GET /v1/transactions?limit=50&cursor=<opaque>`; sort `ORDER BY created_at DESC, id DESC`.
- Index `(account_id, created_at DESC, id DESC)` because we always filter by account.
- Cursor = base64 of `created_at|id`; return `next_cursor` and `has_next` (fetch 51 rows).
- The reconciliation job iterates by an increasing key (`id > :last_id`), not by page number.
- Keep the old API for a while and flag it with a `Deprecation` header.
::::

## Remember

- [ ] A second DELETE returning 404 is still idempotent; when PATCH is idempotent.
- [ ] The two problems with OFFSET, and why a page-number sync job loses data.
- [ ] The three requirements of cursor pagination; never trust data inside the cursor.
- [ ] When to use a deferred join, and why it can be slower on PostgreSQL.
- [ ] When to keep the service name in the URL, when the gateway maps by resource.
- [ ] Sort only through an allowlist, always with an `id` tie-breaker.

Further reading for the AI era: [Tool calling and agents in the backend](/en/posts/goi-tool-va-agent-trong-backend), designing LLM tools like public APIs.

## Useful phrases for interviews

- "Strictly speaking, idempotency is about the server's state, not about getting the same response back."
- "We work design-first: the OpenAPI spec gets reviewed before anyone writes a controller."
- "Offset pagination degrades linearly with depth, and it also skips rows when data changes between page loads."
- "We switched to keyset pagination with an opaque cursor and an id tie-breaker, so every page costs the same."
- "When the product insists on page numbers, a deferred join keeps the offset scan on the index instead of on full rows."
- "Sortable fields go through an allowlist; otherwise you're one query parameter away from SQL injection or a full table scan."
- "Putting the service name in a public URL leaks our topology, so the gateway maps resources to services instead."
- "For bulk endpoints we return a result per item and make retries idempotent with an upsert."
