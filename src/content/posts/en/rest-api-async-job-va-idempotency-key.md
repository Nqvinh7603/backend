---
title: "Advanced REST API design: async exports, Idempotency-Key and API documentation"
description: "Senior-level REST API design, part 2: exporting a 500 MB file with an async job (polling, signed webhooks, presigned URLs), stopping duplicate payments with an Idempotency-Key, a response envelope with 6-digit error codes, and writing API docs plus an API map."
date: 2026-11-18
area: api-web
level: senior
kind: concept
series: backend-advanced
tags: [idempotency-key, async-job, webhook, response-envelope, api-documentation]
---

> **Advanced REST API** series: [1. Idempotent methods, URLs and pagination](/en/posts/thiet-ke-rest-api-nang-cao) · **2. Async jobs, Idempotency-Key and API docs**

Two things a synchronous API can't do: an operation that takes minutes (a 500 MB export) and one that must never run twice (a retried payment); plus envelopes, error codes and API docs. Read first: [part 1](/en/posts/thiet-ke-rest-api-nang-cao) and [Web and HTTP](/en/posts/web-va-rest-api) (status codes 202, 303, 409, 410).

:::summary
- Work longer than a gateway timeout (often 60 seconds) becomes an async job: `202` + `Location`, poll status, download via presigned URL.
- The worker streams from the database and uploads in parts: memory stays flat however big the file is.
- Sign webhooks with an HMAC over the raw body + timestamp; dedupe on `event_id`; keep a status API.
- A UNIQUE constraint isn't enough: a retry gets **the original response**; different body → `422`; in progress → `409`.
- 6-digit error code = HTTP status + business sequence number; the prefix always matches the real status.
- Trap #1: creating a job with `GET`; crawlers, prefetching and proxy retries each start a new heavy job.

**Picture it:** an async job is a laundry shop: drop off clothes, get a ticket (`202` + `Location`), come back with it. The Idempotency-Key is the ticket number: hand in the same ticket and you get the same bag back, not a second wash.
:::

::::sheet
### Why exports must be async
A 500 MB export takes minutes, longer than the **gateway timeout** (usually 60 s). Doing it synchronously breaks four ways.

- Timeout: the client gets `504`, clicks again, two jobs
- OOM: `findAll()` loads the whole result into heap
- Threads and DB connections held for minutes
- A drop at minute 4 means starting over

### The async job flow
`POST` creates the job and returns **`202` + `Location`**; the client polls status, then downloads via a **presigned URL** straight from object storage.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant S as Object storage
  C->>A: POST /v1/exports
  A-->>C: 202, Location /v1/jobs/001
  C->>A: GET /v1/jobs/001
  A-->>C: DONE
  C->>A: GET /v1/jobs/001/result
  A-->>C: 303 to presigned URL
  C->>S: download directly
```

### Job failures and webhooks
The worker streams from the DB and uploads in parts, so memory stays flat. Webhooks are signed with **HMAC over the raw body** + timestamp; keep the status API anyway.

| Failure | Defense |
| --- | --- |
| Worker dies midway | Lease `locked_until`, another worker resumes |
| Result expired | `410 Gone`, not `500` |
| Guessing others' job ids | UUIDs plus an ownership check |
| Overload | Per-user job limit, `429` |

### A complete Idempotency-Key
A UNIQUE constraint only blocks the second row. A retry must get back **exactly the first response**.

```mermaid
flowchart TD
  A["Request + Idempotency-Key"] --> B{"Key seen?"}
  B -->|no| C["Insert IN_PROGRESS, process, store response"]
  B -->|"yes, different body"| D["422"]
  B -->|"yes, in progress"| E["409 or wait"]
  B -->|"yes, COMPLETED"| F["Return stored response"]
```

### Envelope and error codes
A `meta` + `data` envelope gives every response one shape. The 6-digit code = **HTTP status + business sequence number**.

```json
{ "meta": { "code": "400001",
    "type": "INSUFFICIENT_DEBIT_AMOUNT",
    "request_id": "c0a8012e-..." },
  "data": null }
