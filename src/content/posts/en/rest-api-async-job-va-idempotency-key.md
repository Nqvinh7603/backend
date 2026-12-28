---
title: "Advanced REST API design: async exports, Idempotency-Key and API documentation"
description: "An Excel export takes 4 minutes while the gateway gives up after 60 seconds, and a customer is told the payment failed although the money is gone. How to turn slow work into a job with a ticket, and how to repeat a payment request without charging twice."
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
If a task takes longer than the gateway's timeout, accept it now and do it later: return `202` with an address for checking progress, then let the client download the file from object storage. For a request that moves money, the client sends an `Idempotency-Key`, and a repeated call must get the result of the first one, never a "duplicate" error. Write down what each error code means, because clients use it to decide whether to call again.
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

Two things happened this week. On Tuesday an admin pressed "Export to Excel" for a 500 MB file. The server needs 4 minutes; the gateway gives up after 60 seconds and returns `504`. The server keeps going, unaware. The admin thinks it failed and presses again, so now two exports are running and the pod runs out of memory.

On Friday a customer paid. The money was taken, then the connection dropped. The app called again by itself, the server answered "Duplicated!", and the app showed "Payment failed". The customer called support.

Both have the same root: the response didn't make it back, and the caller doesn't know how far the other side got.

## Hand out a ticket

When you take clothes to the laundry you don't stand there waiting. You get a ticket and come back in the afternoon. An export API can do the same.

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

`POST /v1/exports` writes a job to a table and immediately returns `202 Accepted` with a `Location` header pointing to `/v1/jobs/001`. A 202 means received, not finished. The client calls that address every few seconds, and the server adds `Retry-After` to say when to ask again. When it's done, `/result` redirects to a signed download link that expires after 15 minutes. The file goes straight from object storage to the customer without passing through the app. If it has already been cleaned up, return `410`.

Creating the job has to be a `POST`. Put it behind a `GET` link, and a browser prefetching, a bot following links or a proxy retrying can each start another 500 MB export.

If the same job is already running, return the old ticket. Allow each user only a few jobs at a time, with a `429` beyond that.

## The worker shouldn't hold the whole file

Tuesday's pod died because `findAll()` loaded all the data into memory and then built the whole Excel file in memory as well. A worker should read a few thousand rows, write them out, and read on. Make the file ten times larger and memory use stays the same.

On PostgreSQL the driver only reads in portions when `autoCommit` is off and `fetchSize` is above 0; forget either one and it silently loads everything. Write with `SXSSFWorkbook` or CSV, and upload to object storage as you go.

Workers die halfway too. When one takes a job it writes `locked_until` and keeps extending it while it works. If the time passes with no extension, another worker picks the job up with `SKIP LOCKED` and does it again.

To find out when it's finished, asking every so often is enough for most clients. A partner with their own server can receive a webhook: sign it with `HMAC-SHA256` over the timestamp plus the raw body, and let the receiver reject old timestamps and skip any `event_id` it has already handled. Keep the status API as well, because webhooks can get lost.

## Call again without charging again

Friday's server did stop the duplicate. It just gave the wrong answer. Whoever calls again doesn't want to hear that the request is a duplicate; they want to know how the first one ended.

The client generates a key each time the customer presses pay, sends it in the `Idempotency-Key` header, and keeps the same key when it calls again. The server stores the key together with the response:

```java
@Transactional
public ResponseEntity<PaymentResponse> pay(String clientId, String key, PaymentRequest req) {
    String bodyHash = sha256(canonicalJson(req));
    // INSERT ... ON CONFLICT (client_id, key) DO NOTHING: returns 0 if the key exists
    if (keys.insertIfAbsent(clientId, key, bodyHash) == 0) {
        IdemRecord r = keys.find(clientId, key).orElseThrow();
        if (!r.bodyHash().equals(bodyHash)) throw new ApiException(422, "IDEMPOTENCY_KEY_REUSED");
        if (r.inProgress()) throw new ApiException(409, "REQUEST_IN_PROGRESS");
        return r.storedResponse();                               // the exact first response
    }
    PaymentResponse res = payments.execute(req);                 // charge, same transaction
    keys.complete(clientId, key, 201, res);
    return ResponseEntity.status(201).body(res);
}
```

