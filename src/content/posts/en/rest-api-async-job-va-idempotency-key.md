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
### Synchronous exports time out and run out of memory
A 500 MB export takes minutes, longer than the gateway timeout (usually 60 s). Doing it synchronously causes four problems.

- The client gets `504`, retries, and two jobs run
- `findAll()` loads the whole result into heap: OOM
- Threads and DB connections are held for minutes
- A dropped connection means starting over

### Async jobs return 202 and a presigned URL
`POST` creates the job and returns **`202`** with a `Location`. The client polls, then downloads from object storage through a **presigned URL**.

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

### Handling failed jobs and signing webhooks
The worker streams from the DB and uploads in parts, so memory doesn't grow with the file. Webhooks are signed with HMAC over the timestamp and raw body.

| Failure | Defense |
| --- | --- |
| Worker dies midway | Lease `locked_until` expires, another worker redoes it |
| Result file cleaned up | Return `410 Gone`, not `500` |
| Guessing other users' job ids | UUIDs plus an ownership check |
| Too many jobs | Per-user job limit, return `429` |

### Idempotency-Key stores and returns the first response
A UNIQUE constraint only blocks the second row. An **Idempotency-Key** also gives a retry the first response.

```mermaid
flowchart TD
  A["Request + Idempotency-Key"] --> B{"Key seen?"}
  B -->|no| C["Insert IN_PROGRESS, process, store response"]
  B -->|"yes, different body"| D["422"]
  B -->|"yes, in progress"| E["409 or wait"]
  B -->|"yes, COMPLETED"| F["Return stored response"]
```

### Response envelope and business error codes
An **envelope** of `meta` and `data` gives every response one structure. The 6-digit code joins the HTTP status and an error number.

```json
{ "meta": { "code": "422001",
    "type": "INSUFFICIENT_DEBIT_AMOUNT",
    "request_id": "c0a8012e-..." },
  "data": null }
```

### Remember
- The client reuses its key on retry; keys are unique per `(client_id, key)`.
- Don't store validation `400`s, only settled business results.
- New systems should use Problem Details (RFC 9457) for errors.
- Generate OpenAPI from code and run sample cURLs in CI.
### Interview points
- When is it `202`, not `201`? → When the job is accepted but unfinished.
- How do you secure a webhook receiver? → Check the HMAC, reject old timestamps, skip repeated `event_id`s.
- Same key but a different body? → Return `422`, not the old result.
### Common mistakes
- Creating jobs via `GET`, so crawlers and proxy retries start more.
- Answering a retry with "Duplicated!", so the client thinks payment failed.
- Sending code `400001` with HTTP `401`, which doesn't match.
::::

Two things happened this week. On Tuesday an admin pressed "Export to Excel" for a 500 MB file. The server needs 4 minutes; the gateway gives up after 60 seconds and returns `504`. The server keeps going, unaware. The admin thinks it failed and presses again, so now two exports are running and the pod runs out of memory.

On Friday a customer paid. The money was taken, then the connection dropped. The app called again by itself, the server answered "Duplicated!", and the app showed "Payment failed". The customer called support.

Both have the same cause: the response didn't make it back, and the caller doesn't know how far the server got.

## Return 202 Accepted and let the client poll the job status

When work takes longer than the timeout, the API should accept the request, immediately return an address for checking progress, and leave the export to a worker. This is called an async job.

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

Creating the job has to be a `POST`. With a `GET`, a browser prefetching, a bot following links or a proxy retrying can each start another 500 MB export.

If the same job is already running, return the address of that job. Allow each user only a few jobs at a time, with a `429` beyond that.

## Have the worker stream the file, hold a lease and send webhooks

Tuesday's pod died because `findAll()` loaded all the data into memory and then built the whole Excel file in memory as well. A worker should read a few thousand rows, write them out, and read on. Make the file ten times larger and memory use stays the same.

On PostgreSQL the driver only reads in portions when `autoCommit` is off and `fetchSize` is above 0. Forget either one and the driver loads the whole result without any warning. Write with `SXSSFWorkbook` or CSV, and upload to object storage as you go.

Workers sometimes die halfway. When one takes a job it writes `locked_until` and keeps extending it while it works; this time-limited hold on the job is called a lease. If the time passes with no extension, another worker picks the job up with `SKIP LOCKED` and does it again.

To find out when it's finished, asking every so often is enough for most clients. A partner with their own server can receive a webhook: sign it with `HMAC-SHA256` over the timestamp plus the raw body, and let the receiver reject old timestamps and skip any `event_id` it has already handled. Keep the status API as well, because a webhook may never arrive.

## Use an Idempotency-Key so retries don't charge twice

Friday's server did stop the second charge, but its response was wrong. The client calls again to learn how the first request ended, and a "duplicate" error doesn't tell it that.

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

This code is right when the money lives in your own database. If you call an outside payment gateway, save the key and commit first, then call, then write the result. A second request can then find the key still in progress and get a `409`, while [the case where the gateway never answers](https://steelreed.com/en/interview/microservices/idempotency-key-external-call-timeout/) has to be handled separately.

Not every error should be stored. A malformed body (`400`) shouldn't, so the customer can fix it and resend. "Insufficient balance" is a real result, so store it. If the database connection drops halfway, the key is rolled back with everything else, and the next call runs like the first.

## Document error codes and generate OpenAPI from code

Friday's app read `409` as a failure because the documentation didn't say what it meant. The documentation of each endpoint should have its required headers, a cURL command that works, and a table of error codes with a column for what the client should do: on `409` wait and call again with the same key, on `422` stop and fix the code.

Generate OpenAPI from the code so the documentation always matches the API, and run the sample cURL commands in CI.

## Exercises

### Exercise 1: Fix an export endpoint that uses GET and byte[]

An AI writes `@GetMapping("/products/jobs/export") ResponseEntity<byte[]> export(@RequestParam String name)`. Inside, it calls `repo.findAll(spec)`, builds an `XSSFWorkbook` and returns a `byte[]`. Its note says "simple, works well with the test data". What happens with real data, and how would you redesign it?

::::deep[Solution to Exercise 1]
Past 60 seconds the client gets a `504` while the server keeps working, holding a thread and a database connection for minutes.

The query result, the workbook and the byte array all sit in the heap together. A few hundred MB of data and the memory is gone.

A `GET` can be repeated by a browser, a bot or a proxy on its own, and each repeat starts another export.

The redesign: `POST /v1/exports` returns `202` with a `Location`. A worker reads with a `fetchSize`, writes with `SXSSFWorkbook` or CSV, and uploads to object storage in parts. `GET /v1/jobs/{id}` carries `Retry-After`, `/result` returns `303` to a link that expires, and `410` once the file has been cleaned up.
::::

### Exercise 2: A retry gets 409 although the payment succeeded

The log shows the first request returned `201` after 9 seconds. The client's timeout is 8 seconds. It called again with the same `Idempotency-Key`, got `409 Duplicated!` and showed "Payment failed". Where do you fix it?

::::deep[Solution to Exercise 2]
Fix the server first. The second call came after the first had finished, so it must return the same `201` with the stored payment. `409` is only for when the first one is still running, together with `Retry-After`.

Fix the client: on `409 REQUEST_IN_PROGRESS`, wait and call again with the same key, and show "processing" in the meantime. A timeout of 8 seconds for something that sometimes takes 9 is too tight; extend it, or turn slow payments into a job.

Finally, take care of the customers already affected. Find the keys with a stored `201` that the app recorded as failed, and contact those customers before they call you.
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