```

### Remember
- The client generates the key, reuses it on retry; unique per `(client_id, key)`.
- Don't store validation `400`s; store settled business outcomes.
- New systems: Problem Details (RFC 9457) for errors.
- API docs: generate OpenAPI, run sample cURLs in CI.
### Interview points
- When `202` instead of `201`? → The work isn't done; the job is just accepted.
- Securing a webhook receiver? → HMAC on raw body, 5-min timestamp, dedupe `event_id`.
- Same key, different body? → Return `422`, not the old result.
### Common mistakes
- Creating jobs via `GET`: crawlers, prefetch, proxy retries spawn heavy jobs.
- Retries getting "Duplicated!": the client thinks the payment failed.
- Code `400001` with HTTP `401`: the prefix doesn't match the real status.
::::

## 1. Case study: exporting a 500 MB file

**Key idea:** split it into "create a job" and "fetch the result"; a worker streams the data and the file goes straight from object storage to the client.

### 1.1. The problem

An admin clicks "Export to Excel", the file is about 500 MB and takes minutes to build. Done synchronously, it breaks four ways:

| Failure | Why |
| --- | --- |
| **Timeouts** | The client gets a `504`, the server keeps going; a second click means two jobs |
| **OOM** | `findAll()` loads the whole result into a `List`: several GB of heap |
| **Tied-up resources** | A thread and a database connection held for minutes; the pool drains |
| **No way to resume** | A network blip at minute 4 means starting over |

::::deep[Default timeouts and where the OOM comes from]
- OOM (out of memory, the heap runs out): 500 MB of data turns into several GB of heap; a few concurrent exports drain the pool; the thread held is a servlet thread.
- Nginx's `proxy_read_timeout` defaults to 60 seconds, the AWS ALB idle timeout to 60 seconds, Cloudflare gives about 100 seconds.
- Besides the `List`, JPA's persistence context holds every entity and the Excel library keeps the whole workbook.
::::

### 1.2. The design: an async job

| Step | Request | Response |
| --- | --- | --- |
| 1 | `POST /v1/exports` | `202 Accepted`, `Location: /v1/jobs/001` |
| 2 | `GET /v1/jobs/001` | `PROCESSING` + progress, then `DONE` or `FAILED` |
| 3 | `GET /v1/jobs/001/result` | `302/303` to a **presigned URL** (S3, MinIO, GCS), valid for say 15 minutes |

The file never flows through the app servers. The worker reads and writes as a **stream** (handle a row, then drop it), so memory stays constant.

:::pitfall[An endpoint that creates a job must not be a GET]{level=mid}
`GET /products/jobs/export?name=pen`: crawlers, prefetching, Slack link previews and proxy retries repeat GETs, each one a new job. Use `POST`; stop double clicks with an Idempotency-Key or dedupe on (user, export type, filter hash).
:::

::::deep[Sample bodies, streaming export worker code and per-database details]
Sample bodies per step:

- `POST /v1/exports` with body `{"type": "PRODUCTS", "filter": {"name": "pen"}}` → body `{"job_id": "001", "status": "PENDING", "issued_at": 1763443200000}`.
- `GET /v1/jobs/001` → `{"status": "PROCESSING", "progress": 42}`, later `{"status": "DONE", "updated_at": ...}` or `{"status": "FAILED", "error": {...}}`.
- A presigned URL is a pre-signed link that expires after a few minutes. GET has to be safe, so creating a job (creating a resource) is a `POST`; filter dedupe applies only while the previous job is still running.

```java
@Transactional(readOnly = true) // PostgreSQL: the driver only streams with autocommit off
public void runExport(ExportJob job, OutputStream out) {
    jdbcTemplate.setFetchSize(1_000);           // fetch 1000 rows per round trip, not the whole result
    try (var writer = new BufferedWriter(new OutputStreamWriter(out, StandardCharsets.UTF_8))) {
        jdbcTemplate.query(
            "SELECT id, name, price FROM product WHERE name ILIKE ? ORDER BY id",
            rs -> {                              // RowCallbackHandler: row by row, no List
                writer.write(rs.getLong(1) + "," + csv(rs.getString(2)) + "," + rs.getBigDecimal(3));
                writer.newLine();
            },
            "%" + job.filterName() + "%");
    } catch (IOException e) {
        throw new UncheckedIOException(e);
    }
}
// out = a streaming multipart upload to object storage, not a giant temp file on the pod's disk
```

- PostgreSQL: the driver only uses a server-side cursor when `autoCommit=false` and `fetchSize > 0`.
- MySQL Connector/J: needs `useCursorFetch=true` (or `fetchSize = Integer.MIN_VALUE` to stream row by row).
- Spring Data `Stream<T>`: must run inside a transaction and `detach` each entity after use, otherwise the persistence context keeps growing.
- Excel: use a streaming API (Apache POI's `SXSSFWorkbook`) or export CSV.
::::

### 1.3. Polling, webhooks or real-time push

**Key idea:** polling is the simplest; a webhook is efficient but complex; SSE/WebSocket suits live progress. Always keep the status API.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant W as Worker
    participant S as Object storage
    C->>A: POST /v1/exports
    A-->>C: 202 Accepted, Location /v1/jobs/001
    A->>W: enqueue job
    loop Polling with backoff
        C->>A: GET /v1/jobs/001
        A-->>C: PROCESSING, Retry-After 5
    end
    W->>S: multipart upload
    W->>A: mark job DONE
    C->>A: GET /v1/jobs/001
    A-->>C: DONE
    C->>A: GET /v1/jobs/001/result
    A-->>C: 303 to presigned URL
    C->>S: download the file directly
```

