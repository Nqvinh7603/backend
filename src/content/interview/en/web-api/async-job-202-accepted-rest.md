---
title: "How do you design an API for long-running work like exporting a file of several hundred MB?"
level: senior
access: pro
order: 170
tags: [async, rest, api-design, webhook]
posts: [rest-api-async-job-va-idempotency-key]
related: [idempotency-key-rest-api, http-status-codes-rest-api, timeout-budget-sync-service-calls]
---

## Short answer

Don't hold the request open: `POST /exports` creates a job and returns `202 Accepted` with `Location: /exports/{id}`; the client tracks status by polling, webhook or SSE. A worker processes it from a queue, writes the file to object storage (S3), and when done the status carries a time-limited pre-signed URL so the client downloads straight from storage. Use `201` when the resource really exists at response time; `202` when you've only accepted the work.

## Deep dive

### Flow
```http
POST /exports  {"type":"orders","from":"2026-01-01"}
Idempotency-Key: 6f1c...
→ 202 Accepted
  Location: /exports/exp_123
  {"id":"exp_123","status":"PENDING"}

GET /exports/exp_123
→ 200 {"status":"RUNNING","progress":42}
→ 200 {"status":"SUCCEEDED","downloadUrl":"https://s3...&X-Amz-Expires=900"}
```
- Save the job and publish the message in one transaction (outbox) so jobs aren't lost.
- The worker streams data with a cursor rather than loading it into the heap, writing via multipart upload.
- States: `PENDING → RUNNING → SUCCEEDED | FAILED | CANCELLED`, with an `error` on failure.
- An idempotency key so double-clicking doesn't create two jobs; cap concurrent jobs per user.

### Notifying completion: which mechanism
| Option | Fits | Downside |
|---|---|---|
| Polling | Simple, any client | Extra requests; hint with `Retry-After` |
| Webhook | Server-to-server | Receiver must be public, handle retries/duplicates |
| SSE | Browser needing progress updates | Holds a connection, one-way |
| WebSocket | Two-way interaction | Complex, overkill for job notifications |

### Securing the webhook receiver
Verify an HMAC signature over the raw body with a shared secret, include a timestamp in the signature and reject events older than ~5 minutes (anti-replay); compare in constant time. Dedupe by event id because senders retry at-least-once; return `2xx` fast and process asynchronously.

## Tips & follow-ups

- Follow-up: why not stream the file in the response? A multi-minute request gets cut by LBs/proxies (60s timeouts), ties up a thread, and can't resume.
- Senior point: lifecycle rules delete files after N days, check permissions when issuing URLs, and audit — exports are a data-leak channel.
- Stuck jobs: heartbeats + timeouts so another worker can pick them up; count attempts.
- **Common misconception:** returning `200` with `"status":"processing"` is enough. `202` + `Location` is the standard contract clients and gateways understand.
