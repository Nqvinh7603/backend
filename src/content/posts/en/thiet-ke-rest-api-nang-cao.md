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

> **Advanced REST API** series: **1. Idempotent methods, URLs and pagination** · [2. Async jobs, Idempotency-Key and API docs](/en/posts/rest-api-async-job-va-idempotency-key)

[REST API design and Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot) covered the basics (URLs, versioning, error format, HTTP caching); this post covers what it takes for an API to "work in production": method semantics, URLs behind a gateway, paginating tables with tens of millions of rows, sorting and relationships. [Part 2](/en/posts/rest-api-async-job-va-idempotency-key) moves on to exporting a 500 MB file, duplicate payment requests and API documentation. Read first: [Web and HTTP](/en/posts/web-va-rest-api) (method semantics, status codes) and [Indexes and query performance](/en/posts/database-phan-3) (why OFFSET is slow).

:::summary
- Idempotent = calling once or N times leaves the **server state** the same; responses may differ (a second DELETE returning 404 is fine).
- PUT and DELETE are idempotent; POST isn't; PATCH isn't guaranteed. Automatic retries are only safe for idempotent methods.
- A service name in the URL lets the gateway route by prefix but leaks internal structure: splitting a service becomes a breaking change.
- OFFSET has two problems: O(offset) cost and **skipped/duplicated rows** when data changes between pages. Trap #1: a sync job that walks page numbers loses data.
- Cursor pagination: unique sort key (add `id`), an index matching the `ORDER BY`, an opaque cursor; the price is no jumping to arbitrary pages.
- A deferred join reads ~10× fewer pages but is still O(offset); on PostgreSQL it only pays off after VACUUM.
- Sorting goes through an allowlist: it blocks SQL injection and full scans.

**Picture it:** OFFSET is "count 100,000 pages of the book, then keep reading"; a cursor is "open the book where the bookmark is".
:::

**At a glance:**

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

**Key idea:** designing the API before coding is far cheaper than fixing it later, because a public API is the hardest thing to change: you don't control the clients.

(The "soft" in software means *easy to change*.) Designing first helps you:

- **Think at a high level**: cover errors, pagination, retries and permissions up front.
- **Fix things cheaply**: changing a line of design beats changing an API a shipped mobile app depends on.
- **Work in parallel**: frontend, mobile and partners build against the contract and a mock server generated from the spec.

Four principles for every API review:

1. **Scalable**: does it still hold when data grows 100×? (OFFSET, synchronous exports and unbounded responses usually break here.)
2. **Consistency**: every service shares the same field names, pagination, error format and error codes.
3. **Inspect every single aspect**: errors, pagination, sorting, authentication, authorisation, idempotency, timeouts, rate limits, payload size.
4. **No one fits all**: only trade-offs that fit a context.

:::tradeoff[Design-first vs code-first OpenAPI]{level=mid}
- **Design-first**: write the OpenAPI spec (YAML) first, review it, then generate server/client stubs or check the code against the spec. Pros: early contract review, the frontend mocks it right away, breaking changes show up in the spec diff. Cons: one more artefact to keep in sync, and you need tooling (openapi-generator, spec checks in CI).
- **Code-first**: write the controllers and generate the spec with springdoc-openapi. Pros: fast, the spec always matches the code. Cons: nobody sees the contract until it's implemented, and internals (class names, fields) leak easily.
- Design-first for public APIs or APIs shared by many teams; code-first is fine for an internal API owned by one team. Either way, run an **OpenAPI diff** in CI to catch breaking changes.
:::

## 2. Safe and idempotent: getting the definitions right

**Key idea:** safe = doesn't change server state; idempotent = sending it once or N times leaves the server in the same final state. Both are about the effect on the server, not about the response.