Webhook: the client supplies a `callback_url` when creating the job (or registers one up front); when done, the server calls `POST callback_url` with `{"job_id": "001", "status": "DONE"}`.

::::deep[Comparison table: polling, webhooks and SSE/WebSocket]
:::tradeoff[Polling vs webhooks vs SSE/WebSocket for async jobs]{level=senior}
| | Polling | Webhook (callback) | SSE / WebSocket |
| --- | --- | --- | --- |
| Complexity | Low, just a GET | High on both sides: URL registration, signing, retries, idempotent receiver | Medium: long-lived connections, sticky sessions or pub/sub across instances |
| Resources | Wasted empty requests | One call when done | One open connection per client |
| Who can use it | Any client, even behind a firewall | Servers with a public URL (partners, B2B) | Browsers, apps that are open |
| Fits | Import/export, low load | Payments, partner integrations, high load | UIs that need live progress |

In practice you combine them: a webhook to notify, and a **status API that always exists** for when a webhook is lost. Polling should come with `Retry-After` and backoff so clients don't hit you every 100 ms.
:::
::::

### 1.4. Failure modes and how to handle them

| Failure | Guard |
| --- | --- |
| Worker dies, job stuck in `PROCESSING` | A *lease* `locked_until`; when it expires another worker picks it up (`SELECT ... FOR UPDATE SKIP LOCKED`) |
| Expired result | `GET /result` returns `410 Gone`, not `500` |
| Authorisation | `GET /jobs/{id}` checks the job belongs to the user; use UUIDs |
| Overload | Cap jobs per user/tenant, `429` beyond that |

::::deep[Leases, expiry and job ownership]
- A lease is a time-limited claim that the worker renews; cap the attempts, then mark it `FAILED`. SKIP LOCKED is covered in [transactions and locking](/en/posts/transaction-isolation-locking).
- An object-storage lifecycle rule deletes files after N days.
- Sequential ids are easy to guess: use UUIDs and still check ownership.
::::

:::pitfall[An unsigned webhook can be forged by anyone]{level=senior}
Anyone who knows the callback URL can post `{"payment": "SUCCESS"}`. Sign `HMAC-SHA256(secret, timestamp + "." + body)` into a header, e.g. `Signature: t=1763443200,v1=<hex>`. The receiver recomputes it over the **raw body**, compares with `MessageDigest.isEqual`, rejects timestamps more than 5 minutes off, and is idempotent on `event_id`.
:::

::::deep[Code to sign and verify a webhook HMAC signature]
- Raw body means not a parsed-then-reserialised copy; `MessageDigest.isEqual` compares in constant time; the timestamp limit blocks replays (resending an old request).
- The sender retries with backoff whenever it doesn't get a `2xx`, so the receiver returns `2xx` quickly and does the work asynchronously.

