---
title: "Advanced REST API design: async exports, Idempotency-Key and API documentation"
description: "Senior-level REST API design, part 2: exporting a 500 MB file with an async job (polling, signed webhooks, presigned URLs), handling duplicate payment requests with an Idempotency-Key, a response envelope with 6-digit error codes, and writing API docs plus an API map."
date: 2026-11-18
area: api-web
level: senior
kind: concept
series: backend-advanced
tags: [idempotency-key, async-job, webhook, response-envelope, api-documentation]
---

> **Advanced REST API** series: [1. Idempotent methods, URLs and pagination](/en/posts/thiet-ke-rest-api-nang-cao) · **2. Async jobs, Idempotency-Key and API docs**

This part covers two situations a plain "request in, response out" API can't handle: an operation that takes several minutes (exporting a 500 MB file), and an operation that must never run twice (a payment being retried). Then come two things that let many teams share an API: a response envelope with consistent error codes, and API documentation.

Read first: [part 1](/en/posts/thiet-ke-rest-api-nang-cao) (safe vs idempotent, pagination) and [Web and HTTP](/en/posts/web-va-rest-api) (status codes such as 202, 303, 409, 410).

## 1. Case study: exporting a 500 MB file

### 1.1. The problem

An admin user clicks "Export to Excel" on a filtered product list; for a large customer the file is around 500 MB and takes several minutes to build. The naive design is one synchronous API: query the database, write the file, return it in the same request.

What breaks:

- **Timeouts**: the request passes through several layers, each with its own timeout. Nginx's `proxy_read_timeout` defaults to 60 seconds, the AWS ALB idle timeout defaults to 60 seconds, Cloudflare gives you about 100 seconds. The server keeps working after the client has received a `504`, the user clicks again, and now two heavy jobs run in parallel.
- **OOM**: `findAll()` loads the whole result into a `List`, JPA's persistence context holds on to every entity, and the Excel library keeps the whole workbook in memory. 500 MB of data turns into several GB of heap.
- **Tied-up resources**: a servlet thread and a database connection are held for minutes; a few concurrent exports drain the pool and take other APIs down with them.
- **No way to resume**: a network blip at minute 4 means starting over.

### 1.2. The design: an async job

Separate "asking for the work" from "collecting the result":

1. `POST /v1/exports` with body `{"type": "PRODUCTS", "filter": {"name": "pen"}}` → `202 Accepted`, header `Location: /v1/jobs/001`, body `{"job_id": "001", "status": "PENDING", "issued_at": 1763443200000}`.
2. `GET /v1/jobs/001` → `{"status": "PROCESSING", "progress": 42}`, later `{"status": "DONE", "updated_at": ...}` or `{"status": "FAILED", "error": {...}}`.
3. `GET /v1/jobs/001/result` → a `302/303` redirect to a time-limited **presigned URL** on object storage (S3, MinIO, GCS), say 15 minutes. The file never flows through the app servers.

:::pitfall[An endpoint that creates a job must not be a GET]{level=mid}
The slide creates the job with `GET /products/jobs/export?name=pen`. GET has to be safe: crawlers, browser prefetching, link previews in Slack and automatic proxy retries are all allowed to repeat a GET freely, and each repeat would start another heavy export. Creating a job creates a resource, so use `POST` returning `202 Accepted` + `Location`. To stop double clicks, use an Idempotency-Key or dedupe on (user, export type, filter hash) while the previous job is still running.
:::

On the worker side, read and write as a **stream**, so memory stays constant regardless of file size:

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

