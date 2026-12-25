---
status: hidden
title: "How do you design an API for long-running work like exporting a file of several hundred MB?"
level: senior
access: pro
order: 290
subtopic: rest-design
tier: extended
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
  wrong:
    - "`201` says the resource is already created, so the client would expect to download it. Accepted but unfinished work is `202`."
    - "A request open for minutes gets cut by LB, proxy or client timeouts, and the client's retry starts yet another export."
    - "It still holds a request for minutes, and adds a GET with side effects: prefetch or retries would run the export again."
---

## Short answer

For long work, **don't hold the request open**: `POST /exports` creates a job and returns **`202 Accepted`** with **`Location`** to track it; when done, the client downloads via an **expiring link**.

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

1. Return `202` + `Location`, not `201`.
2. The file goes to storage; return an expiring link.
3. Report results by polling, webhook or SSE.

## 1. What does the API flow look like?

Like dropping off laundry: the shop gives you a ticket (`202` + job id), you come back and ask with the ticket instead of waiting at the counter.

```http
POST /exports            → 202 Accepted  Location: /exports/exp_123
GET  /exports/exp_123    → 200 {"status":"RUNNING","progress":42}
GET  /exports/exp_123    → 200 {"status":"SUCCEEDED","downloadUrl":"https://..."}
```

## 2. What does the server need?

- **Idempotency key**: clicking twice doesn't create two jobs.
- **Outbox**: save the job and send the message in one transaction, so no job is lost.
- **Read data in batches**, never all into memory.
- **Heartbeat**: a stuck job gets picked up by another worker.

## 3. How do you report the result?

| Method | Fits when |
|---|---|
| Polling | Simple, any client |
| Webhook | Server calling server |
| SSE | A browser needs live progress |

## Follow-up questions

- **Why not return the file in the response?** A request of several minutes gets cut by the load balancer (60-second timeout) and can't resume.
- **How do you protect a webhook?** HMAC signature, a timestamp against replays, dedupe by event id.
- **Trap:** "Returning `200` with `"status":"processing"` is enough." `202` + `Location` is the standard contract.