```java
static String sign(byte[] secret, long ts, String body) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(secret, "HmacSHA256"));
    return HexFormat.of().formatHex(mac.doFinal((ts + "." + body).getBytes(StandardCharsets.UTF_8)));
}

static boolean verify(byte[] secret, String header, String rawBody, long nowEpochSec) throws Exception {
    Map<String, String> kv = new HashMap<>();
    for (String p : header.split(",")) { String[] x = p.split("=", 2); kv.put(x[0], x[1]); }
    long ts = Long.parseLong(kv.get("t"));
    if (Math.abs(nowEpochSec - ts) > 300) return false;            // older than 5 minutes: treat as a replay
    byte[] expected = sign(secret, ts, rawBody).getBytes(StandardCharsets.US_ASCII);
    return MessageDigest.isEqual(expected, kv.get("v1").getBytes(StandardCharsets.US_ASCII));
}
// Test run: valid signature -> true; "DONE" changed to "FAILED" -> false; resent an hour later -> false
```
::::

## 2. Case study: duplicate payment requests

**Key idea:** the client sends one Idempotency-Key per operation; the server stores the key with the first response and returns exactly that response on every retry.

### 2.1. The problem

`POST /payment-service/v1/payments` debits the account, then the connection drops; the client times out and retries. Or the user double-clicks "Pay", or an attacker replays the request.

The basic answer: the client sends an **Idempotency-Key** (a UUID) per *operation*; the server stores it in a **UNIQUE** column, so a second request is rejected ("Duplicated!").

### 2.2. What the basic solution leaves out

| Question | Answer |
| --- | --- |
| What does the retry get? | **The first response, verbatim**; "Duplicated!" makes the client think it failed |
| Same key, different body? | Store a body hash; if it differs, `422` (Stripe does this) |
| Two at once? | Let the second wait on the unique index, or `409 Conflict` |
| Key scope | Unique per `(client_id, key)`, not globally |
| Expiry | Keep for 24 hours (Stripe) to a few days |
| Which outcomes are stored? | `400` is not; settled outcomes are; infrastructure failures roll back the key too |

```mermaid
flowchart TD
    A[Request + Idempotency-Key] --> B{Key seen before?}
    B -- No --> C[Insert key IN_PROGRESS] --> D[Run business logic] --> E[Store status + body, COMPLETED] --> F[Return response]
    B -- Yes, different body hash --> G[422 key reused]
    B -- Yes, still in progress --> H[409 or wait]
    B -- Yes, COMPLETED --> I[Return stored response]
```

A tested implementation on PostgreSQL is in [Idempotency from APIs to Kafka and payment gateways](/en/posts/idempotency-trong-he-thong-phan-tan).

::::deep[The six questions in detail and three ways to generate the key]
- A cleanup job purges expired keys.
- A different body usually means a buggy client reusing a key; never return the old payment's result.
- Waiting: insert the key in the same transaction so the database blocks on the unique index. `409` lets the client try later.
- Validation errors aren't stored so the client can fix the request and resend with the same key; "insufficient balance" is a settled outcome, so it's stored; rolling back the key lets a retry run again.
- The linked post fires 20 concurrent requests with the same key and gets exactly one transaction, plus idempotent Kafka consumers and payment-gateway IPNs.

:::tradeoff[Who generates the idempotency key: client or server]{level=senior}
- **Client-generated** (a UUID v4/v7 per operation, kept across retries): the most faithful, because only the client knows two requests are "the same intent". Cost: a client that generates a fresh key on each retry defeats the purpose.
- **Server-derived from content** (a hash of user + amount + recipient within a 1-minute window): needs no client cooperation, but wrongly blocks two legitimate identical payments (sending mum 100k twice in a minute).
- **Server-issued up front** (the client gets a `checkout_id`, then submits with it): the most robust for checkout, at the cost of an extra round trip.

Public payment APIs usually require an `Idempotency-Key` header on POST and return `400` if it's missing.
:::
::::

## 3. Response envelope and 6-digit error codes