Database specifics: the PostgreSQL driver only uses a server-side cursor when `autoCommit=false` and `fetchSize > 0`; MySQL Connector/J needs `useCursorFetch=true` (or `fetchSize = Integer.MIN_VALUE` to stream row by row). With a Spring Data `Stream<T>` you must be inside a transaction and `detach` each entity after use, otherwise the persistence context keeps growing. For Excel, use a streaming API (Apache POI's `SXSSFWorkbook`) or export CSV.

### 1.3. Polling, webhooks or real-time push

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

With a webhook, the client supplies a `callback_url` when creating the job (or registers one up front), and when the work is done the server calls `POST callback_url` with `{"job_id": "001", "status": "DONE"}`.

:::tradeoff[Polling vs webhooks vs SSE/WebSocket for async jobs]{level=senior}
| | Polling | Webhook (callback) | SSE / WebSocket |
| --- | --- | --- | --- |
| Complexity | Low, just a GET | High on both sides: URL registration, signing, retries, idempotent receiver | Medium: long-lived connections, sticky sessions or pub/sub across instances |
| Resources | Wasted empty requests | Efficient: one call when done | One open connection per client |
| Who can use it | Any client, even behind a firewall | Only servers with a public URL (partners, B2B) | Browsers, apps that are open |
| Fits | Import/export, low load | Payments, partner integrations, high load | UIs that need live progress |

In practice you combine them: a webhook to notify, and a **status API that always exists** as the fallback when a webhook is lost. Polling should come with `Retry-After` and backoff so clients don't hit you every 100 ms.
:::

### 1.4. Failure modes and how to handle them

- **A worker dies mid-job**: the job is stuck in `PROCESSING` forever. Workers hold a job through a *lease* (`locked_until`) and renew it periodically; jobs whose lease expires get picked up by another worker (`SELECT ... FOR UPDATE SKIP LOCKED`, see [transactions and locking](/en/posts/transaction-isolation-locking)). Cap the attempts and mark the job `FAILED` beyond that.
- **Expired results**: a lifecycle rule deletes files after N days; `GET /result` afterwards returns `410 Gone`, not `500`.
- **Authorisation on results**: `GET /jobs/{id}` must check that the job belongs to the current user; sequential job ids are easy to guess, so use UUIDs and still check ownership.
- **Overload**: cap concurrent jobs per user/tenant and return `429` when exceeded.

:::pitfall[An unsigned webhook can be forged by anyone]{level=senior}
A callback URL is a public endpoint: anyone who knows it can post `{"status": "DONE"}`, or worse, `{"payment": "SUCCESS"}`. The sender must sign: `HMAC-SHA256(secret, timestamp + "." + body)` in a header (for example `Signature: t=1763443200,v1=<hex>`). The receiver recomputes it over the **raw body** (not a parsed-then-reserialised copy), compares with `MessageDigest.isEqual` (constant time), and rejects timestamps older than 5 minutes to block replays. On top of that, the sender retries with backoff whenever it doesn't get a `2xx`, so the receiver must be idempotent on `event_id`, and it should return `2xx` quickly and do the work asynchronously.
:::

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

## 2. Case study: duplicate payment requests

### 2.1. The problem

A client calls `POST /payment-service/v1/payments`. The server debits the account, then the connection drops and the client sees a timeout. The client can't tell whether the money moved, so it retries. Or the user double-clicks "Pay", or an attacker captures the request and replays it. For orders and payments, every duplicate is real money.

The course's answer: the client generates an **Idempotency-Key** (a UUID) per *operation* and sends it as a header; the server stores the key in a column with a **UNIQUE constraint**; a second request with the same key is rejected by the database ("Duplicated!").

### 2.2. What the original solution leaves out

A UNIQUE constraint stops the second row, but a complete idempotent API also has to answer:

1. **What does the retry get back?** If it gets "Duplicated!", a client that just timed out will think the payment failed. You have to **store the first response and return it verbatim** (same status, same body), so the retry looks exactly like a successful first call.
2. **Same key, different body?** A buggy client reuses a key for a different payment. Store a hash of the body; if it differs, return `422` (Stripe does this), never the result of the old payment.
3. **Two requests with the same key at the same time?** The first one hasn't finished when the second arrives. Either make the second wait (insert the key in the same transaction so the database blocks on the unique index), or return `409 Conflict` so the client tries again later.
4. **Key scope**: unique per `(client_id, key)`, not globally, so one client can't collide with another.
5. **Expiry**: keep keys for 24 hours (Stripe) to a few days, then purge them with a cleanup job.
6. **Which outcomes are stored?** Validation errors (`400` for a malformed body) are not stored, so the client can fix the request and resend with the same key. Settled business outcomes (success, "insufficient balance") are stored. Infrastructure failures halfway through roll back the key too, so a retry runs again.

```mermaid
flowchart TD
    A[Request + Idempotency-Key] --> B{Key seen before?}
    B -- No --> C[Insert key IN_PROGRESS] --> D[Run business logic] --> E[Store status + body, COMPLETED] --> F[Return response]
    B -- Yes, different body hash --> G[422 key reused]
    B -- Yes, still in progress --> H[409 or wait]
    B -- Yes, COMPLETED --> I[Return stored response]
```

I implemented and tested this flow against PostgreSQL (20 concurrent requests with the same key produce exactly one transaction) in [Idempotency from APIs to Kafka and payment gateways](/en/posts/idempotency-trong-he-thong-phan-tan); that post also covers idempotent Kafka consumers and payment-gateway IPNs.

:::tradeoff[Who generates the idempotency key: client or server]{level=senior}
- **Client-generated** (a UUID v4/v7 per operation, kept across retries): the most faithful option, because only the client knows that two requests are "the same intent". Cost: you depend on the client doing it right; a client that generates a fresh key on each retry defeats the purpose.
- **Server-derived from content** (a hash of user + amount + recipient within a 1-minute window): needs no client cooperation, but wrongly blocks two legitimate identical payments (sending mum 100k twice in a minute).
- **Server-issued up front** (the client first gets a `checkout_id`, then submits with it): the most robust for checkout flows, at the cost of an extra round trip.
Public payment APIs usually require an `Idempotency-Key` header on POST and return `400` if it's missing.
:::

## 3. Response envelope and 6-digit error codes

The course's API doc template wraps every response in an **envelope**:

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

A business error: `meta.code = "400001"`, `type = "INSUFFICIENT_DEBIT_AMOUNT"`, `data = null`. The convention is **6-digit code = HTTP status (3 digits) + a business sequence number (3 digits)**: `404003` tells you at a glance it's a "not found" kind of error, `type` is a stable constant for clients to `switch` on, and `message` is for humans and may change.

:::pitfall[Business codes and HTTP status must agree]{level=mid}
The original template shows "Status Code: 401" for error code `400001`, and has an error-table row with code `401000` described as "credit account is locked", which doesn't match its `type` name. Mistakes like these in docs become client bugs: a client that acts on the HTTP status (retrying, logging out on `401`) will do the wrong thing. The rule: the first 3 digits of `code` always equal the real HTTP status of the response; "account locked" is `403` or `422`, not `401` (401 means not authenticated). Enforce it with an automated test that asserts the status matches the `meta.code` prefix.
:::

:::tradeoff[A custom meta/data envelope vs RFC 9457 Problem Details]{level=senior}
- **Custom envelope** (`meta` + `data`): every response has the same shape, shared metadata (`request_id`, `service_id`, pagination) is easy to add, and business codes are fine-grained. Cons: non-standard, so external tools don't understand it; clients unwrap `data` everywhere; and it tempts teams to return `200` for everything with the error buried in `meta`, which breaks retries, caching and status-based monitoring.
- **Problem Details** (`application/problem+json`, built into Spring 6 as `ProblemDetail`): standard, supported out of the box, and successful responses stay plain resources. Business codes go into an extension field (`"code": "400001"`).
- If a system already uses an envelope, keep it for consistency and just make sure the HTTP status is always right. For new systems, Problem Details for errors is the less controversial choice. See [Spring Boot error handling](/en/posts/xu-ly-loi-spring-boot).
:::

## 4. Writing API documentation

### 4.1. Documenting one endpoint

The minimum: a clear description of request and response, **a list of every possible error and what it means**, and ideally a cURL sample that actually runs. A suggested template for the "Make payment" endpoint:

| Item | Content |
| --- | --- |
| Name | Make payment |
| Description | Create a transfer between two regular accounts |
| URL | `https://{{host}}/payment-service/v1/payments` |
| Method | `POST` |
| Headers | `Content-Type: application/json`, `Authorization: Bearer <token>`, `Idempotency-Key: <uuid>` (required) |
| Request body | `debit_account`, `credit_account`, `amount` |
| Response | `meta` + `data` envelope |

Field table: **Parameter | Type | Required | Default | Description**. The Description column should cover business rules, format and an example; for `amount`: "integer, in the currency's minor unit (VND has no fractional part), > 0, ≤ 500,000,000; e.g. `150000`". Error table: **HTTP status | code | type | description**, e.g. `422 | 422001 | INSUFFICIENT_DEBIT_AMOUNT | The debit account balance is too low`.

:::pitfall[Copy-pasted docs end up contradicting themselves]{level=mid}
The course's sample template carries two copy-paste leftovers: `page`/`size` parameters listed on a `POST` that creates a payment, and a cURL sample taken from an unrelated export API. An integrator can't tell which part to trust. The fix: generate the mechanical parts (URL, method, field schema) from OpenAPI and hand-write only the business rules; run the cURL samples in CI (or generate them from tests, as Spring REST Docs does); review the docs in the same PR as the code.
:::

### 4.2. The API map

Once you have a few dozen services, the hard question isn't "what does this API accept" but "which APIs does the payment flow call, in what order, and who owns each one". An **API map** is the index for that, kept in two directions:

- **By flow**: Flow ID, flow name (Payment, Get balance), call order, link to each API's spec, PIC (person in charge).
- **By resource**: Payment, Order, Account... each resource lists all of its endpoints.

| Flow | Step | API | Service | PIC |
| --- | --- | --- | --- | --- |
| F01 Payment | 1 | `GET /account-service/v1/accounts/{id}/balance` | account | Team A |
| F01 Payment | 2 | `POST /payment-service/v1/payments` | payment | Team B |
| F01 Payment | 3 | `GET /payment-service/v1/payments/{id}` | payment | Team B |

A spreadsheet is enough to start. At larger scale, this is exactly what a developer portal (Backstage) or an API catalogue automates. Broader architecture documentation (C4, ADRs) is in [Writing architecture docs](/en/posts/tai-lieu-kien-truc-c4-arc42-adr).

:::til[Spring REST Docs generates documentation from tests, so it can't drift from the code]{level=mid}
springdoc-openapi builds the spec from annotations, so the docs match what you *declared*. Spring REST Docs works the other way round: request/response snippets are produced by MockMvc/WebTestClient tests that actually ran, and a test fails if the docs describe a field that doesn't exist or miss one that does. You can combine the two (restdocs-api-spec produces OpenAPI from REST Docs tests).
:::

## Exercises

### Exercise 1: An API contract for async exports

Task: write out every endpoint, status code and job state for the export feature.

Solution: states `PENDING → PROCESSING → DONE | FAILED | EXPIRED`. `POST /v1/exports` → `202` + `Location`; a repeated Idempotency-Key → return the existing job; over quota → `429`. `GET /v1/jobs/{id}` → `200` with `Retry-After` while not done; someone else's job → `404` (don't reveal that it exists). `GET /v1/jobs/{id}/result` → `303` to a presigned URL when `DONE`, `409` while not done, `410` once the file has expired.

### Exercise 2: Document the "Make payment" API

Task: using the template from section 4, write the full spec, field table, error table and cURL.

Short solution:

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

## Interview questions

### Junior

:::interview[Why not use GET to create an export job?]{level=junior}
GET has to be safe; crawlers, prefetching, link previews and automatic retries may all repeat a GET, and each repeat would create another heavy job. Creating a job creates a resource, so use POST and return 202 Accepted with a Location header pointing at the job resource.
:::

### Mid

:::interview[When do you return 202 Accepted instead of 201 Created?]{level=mid}
201 when the resource has been fully created within the request, with a Location pointing at it. 202 when the server has only accepted the request and will process it later, so there's no result yet; the response should carry a Location for the job resource so the client can track status, optionally with Retry-After. 202 makes no promise that the work will succeed.
:::

:::interview[What do 6-digit business error codes buy you, and what rules do they need?]{level=mid}
The first 3 digits are the HTTP status and the last 3 a business sequence number, so the code tells you the error class at a glance, while type is a stable constant for clients to switch on. Mandatory rules: the prefix must match the response's real HTTP status, each code has exactly one meaning listed in the docs, and codes are never reused for something else. Check the prefix match with an automated test.
:::

### Senior

:::interview[How would you design an API that exports a file of several hundred MB?]{level=senior}
Not synchronously: you'd hit LB/gateway timeouts (often 60 seconds), run out of memory and hold threads and connections for minutes. Use an async job: POST creates the job and returns 202 + Location, a worker streams from the database (fetch size, server-side cursor, no List) and does a multipart upload to object storage, the client polls status with Retry-After or receives a webhook, and the result is served through a time-limited presigned URL. Handle dead workers with leases and bounded retries, cap concurrent jobs per tenant, check ownership on jobs, and clean up files with a lifecycle rule.
:::

:::interview[How does a Stripe-style Idempotency-Key work?]{level=senior}
The client generates one key per operation and keeps it across retries. The server stores (client, key) under a UNIQUE constraint together with a body hash, a status and the response. First call: insert the key, do the work, store status + body. Later calls with the same key: different body gives 422, still in progress gives 409 (or waits), completed returns exactly the stored response. Validation errors aren't stored so the client can fix them; infrastructure failures roll the key back. Keys expire after about 24 hours.
:::

:::interview[Polling, webhooks, SSE/WebSocket: how do you choose for job-completion notices?]{level=senior}
Polling is simple, works for every client and wastes empty requests; it fits low-load cases like import/export. Webhooks are efficient and near real-time but need a receiver with a public URL, HMAC signatures, retries with backoff and an idempotent receiver; they fit B2B integrations and payments. SSE/WebSocket suit UIs that need live progress, at the cost of long-lived connections and fan-out across instances. Whatever you choose, keep the status API as the fallback source of truth.
:::

:::interview[How do you secure a webhook receiver?]{level=senior}
Verify the HMAC signature over the raw body with a constant-time comparison, reject stale timestamps to block replays, accept HTTPS only. Deduplicate on event_id because the sender will retry. Return 2xx fast and process asynchronously so you don't time out and trigger a resend. For critical data such as payments, don't fully trust the webhook payload: call the provider's API to confirm the status.
:::

:::interview[What are the downsides of a meta/data response envelope?]{level=senior}
It's non-standard so external tools don't understand it, clients have to unwrap data everywhere, and it tends to lead to HTTP 200 for errors too, which breaks retries, caching and status-based alerting. If you use one, the HTTP status must always be correct and the business code must match it. Problem Details (RFC 9457) is the standard choice for errors, with the business code in an extension field.
:::

## Useful phrases for interviews

- "Anything that takes longer than a gateway timeout becomes an async job: we return 202 with a Location header and let the client poll."
- "The worker streams rows with a server-side cursor and uploads in parts, so memory stays flat no matter how big the file is."
- "Results are served through a short-lived presigned URL, so the file never passes through our app servers."
- "Webhooks are signed with an HMAC over the raw body plus a timestamp, and the receiver deduplicates on the event id."
- "A unique constraint alone isn't idempotency; the retry has to get the original response back."
- "If the same key arrives with a different payload, we reject it with a 422 instead of replaying the old result."
- "The first three digits of our error code always match the HTTP status, and a test enforces that."
- "We generate the mechanical part of the docs from OpenAPI and only hand-write the business rules."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
