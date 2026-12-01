---
title: "How do you design an API for long-running work like exporting a file of several hundred MB?"
level: senior
access: pro
order: 290
subtopic: rest-design
tags: [async, rest, api-design, webhook]
posts: [rest-api-async-job-va-idempotency-key]
related: [idempotency-key-rest-api, http-status-codes-rest-api, timeout-budget-sync-service-calls]
quiz:
  question: "Exporting a 500 MB file takes several minutes. What should `POST /exports` return?"
  options:
    - "`201 Created` right away, even though the file does not exist yet"
    - "`200 OK`, keeping the request open until the file is done"
    - "`202 Accepted` with `Location: /exports/{id}` so the client can track the job"
    - "Switch to `GET /exports/run` returning the file straight to the browser"
  answer: 2
  why: "`202` says the work was accepted but is not done, and `Location` points to the job status. `201` is only for a resource that already exists on return; holding the request open hits LB and proxy timeouts."
---

## Short answer

For long work, **don't hold the request open**: `POST /exports` creates a job and returns **`202 Accepted`** with **`Location: /exports/{id}`**. When it is done, the client downloads straight from storage through a **time-limited pre-signed URL**.

```mermaid
flowchart TD
  C["POST /exports"] -->|"202 + Location"| Q["job into queue"]
  Q --> W["worker processes"]
  W --> S["file to S3"]
  C -->|"polling / webhook / SSE"| G["GET job status"]
  S --> G
  G -->|"pre-signed URL"| D["client downloads directly"]
```

**3 points to say:**

1. `POST` creates a job and returns **`202` + `Location`**; `201` only when the resource **already exists** at response time.
2. The worker writes the file to **object storage**; the job status carries a **time-limited pre-signed URL**.
3. Report the result via **polling, webhook or SSE** depending on the client; prevent duplicates with an **idempotency key**, outbox and job heartbeats.

## 1. What does the API flow look like?

```http
POST /exports  {"type":"orders","from":"2026-01-01"}
Idempotency-Key: 6f1c...
→ 202 Accepted   Location: /exports/exp_123   {"id":"exp_123","status":"PENDING"}

GET /exports/exp_123
→ 200 {"status":"RUNNING","progress":42}
→ 200 {"status":"SUCCEEDED","downloadUrl":"https://s3...&X-Amz-Expires=900"}
```

States: `PENDING → RUNNING → SUCCEEDED | FAILED | CANCELLED`, with an `error` on failure.

## 2. What does the server need?

- **Outbox**: store the job and publish the message in one transaction, so no job is lost.
- **Cursor streaming**: never load everything into the heap; write with multipart upload.
- **Idempotency key**: a double click doesn't create two jobs; cap concurrent jobs per user.
- **Stuck jobs**: heartbeat + timeout so another worker picks it up, with an attempt counter.

## 3. How do you report the result?

| Approach | Fits | Drawback |
|---|---|---|
| Polling | Simple, any client | Extra requests; hint with `Retry-After` |
| Webhook | Server-to-server | Receiver must be public, handle retries/duplicates |
| SSE | Browsers needing progress | Holds a connection, one-way |
| WebSocket | Two-way interaction | Complex, overkill for job notifications |

## 4. How do you protect a webhook receiver?

- Verify an **HMAC signature** over the raw body with a shared secret, compared in constant time.
- Put a **timestamp** in the signature and reject events older than ~5 minutes (replay protection).
- **Dedupe by event id**: senders retry at-least-once.
- Return `2xx` fast and process asynchronously.

## Follow-up questions

- **Why not stream the file in the response?** Multi-minute requests get cut by LBs/proxies (60s timeouts), tie up threads and can't resume.
- **Cleanup and security?** A lifecycle rule deleting files after N days, permission checks when issuing URLs, audit logs, since exports are a data-leak channel.
- **Cancelling a job?** `DELETE /exports/{id}` or `POST .../cancel`; the worker checks the cancel flag between batches.
- **Trap:** "Returning `200` with `"status":"processing"` is enough." `202` + `Location` is the standard contract clients and gateways understand.