**Key idea:** a `meta` + `data` envelope gives every response the same shape; a 6-digit code only helps if its first 3 digits always equal the real HTTP status.

```json
{
  "meta": {
    "code": "200000",
    "type": "SUCCESS",
    "message": "Payment created",
    "service_id": "payment-service",
    "request_id": "c0a8012e-7f1d-4b6a-9e1b-6f3c2d1a0b9e",
    "extra_meta": {}
  },
  "data": { "payment_id": "P-7781", "status": "COMPLETED" }
}
```

An error: `meta.code = "400001"`, `type = "INSUFFICIENT_DEBIT_AMOUNT"`, `data = null`. `type` is a stable constant for clients to `switch` on; `message` is for humans.

:::pitfall[Business codes and HTTP status must agree]{level=mid}
A template shows "Status Code: 401" for code `400001`, or `401000` for "credit account is locked": a client acting on the status (logging out on `401`) does the wrong thing. The first 3 digits of `code` always equal the HTTP status; a locked account is `403` or `422`. A test asserts the status matches the `meta.code` prefix.
:::

Custom envelope or Problem Details (RFC 9457): keep an existing envelope and just keep the status right; for new systems use Problem Details for errors.

::::deep[Envelope or Problem Details]
:::tradeoff[A custom meta/data envelope vs RFC 9457 Problem Details]{level=senior}
- **Custom envelope**: one shape everywhere, easy shared metadata (`request_id`, `service_id`, pagination), fine-grained business codes; `404003` reads at a glance as a "not found" kind of error. Cons: non-standard; clients unwrap `data` everywhere; it tempts teams to return `200` for everything, breaking retries, caching and status-based monitoring.
- **Problem Details** (`application/problem+json`, built into Spring 6 as `ProblemDetail`): standard, and successful responses stay plain resources. Business codes go into an extension field (`"code": "400001"`).
- If a system already has an envelope, keep it for consistency and just keep the HTTP status right (401 means not authenticated). For new systems, Problem Details for errors is the less controversial choice. See [Spring Boot error handling](/en/posts/xu-ly-loi-spring-boot).
:::
::::

## 4. Writing API documentation

**Key idea:** describe request and response clearly, list every error, include a cURL that runs; generate the mechanical parts so they can't drift from the code.

### 4.1. Documenting one endpoint

- Field table: **Parameter | Type | Required | Default | Description**; Description states business rules, format, an example.
- Error table: **HTTP status | code | type | description**, e.g. `422 | 422001 | INSUFFICIENT_DEBIT_AMOUNT | The debit account balance is too low`.

Copy-paste errors (pagination on a `POST`, a cURL from another API): guard with OpenAPI and run the cURL samples in CI.

::::deep[Sample template for the "Make payment" endpoint and the copy-paste errors]
| Item | Content |
| --- | --- |
| Name | Make payment |
| Description | Create a transfer between two regular accounts |
| URL | `https://{{host}}/payment-service/v1/payments` |
| Method | `POST` |
| Headers | `Content-Type: application/json`, `Authorization: Bearer <token>`, `Idempotency-Key: <uuid>` (required) |
| Request body | `debit_account`, `credit_account`, `amount` |
| Response | `meta` + `data` envelope |

A good Description for `amount`: "integer, in the currency's minor unit (VND has no fractional part), > 0, ≤ 500,000,000; e.g. `150000`".

:::pitfall[Copy-pasted docs end up contradicting themselves]{level=mid}
A common sample template carries two copy-paste leftovers: `page`/`size` parameters on a `POST` that creates a payment, and a cURL sample taken from an unrelated export API. An integrator can't tell which part to trust. The fix: generate the mechanical parts (URL, method, schema) from OpenAPI and hand-write only the business rules; run the cURL samples in CI (or generate them from tests, as Spring REST Docs does); review the docs in the same PR as the code.
:::
::::

### 4.2. The API map

An API map answers: which APIs a flow calls, in what order, and who owns them.

| Organised by | Contains |
| --- | --- |
| Flow | Flow ID, flow name (Payment, Get balance), call order, spec link, PIC (person in charge) |
| Resource | Payment, Order, Account... each resource lists all its endpoints |

