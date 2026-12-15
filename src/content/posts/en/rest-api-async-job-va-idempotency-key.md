---
title: "Advanced REST API design: async exports, Idempotency-Key and API documentation"
description: "Senior-level REST API design, part 2: exporting a 500 MB file with an async job (polling, signed webhooks, presigned URLs), stopping duplicate payments with an Idempotency-Key, a response envelope with 6-digit error codes, and writing API docs plus an API map."
date: 2026-11-18
area: api-web
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [idempotency-key, async-job, webhook, response-envelope, api-documentation]
---

> **Advanced REST API** series: [1. Idempotent methods, URLs and pagination](/en/posts/thiet-ke-rest-api-nang-cao) · **2. Async jobs, Idempotency-Key and API docs**

:::summary
```mermaid
sequenceDiagram
  participant C as Client
  participant API
  participant W as Worker
  participant S as Object storage
  C->>API: POST /v1/exports + Idempotency-Key
  API-->>C: 202, Location: /v1/jobs/001
  W->>S: write the file as a stream
  C->>API: GET /v1/jobs/001
  API-->>C: DONE
  C->>API: GET /v1/jobs/001/result
  API-->>C: 303 to a presigned URL
```

- Work longer than the gateway timeout (often 60 seconds) becomes an async job: `202` + `Location`, poll the status, download via a presigned URL.
- Workers stream from the DB and upload multipart: memory stays flat however large the file.
- Webhooks are HMAC-signed over the raw body + timestamp; receivers dedupe by `event_id`; keep the status API anyway.
- A UNIQUE constraint isn't enough: retries must get **the original response**; a different body → `422`; still processing → `409`.
- Trap number one: creating jobs with `GET`; crawlers, prefetch and proxy retries all create new heavy jobs.

