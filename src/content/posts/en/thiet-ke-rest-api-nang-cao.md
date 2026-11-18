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

[REST API design and Spring Boot](/en/posts/thiet-ke-rest-api-spring-boot) covered the basics: URLs, versioning, error format, HTTP caching. This series picks up where an API that "works" and an API that "works in production" part ways. Part 1 deals with the foundations every API needs: the design mindset, method semantics, URLs behind an API gateway, pagination once tables reach hundreds of thousands or tens of millions of rows, sorting and relationships. [Part 2](/en/posts/rest-api-async-job-va-idempotency-key) walks through two case studies, exporting a 500 MB file and duplicate payment requests, and then how to document an API.

Read first: [Web and HTTP](/en/posts/web-va-rest-api) (method semantics, status codes) and [Indexes and query performance](/en/posts/database-phan-3) (why OFFSET is slow).

## 1. Mindset: design first, code second

Designing the API before writing code pays off in three concrete ways:

- **You think at a high level** about how the system behaves, so you cover most cases up front (errors, pagination, retries, permissions).
- **Fixing it is cheaper**: changing a line in a design doc costs far less than changing an API that a shipped mobile app already depends on.
- **Teams work in parallel**: frontend, mobile and partner teams build against the contract while the backend is still being written; you can even spin up a mock server from the spec.

The "soft" in software means *easy to change*. Good design is what keeps software changeable, and a public API is the hardest part to change because you don't control the clients.

Four principles worth carrying into every API review:

1. **Scalable**: does the design still hold when the data grows 100×? (OFFSET pagination, synchronous exports and unbounded responses usually break here.)
2. **Consistency**: every service follows the same conventions (field names, pagination, error format, error codes). One "odd" API forces every client to write special-case code.
3. **Inspect every single aspect**: errors, pagination, sorting, authentication, authorisation, idempotency, timeouts, rate limits, payload size.
4. **No one fits all**: there is no universally right design, only trade-offs that fit a context.

:::tradeoff[Design-first vs code-first OpenAPI]{level=mid}
- **Design-first**: write the OpenAPI spec (YAML) first, review it, then generate server/client stubs or check the code against the spec. Pros: the contract is reviewed early, the frontend can mock it right away, breaking changes show up clearly in the spec diff. Cons: one more artefact to keep in sync with the code; you need tooling (openapi-generator, spec checks in CI).
- **Code-first**: write the controllers and generate the spec with springdoc-openapi. Pros: fast, and the spec always matches the code. Cons: nobody sees the contract until it's already implemented, and implementation details (class names, internal fields) leak into the API easily.
- Go design-first for public APIs or APIs shared by many teams; code-first is acceptable for an internal API owned by one team. Either way, run an **OpenAPI diff** in CI to catch accidental breaking changes.
:::

## 2. Safe and idempotent: getting the definitions right

| Method | Safe | Idempotent | Used for |
| --- | --- | --- | --- |
| GET, HEAD, OPTIONS, TRACE | Yes | Yes | Reading |
| PUT | No | Yes | Replacing a whole resource |
| DELETE | No | Yes | Deleting, disabling |
| POST | No | No | Creating, actions |
| PATCH | No | Not guaranteed | Partial updates |