| Method | Safe | Idempotent | Used for |
| --- | --- | --- | --- |
| GET, HEAD, OPTIONS, TRACE | Yes | Yes | Reading |
| PUT | No | Yes | Replacing a whole resource |
| DELETE | No | Yes | Deleting, disabling |
| POST | No | No | Creating, actions |
| PATCH | No | Not guaranteed | Partial updates |

Writing a log line or bumping a statistics counter doesn't count as "changing state".

:::pitfall[Idempotency is about server state, not identical responses]{level=mid}
The course slide defines idempotent as "the response is the same", which is imprecise: RFC 9110 talks about the *effect on the server*. `DELETE /users/34` returns `204` the first time and `404` the second, but the state is the same (user 34 is gone), so it's still idempotent. `GET /time` returns a different body every time and is still safe and idempotent. Don't force the second DELETE to return `204` just to "be idempotent".
:::

Two nuances that come up in interviews:

- **PATCH isn't forbidden from being idempotent**, it just isn't guaranteed: a JSON Merge Patch `{"age": 34}` is, a JSON Patch saying "increment `balance` by 10" is not.
- **POST can be *made* idempotent** with an Idempotency-Key ([part 2](/en/posts/rest-api-async-job-va-idempotency-key)): the server guarantees it, HTTP doesn't.

Why it matters: clients, proxies, HTTP libraries and service meshes retry automatically on timeouts. Blindly retrying a money-transfer POST creates a second transaction.

## 3. URL conventions and routing through an API gateway

**Key idea:** URLs use plural nouns and a version, following one company-wide convention. A service name at the start of the path keeps gateway routing simple, but it belongs on internal APIs only.

- Nouns, not verbs: `/orders`, not `/createOrder`. Actions outside CRUD become sub-resources: `POST /orders/145/cancellation`.
- Plural nouns for collections: `/users`, `/users/34`.
- Nest URLs to show relationships, at most two levels: `/posts/{post_id}/comments`.
- Version in the path: `/v1/...`.
- **kebab-case for URLs** (`/order-items`), **snake_case for JSON fields** (`total_amount`) or camelCase, as long as it's consistent. The course uses snake_case.

::::deep[A small exercise from the course: URLs behind an API gateway]
An API gateway sits in front of User Service (team A) and Order Service (team B). The first path segment is the service name so the gateway can route by prefix:

