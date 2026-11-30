---
title: "How do you design an API for long-running work like exporting a file of several hundred MB?"
level: senior
access: pro
order: 290
subtopic: rest-design
tags: [async, rest, api-design, webhook]
posts: [rest-api-async-job-va-idempotency-key]
related: [idempotency-key-rest-api, http-status-codes-rest-api, timeout-budget-sync-service-calls]
---

## Short answer

**Don't hold the request open**: `POST /exports` creates a job and returns **`202 Accepted`** with **`Location: /exports/{id}`**; the client tracks it by polling, webhook or SSE. A worker processes it from a queue and writes the file to **object storage** (S3); when done, the status contains a **time-limited pre-signed URL** so the client downloads straight from storage. Use `201` when the resource **already exists** at response time; `202` when the work is **only accepted**.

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

## Summary

- `POST` creates a job, returns `202` + `Location`.
- The worker writes to object storage and returns an expiring pre-signed URL.
- Polling/webhook/SSE depending on the client.
- Idempotency key, outbox, heartbeats for jobs.

## Follow-up questions

- **Why not stream the file in the response?** Multi-minute requests get cut by LBs/proxies (60s timeouts), tie up threads and can't resume.
- **Cleanup and security?** A lifecycle rule deleting files after N days, permission checks when issuing URLs, audit logs, since exports are a data-leak channel.
- **Cancelling a job?** `DELETE /exports/{id}` or `POST .../cancel`; the worker checks the cancel flag between batches.
- **Trap:** "Returning `200` with `"status":"processing"` is enough." `202` + `Location` is the standard contract clients and gateways understand.