When two requests with the same key arrive together, the second `INSERT` has to wait for the first to commit, and then it can read the stored result. Don't replace `ON CONFLICT` with catching a `DataIntegrityViolationException`: on PostgreSQL the transaction is broken after that error and you can't read anything more in it.

This code is right when the money lives in your own database. If you call an outside payment gateway, save the key and commit first, then call, then write the result. That is when the `409` branch gets something to do, and [the case where the gateway never answers](https://steelreed.com/en/interview/microservices/idempotency-key-external-call-timeout/) needs some thought of its own.

Not every error should be stored. A malformed body (`400`) shouldn't, so the customer can fix it and resend. "Insufficient balance" is a real result, so store it. If the database connection drops halfway, the key is rolled back with everything else, and the next call runs like the first.

## Write it down for the caller

Friday's app read `409` as a failure because nobody had told it otherwise. The documentation of each endpoint should have its required headers, a cURL command that works, and a table of error codes with a column for what the client should do: on `409` wait and call again with the same key, on `422` stop and fix the code.

Generate OpenAPI from the code so the two don't drift apart, and run the sample cURL commands in CI.

## Exercises

### Exercise 1: Review the AI's export endpoint

An AI writes `@GetMapping("/products/jobs/export") ResponseEntity<byte[]> export(@RequestParam String name)`. Inside, it calls `repo.findAll(spec)`, builds an `XSSFWorkbook` and returns a `byte[]`. Its note says "simple, works well with the test data". What happens with real data, and how would you redesign it?

::::deep[Solution to Exercise 1]
Past 60 seconds the client gets a `504` while the server keeps working, holding a thread and a database connection for minutes.

The query result, the workbook and the byte array all sit in the heap together. A few hundred MB of data and the memory is gone.

A `GET` can be repeated by anyone, machines included.

The redesign: `POST /v1/exports` returns `202` with a `Location`. A worker reads with a `fetchSize`, writes with `SXSSFWorkbook` or CSV, and uploads to object storage in parts. `GET /v1/jobs/{id}` carries `Retry-After`, `/result` returns `303` to a link that expires, and `410` once the file has been cleaned up.
::::

### Exercise 2: Reported as failed, but the money is gone

The log shows the first request returned `201` after 9 seconds. The client's timeout is 8 seconds. It called again with the same `Idempotency-Key`, got `409 Duplicated!` and showed "Payment failed". Where do you fix it?

::::deep[Solution to Exercise 2]
Fix the server first. The second call came after the first had finished, so it must return the same `201` with the stored payment. `409` is only for when the first one is still running, together with `Retry-After`.

Fix the client: on `409 REQUEST_IN_PROGRESS`, wait and call again with the same key, and show "processing" in the meantime. A timeout of 8 seconds for something that sometimes takes 9 is too tight; extend it, or turn slow payments into a job.

Then clean up. Find the keys with a stored `201` that the app recorded as failed, and contact those customers before they call you.
::::

## Useful phrases for interviews

- "Anything that takes longer than a gateway timeout becomes an async job: we return 202 with a Location header and let the client poll."
- "The worker streams rows with a server-side cursor and uploads in parts, so memory stays flat no matter how big the file is."
- "Results are served through a short-lived presigned URL, so the file never passes through our app servers."
- "Webhooks are signed with an HMAC over the raw body plus a timestamp, and the receiver deduplicates on the event id."
- "A unique constraint alone isn't idempotency; the retry has to get the original response back."
- "If the same key arrives with a different payload, we reject it with a 422 instead of replaying the old result."
- "The first three digits of our error code always match the HTTP status, and a test enforces that."
- "We generate the mechanical part of the docs from OpenAPI and only hand-write the business rules."