| Requirement | Method + URL |
| --- | --- |
| Create an order | `POST /order-service/v1/orders` |
| Get the details of order 145 | `GET /order-service/v1/orders/145` |
| Update only the age of user 34 | `PATCH /user-service/v1/users/34` with body `{"age": 35}` |
| Disable user 34 | `DELETE /user-service/v1/users/34` (even if it's a soft delete underneath) |
::::

:::tradeoff[Service name in public URLs vs gateway mapping]{level=senior}
- **Service name in the path** (`/order-service/v1/orders`): the gateway routes with a single prefix rule and each team owns its namespace. Cons: it exposes your internal topology; when you split or merge services (say, pulling `payment` out of `order-service`), the public URL changes, which is a breaking change.
- **Gateway maps resources** (`/v1/orders` → order-service): URLs stay stable and business-oriented, and internal re-architecture doesn't affect clients. Cons: someone has to maintain the gateway route table, and two teams can fight over a prefix.
- In practice: internal APIs keep the service name; public APIs for mobile or partners are mapped by resource at the gateway or a BFF (a backend dedicated to one kind of client).
:::

[Reverse proxying with Nginx](/en/posts/reverse-proxy-nginx-routing) builds the exercise above with Docker Compose (Nginx strips the service name and forwards `/v1/...`), plus the `proxy_pass` with/without URI mistake and the `X-Forwarded-*` headers.

## 4. Pagination at scale

**Key idea:** OFFSET slows down with page depth and skips rows when data changes. Public APIs use cursors; use OFFSET only when you must "jump to page N", together with a deferred join.

### 4.1. Two parameter styles

**Key idea:** `page`/`size` and `offset`/`limit` have different names but are both offset pagination in SQL.

- `page` + `size`: `GET /users?page=0&size=20`, fits admin screens with page numbers.
- `offset` + `limit`: `GET /events?offset=40&limit=20`, common for infinite scroll, logs and events.

A real, common bug: not **documenting whether `page` starts at 0 or 1**. Spring Data defaults to 0, many frontends assume 1; when they disagree, the first page silently disappears. Always cap `size` (say, 100) and return `400` rather than truncating quietly. In Spring Boot, `spring.data.web.pageable.one-indexed-parameters=true` makes `?page=1` the first page, while `max-page-size` quietly clamps `size` to the cap rather than returning 400 ([the DTOs, responses and validation post](/en/posts/dto-response-va-validation-rest-spring)).

### 4.2. The two problems with `OFFSET`

**Key idea:** OFFSET costs O(offset), and rows deleted or inserted between two calls slide data across page boundaries.

**Problem 1: performance.** `OFFSET 100000 LIMIT 10` reads and throws away 100,000 rows. A `SELECT COUNT(*)` for the page total counts every matching row: neither PostgreSQL nor InnoDB stores a row count, because of MVCC (the database keeps several versions of each row, so every transaction may see a different number of rows).

**Problem 2: resource skipping (missed records).** Tested on PostgreSQL 16, a `users` table with ids 1..200000, 5 rows per page:

```sql
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 0;     -- page 1: 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);                   -- someone deletes two rows from page 1
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 5;     -- page 2: 8,9,10,11,12  (6 and 7 are gone!)
SELECT id FROM users WHERE id > 5 ORDER BY id LIMIT 5; -- keyset: 6,7,8,9,10
```

Rows 6 and 7 slide up onto page 1, which was already read, so they never show up. Inserts at the head do the reverse: items get **duplicated** on the next page. In a feed that's annoying; in a sync job that walks pages, it's **data loss**.

### 4.3. Cursor (keyset) pagination

**Key idea:** instead of "skip N rows", filter for "rows **after** the last row of the previous page". A deep page is as fast as the first one.

```sql
-- index: (created_at DESC, id DESC)
SELECT id, name, created_at
FROM users
WHERE (created_at, id) < (:last_created_at, :last_id)   -- MySQL: use the expanded OR form
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

On the test table this reads exactly 10 rows (`Index Cond: ROW(created_at, id) < ROW(...)`, 0.02 ms) however deep the cursor is. Three requirements:

1. **A unique, stable sort key**: `created_at` can repeat, so add `id` as a tie-breaker (an extra column that breaks ties). Avoid columns that change often (like `updated_at`): rows would jump between pages.
2. **An index that matches** the `ORDER BY` exactly.
3. **An opaque cursor**: return a `next_cursor` string instead of a bare `last_id`, so clients don't depend on internals and the server can change the sort key without a breaking change.

A suggested response: `{"data": [...], "meta": {"next_cursor": "MTc5MzUyNzIwMDAwMDo5ODE", "has_next": true}}`. Fetch `limit + 1` rows to know `has_next` without a `COUNT(*)`. [The Threads-style news feed design](/en/posts/thiet-ke-news-feed-threads) uses exactly this kind of cursor (the id of the last post seen), because new posts inserted at the top make OFFSET return repeats.

Anyone can decode and edit a base64 cursor: the server always re-applies filters and permissions and never trusts the cursor.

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
::::

### 4.4. Deferred join when you're stuck with OFFSET

**Key idea:** paginate over a small index that only returns `id`, then join back for full rows for just those 10 ids. Roughly 10× cheaper, but **still O(offset)**.

Use it when an admin screen needs "jump to page 37" and a cursor won't do. The slide's SQL mixes `USING id` with `JOIN ... ON` and doesn't run; here is a working version:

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

It's cheaper only because it walks the index instead of full rows. On PostgreSQL, before VACUUM, the trick can even be slower.

::::deep[Deferred join measurements on PostgreSQL 16 and the visibility-map trap]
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

**Key idea:** only allow sorting by fields on an **allowlist**, map API field names to real columns, and always append `id` as a tie-breaker.

Syntax: `GET /products?sort=price:asc,name:desc` or `sort=+price,-name`. The allowlist is there for:

- **Security**: column names in `ORDER BY` can't be bound like values; concatenating them is SQL injection.
- **Performance**: every sortable field needs an index; sorting by any column lets clients trigger full scans and filesorts (sorting outside an index) on big tables.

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
Passing `sort` straight from the query string into `ORDER BY` opens the door to SQL/JPQL injection through the column name and to full scans, even through Spring Data's `Sort.by(param)` with a user-supplied property name. Always map through an allowlist, limit the number of sort fields (say, 3), and append `id` as a tie-breaker so pagination doesn't repeat or skip rows when sort values tie.
:::

## 6. Modelling relationships

**Key idea:** express relationships with nested URLs; add one item with `PUT` (idempotent), add many with a bulk endpoint that caps the batch size.

- **1-N**: `GET /articles/123/comments`.
- **N-N** (classes and students): `GET /classes/{class_id}/students`.
- Adding **one** student to a class: the slide uses `POST /classes/{id}/students/{student_id}`. I prefer `PUT`: the URL fully identifies the relationship, and repeating the call changes nothing (exactly idempotent semantics). Removing: `DELETE /classes/{id}/students/{student_id}`.
- Adding **many** students: `POST /classes/{id}/students` with body `{"student_ids": ["s1", "s2", "s3"]}`.

:::tradeoff[Bulk endpoints: all-or-nothing or per-item results]{level=senior}
When you add 3 students and s2 doesn't exist:
- **All-or-nothing** (one transaction, any error rolls everything back): easy to reason about, the client retries the whole batch. Doesn't fit large batches or cases where partial failure is normal.
- **Partial success**: return `207 Multi-Status`, or `200` with a list like `{"student_id": "s2", "status": "NOT_FOUND"}`. Flexible, but the client handles each result and retries must be idempotent (re-adding s1 must not fail), so use upserts or `ON CONFLICT DO NOTHING`.
Whichever you pick, **cap the batch size** (say, 100) and document the behaviour.
:::

## Exercises

### Exercise 1: URLs for a class management system

Task (paraphrased): a `course-service` manages classes and students. Write method + URL for: listing the students of class 7, adding student s9 to class 7, adding several students at once, removing s9 from the class, renaming the class.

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

- Explain why a second DELETE returning 404 is still idempotent, and when PATCH is idempotent.
- Name the two problems with OFFSET and why a sync job that walks page numbers loses data.
- List the three requirements of cursor pagination, and why you never trust data inside the cursor.
- Know when to use a deferred join and why on PostgreSQL it can be slower.
- Know when to keep the service name in the URL and when to let the gateway map resources.

## Interview questions

### Junior

:::interview[What's the difference between safe and idempotent? Give a method that is idempotent but not safe.]{level=junior}
**Safe means not changing server state; idempotent means once or N times ends in the same state. PUT and DELETE are idempotent but not safe.**

Every safe method (GET, HEAD) is idempotent, but not the other way round: PUT and DELETE change data yet repeating them yields the same state. Idempotency doesn't require identical responses: a second DELETE may return 404.
:::

:::interview[Why must you document whether page starts at 0 or 1?]{level=junior}
**Because the two sides default differently (Spring Data starts at 0, many UIs at 1), and a mismatch loses or repeats a page without any error.**

Document it, validate negative values, and cap `size`.
:::

### Mid

:::interview[Why is OFFSET slow on big tables, and what other problem does it have?]{level=mid}
**The database reads and discards every row before the offset, so the cost grows linearly with page depth; and data changing between calls makes rows go missing or repeat.**

A COUNT(*) for the total also scans every matching row. Resource skipping: rows deleted or inserted between two calls slide across page boundaries. For a data-sync job, a missed row is lost data.
:::

:::interview[What does cursor pagination need to be correct?]{level=mid}
**A unique, stable sort key, an index that matches the ORDER BY, and an opaque cursor.**

Add id as a tie-breaker and avoid columns that change often. The cursor is opaque so clients don't depend on internals. The server still re-applies every filter and permission check on each request and never trusts data inside the cursor. The cost is that you can't jump to an arbitrary page.
:::

:::interview[What is a deferred join and when doesn't it help?]{level=mid}
**Paginate over a small index that only returns ids, then join back for full rows for just that page; fewer pages read, but still O(offset).**

It doesn't help when the index can't answer the subquery on its own (so the table is read anyway), or on PostgreSQL when the visibility map hasn't been vacuumed, in which case the index-only scan still visits the heap and can be slower than the plain query.
:::

:::interview[Why allowlist sortable fields?]{level=mid}
**Because column names in ORDER BY can't be bound like parameters, so concatenating them is SQL injection; and sorting by an unindexed column causes a full scan.**

A full scan plus a memory-hungry sort hurts on a big table; an allowlist exposes only indexed fields. Append id as a tie-breaker so the order is deterministic during pagination.
:::

### Senior

:::interview[Should the service name be part of a public URL?]{level=senior}
**Not for public APIs: splitting or merging services changes the URL, which is a breaking change. For internal APIs it's fine.**

A service name in the path lets the gateway route with one prefix rule and each team own its namespace, but it exposes internal structure. I keep service names for internal service-to-service APIs, and map public APIs for mobile or partners by resource at the gateway or a BFF so URLs stay stable and business-oriented.
:::

:::interview[How would you design an endpoint that adds many items at once?]{level=senior}
**Cap the batch size and pick explicit semantics: all-or-nothing in one transaction, or partial success with a result per item.**

All-or-nothing is easy to reason about; the client retries the whole batch. Partial success returns 207, or 200 with a status list; then retries must be idempotent: re-adding an existing item must not fail, so use an upsert or ON CONFLICT DO NOTHING. Document the behaviour and test the failure-in-the-middle case.
:::

:::interview[A mobile screen needs 5 API calls before it can render. How do you handle it?]{level=senior}
**Measure first whether the problem is latency or call count; if it really is slow, add a server-side aggregation layer (a BFF or API composition) that returns exactly what the screen needs and calls the services in parallel.**

- Five sequential calls on a 150 ms RTT mobile network is close to a second of pure waiting; parallel calls over HTTP/2 may be enough if they're independent.
- **BFF** (backend for frontend): a small service owned by the mobile team that calls user, order, promotion... in parallel with a timeout per branch, and degrades the optional parts (`promotions: null`) instead of failing the whole screen.
- **GraphQL** when many screens need different shapes of data; the price is guarding against expensive queries and harder caching.
- Avoid: making core services add one endpoint per screen, which couples the core to the UI.
- Along with it: tracing across branches, caching in the BFF for rarely changing parts, and a fan-out limit so one screen doesn't call 30 services.
:::

## Useful phrases for interviews

- "Strictly speaking, idempotency is about the server's state, not about getting the same response back."
- "We work design-first: the OpenAPI spec gets reviewed before anyone writes a controller."
- "Offset pagination degrades linearly with depth, and it also skips rows when data changes between page loads."
- "We switched to keyset pagination with an opaque cursor and an id tie-breaker, so every page costs the same."
- "When the product insists on page numbers, a deferred join keeps the offset scan on the index instead of on full rows."
- "Sortable fields go through an allowlist; otherwise you're one query parameter away from SQL injection or a full table scan."
- "Putting the service name in a public URL leaks our topology, so the gateway maps resources to services instead."
- "For bulk endpoints we return a result per item and make retries idempotent with an upsert."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