- **Safe**: the request does not change server state (semantically; writing a log line or bumping a statistics counter doesn't count).
- **Idempotent**: sending it once or N times leaves the **server state** the same.

:::pitfall[Idempotency is about server state, not identical responses]{level=mid}
The course slide defines idempotent as "the response is the same". That's imprecise: RFC 9110 talks about the *effect on the server*. `DELETE /users/34` returns `204` the first time and `404` the second; the responses differ, but the state is the same (user 34 is gone), so DELETE is still idempotent. Conversely, `GET /time` returns a different body every time and is still safe and idempotent. Getting this wrong leads to bad design, such as forcing the second DELETE to return `204` just to "be idempotent".
:::

Two nuances that come up in interviews:

- **PATCH isn't forbidden from being idempotent**, it just isn't guaranteed to be. A JSON Merge Patch `{"age": 34}` yields `age = 34` no matter how many times you send it, so it is idempotent. A JSON Patch that says "increment `balance` by 10" is not.
- **POST can be *made* idempotent** with an Idempotency-Key (see [part 2](/en/posts/rest-api-async-job-va-idempotency-key)). HTTP doesn't guarantee it; the server does.

Why it matters: clients, proxies, HTTP libraries and service meshes retry automatically on timeouts. Retrying is safe for idempotent methods; blindly retrying a money-transfer POST creates a second transaction.

## 3. URL conventions and routing through an API gateway

Conventions that should be shared company-wide:

- Nouns, not verbs: `/orders`, not `/createOrder`. Actions that don't fit CRUD become sub-resources: `POST /orders/145/cancellation`.
- Plural nouns for collections: `/users`, `/users/34`.
- Nest URLs to show relationships, but no more than two levels: `/posts/{post_id}/comments`.
- Version in the path: `/v1/...`.
- **kebab-case for URLs** (`/order-items`), **snake_case for JSON fields** (`total_amount`), or camelCase, as long as it's consistent. The course uses snake_case.

**A small exercise from the course**: an API gateway sits in front of User Service (team A) and Order Service (team B). The first path segment is the service name so the gateway can route by prefix. Write the method and URL:

| Requirement | Method + URL |
| --- | --- |
| Create an order | `POST /order-service/v1/orders` |
| Get the details of order 145 | `GET /order-service/v1/orders/145` |
| Update only the age of user 34 | `PATCH /user-service/v1/users/34` with body `{"age": 35}` |
| Disable user 34 | `DELETE /user-service/v1/users/34` (even if it's a soft delete underneath) |

:::tradeoff[Service name in public URLs vs gateway mapping]{level=senior}
- **Service name in the path** (`/order-service/v1/orders`): the gateway routes with a single prefix rule, each team owns its namespace, and adding a service barely touches the gateway config. Cons: it exposes your internal topology; when you split or merge services (say, pulling `payment` out of `order-service`), the public URL changes, which is a breaking change.
- **Gateway maps resources** (`/v1/orders` → order-service): URLs stay stable and business-oriented, and internal re-architecture doesn't affect clients. Cons: someone has to maintain the gateway route table, and two teams can fight over a prefix.
- What I usually see: internal service-to-service APIs keep the service name for simplicity; public APIs for mobile or partners are mapped by resource at the gateway or a BFF.
:::

To see prefix routing actually run, [Reverse proxying with Nginx](/en/posts/reverse-proxy-nginx-routing) builds this exact exercise with Docker Compose: Nginx receives `/user-service/v1/users/34` and `/order-service/v1/orders/145`, strips the service name and forwards `/v1/...` to the service behind it. It also explains the most common mistake (`proxy_pass` with or without a URI part) and the `X-Forwarded-*` headers that let a service know the original URL the client called.

## 4. Pagination at scale

### 4.1. Two parameter styles

- `page` + `size`: `GET /users?page=0&size=20`. Fits admin screens with page numbers.
- `offset` + `limit`: `GET /events?offset=40&limit=20`. Common for infinite scroll, logs and events.

Under the hood both are **offset pagination**. One small detail causes real bugs: **document whether `page` starts at 0 or 1**. Spring Data defaults to 0, many frontends assume 1; when two teams disagree, the first page silently disappears. Always cap `size` (say, 100) and return `400` rather than truncating quietly.

### 4.2. The two problems with `OFFSET`

**Problem 1: performance.** `OFFSET 100000 LIMIT 10` makes the database read and throw away 100,000 rows, so the cost is O(offset). Add a `SELECT COUNT(*)` to show the total number of pages and it has to count every matching row: neither PostgreSQL nor InnoDB keeps a stored row count, because under MVCC every transaction may see a different number of rows.

**Problem 2: resource skipping.** I ran this on PostgreSQL 16 with a `users` table holding ids 1..200000 and 5 rows per page:

```sql
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 0;     -- page 1: 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);                   -- someone deletes two rows from page 1
SELECT id FROM users ORDER BY id LIMIT 5 OFFSET 5;     -- page 2: 8,9,10,11,12  (6 and 7 are gone!)
SELECT id FROM users WHERE id > 5 ORDER BY id LIMIT 5; -- keyset: 6,7,8,9,10
```

The two deleted rows let 6 and 7 slide up onto page 1, which the user has already read, so they never see them. The reverse happens with inserts at the head of the list: items get **duplicated** on the next page. In a feed that's annoying; in a job that syncs data to another system by walking pages, it's **data loss**.

### 4.3. Cursor (keyset) pagination

Instead of "skip N rows", filter for "rows **after** the last row of the previous page":

```sql
-- index: (created_at DESC, id DESC)
SELECT id, name, created_at
FROM users
WHERE (created_at, id) < (:last_created_at, :last_id)   -- MySQL: use the expanded OR form
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

On the test table this reads exactly 10 rows (`Index Cond: ROW(created_at, id) < ROW(...)`, 0.02 ms) however deep the cursor is. Three requirements for doing it right:

1. **The sort key must be unique and stable**: `created_at` can repeat, so add `id` as a tie-breaker. Sorting by a column that changes often (like `updated_at`) lets a row jump back and forth between pages.
2. **An index that matches** the `ORDER BY` exactly.
3. **An opaque cursor**: hand the client a `next_cursor` string, not a bare `last_id`. The client doesn't depend on internals, and the server can change the sort key without a breaking change.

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

A suggested response: `{"data": [...], "meta": {"next_cursor": "MTc5MzUyNzIwMDAwMDo5ODE", "has_next": true}}`. Fetch `limit + 1` rows to know `has_next` without a `COUNT(*)`.

:::pitfall[Base64 is not encryption: clients can edit the cursor]{level=senior}
A base64 cursor is only "opaque" as a contract; anyone can decode and modify it. If it only carries a position (`created_at`, `id`), that's fine, because the server re-applies every filter and permission check on each request. It becomes dangerous when you stuff filters or a `tenant_id` into the cursor and trust them: edit the cursor and you're reading another tenant's data. Either keep authorisation conditions out of the cursor, or sign it with an HMAC and reject tampered cursors. It's also wise to let cursors expire when you change their format.
:::

### 4.4. Deferred join when you're stuck with OFFSET

An admin screen that needs "jump to page 37" can't use a cursor. The **deferred join** trick: paginate over a small index that only returns `id`, then join back to fetch full rows for just those 10 ids. The slide's SQL mixes `USING id` with `JOIN ... ON` and doesn't run; here is a working version:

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

Measured on PostgreSQL 16, 200,000 rows each with a 500-byte `bio` column, index `(created_at DESC, id DESC)`, after `VACUUM`:

| Query | Main plan node | Buffers read |
| --- | --- | --- |
| `SELECT * ... LIMIT 10 OFFSET 150000` | Index Scan, fetches 150,010 full rows from the heap | ~11,900 pages |
| Deferred join | Index Only Scan (Heap Fetches: 0) + 10 PK lookups | ~1,200 pages |

Roughly 10× fewer pages, but it's **still O(offset)**: it's only cheaper because it walks the index instead of full rows.

:::pitfall[On PostgreSQL a deferred join only pays off once the visibility map is vacuumed]{level=senior}
A deferred join relies on an **index-only scan**. PostgreSQL indexes carry no visibility information, so an index-only scan can skip the heap only for pages the visibility map marks as "all-visible". I ran it right after loading the data (before any VACUUM): the plan said `Heap Fetches: 150010` and the deferred join was actually **slower** than plain OFFSET (12 ms vs 5 ms). After `VACUUM ANALYZE` it showed `Heap Fetches: 0` and read about 10× fewer pages. On a heavily updated table don't assume the trick always helps; measure it with `EXPLAIN (ANALYZE, BUFFERS)`. MySQL InnoDB doesn't have this issue, because secondary indexes always contain the primary key and can be read directly.
:::

:::tradeoff[Return a total count or not]{level=mid}
- **Exact `total`**: the UI can render "page 1 of 523". Cost: an extra `COUNT(*)` scanning every matching row, on every request; on a big table it can be slower than the data query itself.
- **Only `has_next`** (fetch `limit + 1` rows): cheap, enough for infinite scroll and a "Next" button.
- **An estimate**: PostgreSQL's `reltuples` in `pg_class` or the row estimate from `EXPLAIN`; show "about 52,000 results" like search engines do.
- **A capped count**: `SELECT count(*) FROM (SELECT 1 FROM ... LIMIT 10001) t`, rendered as "10,000+".
Default for public APIs: `has_next` + cursor. Admin screens that need page numbers get a capped count or a cached count.
:::

## 5. Sorting and filtering

Common syntax: `GET /products?sort=price:asc,name:desc` or `sort=+price,-name`. The key point is an **allowlist**: only allow sorting by fields you've defined, for two reasons.

- **Security**: column names in `ORDER BY` can't be bound like values, and concatenating them is SQL injection.
- **Performance**: every sortable field should have a suitable index; letting clients sort by any column hands them the power to trigger full scans and filesorts on big tables.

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

:::pitfall[Sorting by arbitrary fields is an injection hole and a full scan]{level=mid}
Passing `sort` straight from the query string into `ORDER BY` (including through Spring Data's `Sort.by(param)` with a user-supplied property name) opens two risks: SQL/JPQL injection through the column name, and clients sorting by unindexed columns, which forces the database to scan the whole table and sort it. Always map API field names to columns through an allowlist, limit the number of sort fields, and append `id` as a tie-breaker so pagination doesn't repeat or skip rows when sort values tie.
:::

## 6. Modelling relationships

- **1-N**: `GET /articles/123/comments`.
- **N-N** (classes and students): `GET /classes/{class_id}/students`.
- Adding **one** student to a class: the slide uses `POST /classes/{id}/students/{student_id}`. I prefer `PUT`: the URL fully identifies the relationship, and "make sure student s1 is in the class" gives the same result no matter how often you call it, which is exactly idempotent semantics. Removing: `DELETE /classes/{id}/students/{student_id}`.
- Adding **many** students: `POST /classes/{id}/students` with body `{"student_ids": ["s1", "s2", "s3"]}`.

:::tradeoff[Bulk endpoints: all-or-nothing or per-item results]{level=senior}
When you add 3 students and s2 doesn't exist:
- **All-or-nothing** (one transaction, any error rolls everything back): easy to reason about, the client just retries the whole batch. Doesn't fit large batches or cases where partial failure is normal.
- **Partial success**: process each item and return `207 Multi-Status`, or `200` with a list like `{"student_id": "s2", "status": "NOT_FOUND"}`. Flexible, but the client has to handle each result, and retries must be idempotent (re-adding s1 must not fail), so use upserts or `ON CONFLICT DO NOTHING` in the database.
Whichever you pick, **cap the batch size** (say, 100) and document the behaviour.
:::

## Exercises

### Exercise 1: URLs for a class management system

Task (paraphrased): a `course-service` manages classes and students. Write method + URL for: listing the students of class 7, adding student s9 to class 7, adding several students at once, removing s9 from the class, renaming the class.

Solution:

```text
GET    /course-service/v1/classes/7/students?limit=20&cursor=...
PUT    /course-service/v1/classes/7/students/s9          # idempotent, 204 whether or not s9 was there
POST   /course-service/v1/classes/7/students             # {"student_ids": ["s1","s2"]}, max 100
DELETE /course-service/v1/classes/7/students/s9          # 204; a repeat may return 204 or 404, both fine
PATCH  /course-service/v1/classes/7                      # {"name": "Advanced Java K12"}
```

A senior would also ask: what do we return when the class is full (`409` or `422` with a clear `type`), and is the bulk add all-or-nothing or per item?

### Exercise 2: Move a transaction list API to cursors

Task: `GET /v1/transactions?page=&size=` is slow on deep pages and the reconciliation job misses transactions. Redesign it.

Solution: `GET /v1/transactions?limit=50&cursor=<opaque>`; sort `ORDER BY created_at DESC, id DESC`; index `(account_id, created_at DESC, id DESC)` because we always filter by account; cursor = base64 of `created_at|id`; return `next_cursor` and `has_next` (fetch 51 rows). The reconciliation job should iterate by an increasing key (`id > :last_id`), not by page number. Keep the old API around for a while and flag it with a `Deprecation` header.

## Interview questions

### Junior

:::interview[What's the difference between safe and idempotent? Give a method that is idempotent but not safe.]{level=junior}
Safe: doesn't change server state (GET, HEAD). Idempotent: calling it once or N times leaves the server in the same final state. Every safe method is idempotent, but not the other way round: PUT and DELETE change data (not safe) yet repeating them yields the same state. Idempotency doesn't require identical responses: a second DELETE may return 404.
:::

:::interview[Why must you document whether page starts at 0 or 1?]{level=junior}
Because the two sides default differently (Spring Data starts at 0, many UIs start at 1). A mismatch loses the first page or repeats a page without any error to warn you. Document it, validate negative values, and cap `size`.
:::

### Mid

:::interview[Why is OFFSET slow on big tables, and what other problem does it have?]{level=mid}
The database has to read and discard every row before the offset, so the cost grows linearly with page depth; a COUNT(*) for the total also scans every matching row. The second problem is resource skipping: rows deleted or inserted between two calls slide across page boundaries, so some rows are missed or repeated. For a data-sync job, a missed row is lost data.
:::

:::interview[What does cursor pagination need to be correct?]{level=mid}
A unique, stable sort key (add id as a tie-breaker, avoid columns that change often), an index that matches the ORDER BY, and an opaque cursor so clients don't depend on internals. The server still re-applies every filter and permission check on each request and never trusts data inside the cursor. The cost is that you can't jump to an arbitrary page.
:::

:::interview[What is a deferred join and when doesn't it help?]{level=mid}
You paginate over a small index that only returns ids (an index-only scan), then join back to the table to fetch full rows for just that page. It reduces the number of data pages read, but it's still O(offset). It doesn't help when the index can't answer the subquery on its own (so the table is read anyway), or on PostgreSQL when the visibility map hasn't been vacuumed, in which case the index-only scan still visits the heap and can be slower than the plain query.
:::

:::interview[Why allowlist sortable fields?]{level=mid}
Column names in ORDER BY can't be bound like parameters, so concatenating them is SQL injection. And sorting a big table by an unindexed column means a full scan plus a memory-hungry sort; an allowlist lets you expose only indexed fields. Append id as a tie-breaker so the order is deterministic during pagination.
:::

### Senior

:::interview[Should the service name be part of a public URL?]{level=senior}
A service name in the path lets the gateway route with one prefix rule and lets each team own its namespace, but it exposes internal structure: split or merge services and the public URL changes, which is a breaking change. I keep service names for internal service-to-service APIs, and map public APIs for mobile or partners by resource at the gateway or a BFF so URLs stay stable and business-oriented.
:::

:::interview[How would you design an endpoint that adds many items at once?]{level=senior}
Cap the batch size and pick explicit semantics: all-or-nothing in one transaction (easy to reason about, the client retries the whole batch) or partial success with a result per item (207, or 200 with a status list). With partial success, retries must be idempotent: re-adding an existing item must not fail, so use an upsert or ON CONFLICT DO NOTHING. Document the behaviour and test the failure-in-the-middle case.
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
