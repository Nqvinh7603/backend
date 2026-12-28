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

`POST /exports` only creates a job and answers at once, while a background worker builds the file. The client follows the job status and downloads the file when it's ready.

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

## 1. `POST /exports` returns 202 before the file exists

A user clicks to export a 500 MB file. If that request waits for the file, the load balancer is likely to cut it off, the client retries and the server runs yet another export. Separate creating the job from asking about it and every request stays short:

```http
POST /exports            → 202 Accepted  Location: /exports/exp_123
GET  /exports/exp_123    → 200 {"status":"RUNNING","progress":42}
GET  /exports/exp_123    → 200 {"status":"SUCCEEDED","downloadUrl":"https://..."}
```

`201` says the resource has been created, so a client would expect to download it right away. `202` only says the server has accepted the work.

## 2. Keeping jobs from being duplicated, lost or stuck

- Idempotency key: two clicks still give one job.
- Outbox: the job and its message are saved in the same transaction, so a saved job is always sent to a worker.
- Read the data in batches and write the file as you go, so the worker doesn't run out of memory.
- Heartbeat: if a worker dies, another one picks up the job.

## 3. Choosing polling, webhook or SSE to report the result

Start with polling, because any client can do it and the server has no connection to keep open. If the receiver is another server, send a webhook when the job is done. SSE suits a web page that shows live progress.

## Follow-up questions

- **Why not return the file in the response?** A connection that stays silent for minutes is likely to be cut by the load balancer (AWS ALB defaults to 60 seconds), and a drop halfway means starting over.
- **How do you protect a webhook?** Sign it with HMAC, include a timestamp to block replays, and dedupe by event id.
- **Trap:** Returning `200` with `"status":"processing"`. Clients and monitoring tools that only look at the HTTP code will treat the work as finished.