**Read on if:** your API has an "Export to Excel" button, or clients retry payments.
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
{ "meta": { "code": "422001",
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

## 1. The problem

An admin clicks "Export to Excel": a 500 MB file that takes 4 minutes. The gateway cuts off at 60 seconds (`504`) while the server keeps going; the admin clicks again, creating a second job, and the pod runs out of memory. The same week, `POST /payments` charges the card, the network drops, the client retries, gets "Duplicated!" and reports failure.

## 2. Key idea

An **async job** is a laundry: hand in your clothes, get a ticket (`202` + `Location`), come back and ask with the ticket. The **Idempotency-Key** is the ticket number: hand in the same ticket and you get the same bag back, not a second wash.

| Step | Request | Response |
| --- | --- | --- |
| 1 | `POST /v1/exports` (never `GET`) | `202 Accepted`, `Location: /v1/jobs/001` |
| 2 | `GET /v1/jobs/001` | `PROCESSING` + progress + `Retry-After`, then `DONE` or `FAILED` |
| 3 | `GET /v1/jobs/001/result` | `303` to a **presigned URL** valid 15 minutes; `410` once expired |

Workers read and write **as streams** and upload multipart straight to object storage: the file never passes through the app server. If a worker dies, a `locked_until` lease + `SKIP LOCKED` lets another pick the job up. Cap jobs per user and return `429` beyond it.

| How to signal completion | Use when | Don't use when |
| --- | --- | --- |
| Polling (`GET` + `Retry-After`) | the default: imports/exports, any client | thousands of clients need instant progress |
| An HMAC-signed **webhook** | B2B partners, payments | clients behind firewalls with no public URL |

Webhooks sign `HMAC-SHA256(secret, timestamp + "." + rawBody)`; receivers reject old timestamps and dedupe by `event_id`.

### 2.1 Idempotency-Key done right

| Question | Approach |
| --- | --- |
| What does a retry get? | **the original response, unchanged**, not "Duplicated!" |
| Same key, different body? | store a body hash; different means `422` |
| Two requests at once? | the second waits on the unique index, or gets `409` |
| Which outcomes are stored? | `400`s aren't; settled outcomes (insufficient funds) are; infrastructure errors roll back the key too |

## 3. In Java

```java
@Transactional
public ResponseEntity<PaymentResponse> pay(String clientId, String key, PaymentRequest req) {
    String bodyHash = sha256(canonicalJson(req));
    // INSERT ... ON CONFLICT (client_id, key) DO NOTHING: returns 0 if the key exists
    if (keys.insertIfAbsent(clientId, key, bodyHash) == 0) {
        IdemRecord r = keys.find(clientId, key).orElseThrow();
        if (!r.bodyHash().equals(bodyHash)) throw new ApiException(422, "IDEMPOTENCY_KEY_REUSED");
        if (r.inProgress()) throw new ApiException(409, "REQUEST_IN_PROGRESS");
        return r.storedResponse();                               // the original response
    }
    PaymentResponse res = payments.execute(req);                 // charge, same transaction
    keys.complete(clientId, key, 201, res);
    return ResponseEntity.status(201).body(res);
}
```

Two requests with the same key in parallel: the second insert waits on the unique index until the first commits, then returns 0 and reads the stored response. Catching `DataIntegrityViolationException` instead of using `ON CONFLICT` leaves the transaction aborted on PostgreSQL, so you can't read afterwards.

::::deep[Streaming exports, 6-digit error codes and API docs]
- **Streaming from the DB**: PostgreSQL only uses a server-side cursor with `autoCommit=false` and `fetchSize > 0`; MySQL Connector/J needs `useCursorFetch=true`. A Spring Data `Stream<T>` must run in a transaction and `detach` each entity. For Excel use `SXSSFWorkbook`, or export CSV.
- **Default timeouts**: Nginx `proxy_read_timeout` 60 seconds, AWS ALB idle timeout 60 seconds, Cloudflare about 100 seconds.
- **An envelope** of `meta` + `data` gives every response the same shape; **6-digit codes** only help when the first 3 digits always equal the real HTTP status (`422001` for insufficient funds). Documenting "Status 401" for code `400001` makes clients log users out by mistake. New systems can use Problem Details (RFC 9457) for errors.
- **Who generates the key**: the client (a UUID per operation) is the most accurate; the server deriving it from content blocks two legitimate identical transactions; the server issuing one first (`checkout_id`) is safest at the cost of a round trip.
- **Documenting an endpoint**: purpose, request (required headers, fields, constraints), response, an error-code table, a runnable cURL.
::::

## 4. Working with AI

**Delegate to AI:** OpenAPI for the job API, the export worker, the `idempotency_keys` table and filter, webhook signing/verification code with tests.

**Check yourself:**

- [ ] Jobs are created with `POST`; `GET` has no side effects.
- [ ] Workers don't `findAll()`; there's a fetch size and streamed upload.
- [ ] A retry with the same key gets the original response; a different body gets `422`; in progress gets `409`.
- [ ] Webhooks are signed over the raw body with a timestamp; receivers dedupe by `event_id`.

## 5. Exercises

### Exercise 1: Review an AI-written export endpoint

AI wrote `@GetMapping("/products/jobs/export") ResponseEntity<byte[]> export(@RequestParam String name)` calling `repo.findAll(spec)`, building an `XSSFWorkbook` and returning `byte[]`. Description: "simple, works fine on test data". List the bugs and redesign it.

::::deep[Solution to Exercise 1]
- A `GET` with heavy side effects: crawlers, prefetch, link previews and proxy retries all rerun the export.
- Synchronous: beyond 60 seconds it's a `504` while the server keeps working; a thread and a DB connection are held for minutes.
- `findAll` + `XSSFWorkbook` + `byte[]`: results, workbook and file all live in the heap: OOM at 500 MB.
- Redesign: `POST /v1/exports` (with an Idempotency-Key) → `202` + `Location`; the worker streams from the DB (fetch size) through `SXSSFWorkbook`/CSV and uploads multipart to object storage; `GET /v1/jobs/{id}` with `Retry-After`; `GET /result` → `303` presigned URL, `410` when expired; per-user job limits.
::::

### Exercise 2: Read the "payment failed but money was taken" incident

Complaints: the app says "payment failed" yet the bank charged the card. Logs: the first request returned `201` after 9 seconds (the client times out at 8); the retry with the same `Idempotency-Key` got `409 Duplicated!`, which the app treated as an error. Diagnose and fix.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the server blocks the duplicate correctly but returns an error instead of the result: the retry must get **the original response** (`201` + the payment). The client reads `409` as failure.
- **Server fix:** store the response with the key; retries after completion get the same `201`; return `409` only while the first request is **still** running, with `Retry-After`.
- **Client fix:** on `409 REQUEST_IN_PROGRESS`, wait and retry with the same key rather than reporting failure; raise the client timeout or move slow payments to an async job.
- **Reconciliation:** query keys with a stored `201` that the app recorded as failed, and contact those customers.
::::

## Summary

- Work longer than the gateway timeout becomes a job: `POST` → `202` + `Location` → poll.
- Workers read and write as streams; files go through presigned URLs.
- Webhooks are HMAC-signed over raw body + timestamp; keep the status API.
- The Idempotency-Key returns the original response; a different body is `422`, in progress is `409`.
- Never create jobs with `GET`.

Back to: [Part 1: Idempotent methods, URLs and pagination](/en/posts/thiet-ke-rest-api-nang-cao).

## Useful phrases for interviews

- "Anything that takes longer than a gateway timeout becomes an async job: we return 202 with a Location header and let the client poll."
- "The worker streams rows with a server-side cursor and uploads in parts, so memory stays flat no matter how big the file is."
- "Results are served through a short-lived presigned URL, so the file never passes through our app servers."
- "Webhooks are signed with an HMAC over the raw body plus a timestamp, and the receiver deduplicates on the event id."
- "A unique constraint alone isn't idempotency; the retry has to get the original response back."
- "If the same key arrives with a different payload, we reject it with a 422 instead of replaying the old result."
- "The first three digits of our error code always match the HTTP status, and a test enforces that."
- "We generate the mechanical part of the docs from OpenAPI and only hand-write the business rules."