Start with a spreadsheet; at scale, use a developer portal (Backstage) or an API catalogue.

::::deep[Sample API map and Spring REST Docs]
| Flow | Step | API | Service | PIC |
| --- | --- | --- | --- | --- |
| F01 Payment | 1 | `GET /account-service/v1/accounts/{id}/balance` | account | Team A |
| F01 Payment | 2 | `POST /payment-service/v1/payments` | payment | Team B |
| F01 Payment | 3 | `GET /payment-service/v1/payments/{id}` | payment | Team B |

:::til[Spring REST Docs generates documentation from tests, so it can't drift from the code]{level=mid}
springdoc-openapi builds the spec from annotations, so the docs match what you *declared*. Spring REST Docs works the other way round: snippets come from MockMvc/WebTestClient tests that actually ran; a test fails if the docs describe a field that doesn't exist or miss one that does. You can combine them: restdocs-api-spec produces OpenAPI from REST Docs tests.
:::
::::

## Exercises

### Exercise 1: An API contract for async exports

Task: write out every endpoint, status code and job state for the export feature.

::::deep[Solution to exercise 1]
- States: `PENDING → PROCESSING → DONE | FAILED | EXPIRED`.
- `POST /v1/exports` → `202` + `Location`; a repeated Idempotency-Key → return the existing job; over quota → `429`.
- `GET /v1/jobs/{id}` → `200` with `Retry-After` while not done; someone else's job → `404` (don't reveal that it exists).
- `GET /v1/jobs/{id}/result` → `303` to a presigned URL when `DONE`, `409` while not done, `410` once the file has expired.
::::

### Exercise 2: Document the "Make payment" API

Task: using the template from section 4, write the full spec, field table, error table and cURL.

::::deep[Solution to exercise 2]
```bash
curl -X POST "https://$HOST/payment-service/v1/payments" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Idempotency-Key: 5f0e4c1a-2b7d-4e8f-9a3c-1d2e3f4a5b6c" \
  -d '{"debit_account": "1001", "credit_account": "2002", "amount": 150000}'
```

| HTTP | code | type | Meaning |
| --- | --- | --- | --- |
| 201 | 201000 | SUCCESS | Transaction created |
| 400 | 400001 | INVALID_AMOUNT | `amount` ≤ 0 or above the limit |
| 400 | 400002 | MISSING_IDEMPOTENCY_KEY | Required header missing |
| 403 | 403001 | DEBIT_ACCOUNT_LOCKED | The debit account is locked |
| 409 | 409001 | REQUEST_IN_PROGRESS | A request with the same key is still being processed |
| 422 | 422001 | INSUFFICIENT_DEBIT_AMOUNT | Balance too low |
| 422 | 422002 | IDEMPOTENCY_KEY_REUSED | Same key, different body |
::::

## Remember

- [ ] A several-hundred-MB export is an async job; synchronously it breaks on timeouts, OOM, held resources, no resume.
- [ ] Flow: `POST` → `202` + `Location` → polling → `303` presigned URL; webhooks or SSE when needed.
- [ ] Webhooks: HMAC over the raw body, a timestamp against replays, dedupe on `event_id`.
- [ ] Idempotency-Key: return the first response, different body `422`, in progress `409`, scope `(client_id, key)`.
- [ ] 6-digit error codes: the prefix always equals the real HTTP status.
- [ ] New systems use Problem Details; docs generated from OpenAPI, cURL run in CI.

## Useful phrases for interviews

- "Anything that takes longer than a gateway timeout becomes an async job: we return 202 with a Location header and let the client poll."
- "The worker streams rows with a server-side cursor and uploads in parts, so memory stays flat no matter how big the file is."
- "Results are served through a short-lived presigned URL, so the file never passes through our app servers."
- "Webhooks are signed with an HMAC over the raw body plus a timestamp, and the receiver deduplicates on the event id."
- "A unique constraint alone isn't idempotency; the retry has to get the original response back."
- "If the same key arrives with a different payload, we reject it with a 422 instead of replaying the old result."
- "The first three digits of our error code always match the HTTP status, and a test enforces that."
- "We generate the mechanical part of the docs from OpenAPI and only hand-write the business rules."
