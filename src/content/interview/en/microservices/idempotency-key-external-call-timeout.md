---
title: "A create-transaction API call timed out: do you resend, and how do you claim idempotency keys around external calls?"
level: senior
access: pro
order: 190
tags: [idempotency, timeout, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan, timeout-retry-va-circuit-breaker]
related: [idempotency-distributed-systems, timeout-retry-backoff-jitter, payment-reconciliation-late-ipn]
---

## Short answer

A timeout means "unknown": the other side may already have created the transaction. Resend only with an idempotency key (same key, the other side returns the original result); without one, query status by your own reference, mark it `UNKNOWN` and let reconciliation resolve it. On your side, if the whole operation lives in one DB, claim the key in the same transaction; if there is an external call, use two phases IN_PROGRESS → COMPLETED.

## Deep dive

### One transaction

The key, data changes and response commit together; a concurrent duplicate waits on the unique index and then sees the existing row. Simple and correct, but only when there's no external I/O.

### Two phases

```text
1. INSERT idempotency_key(key, status=IN_PROGRESS, locked_until=now()+30s)  -- commit
2. Call the external API, passing the same key (Idempotency-Key header)
3. UPDATE status=COMPLETED, response=...                                     -- commit
```

You can't keep a transaction open while waiting on HTTP. You must handle:
- A duplicate while the key is IN_PROGRESS → return `409` (or wait briefly).
- A stuck key because the process died between steps 2 and 3 → an expiring lease lets the next attempt continue; this is safe only because the external call is also idempotent by key.
- Store a request fingerprint: same key with a different body → `422`.

### A real bug

A user reports "room already booked" right after booking successfully: the retry re-ran the whole flow and found the nights BOOKED by its own first attempt. Fix: unique `(user_id, request_id)`, claim it before locking availability, return the existing booking on repeats.

A connect timeout (request never left) is safer to retry than a read timeout.

## Tips & follow-ups

- Follow-up: "How long do you keep keys?" → longer than the client's retry window (often 24 hours), then expire via TTL.
- Senior angle: the client generates the key (UUID) once per business intent, not per retry.
- `UNKNOWN` needs a process: query job + reconciliation, not asking the user to click again.
- **Common misconception:** a timeout means failure, so just resend. That's how customers get charged twice.
