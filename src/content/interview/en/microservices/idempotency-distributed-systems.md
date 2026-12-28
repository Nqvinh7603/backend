---
title: "What is idempotency and why do distributed systems need it?"
level: junior
access: pro
order: 320
subtopic: resilience
tags: [idempotency, delivery-semantics, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan]
related: [idempotency-key-external-call-timeout, timeout-retry-backoff-jitter, webhook-handler-security-ordering]
quiz:
  question: "A handler does `SELECT` to see if `payment_id` exists and `INSERT`s if not. Two retries of the same request arrive at once. Result?"
  options:
    - "Safe, because `SELECT` before `INSERT` is enough to stop duplicates"
    - "Safe with a distributed lock, nothing else needed"
    - "Both can see nothing and both insert; you need a unique constraint"
    - "The DB merges two identical inserts, so there is only one row"
  answer: 2
  why: "Check-then-insert has a race: both reads see nothing. A unique constraint in the DB is what reliably blocks it; a distributed lock only reduces contention, and a retry after the lock is released still runs again."
  wrong:
    - "There is a gap between `SELECT` and `INSERT`: both requests read nothing before either has written."
    - "A lock can expire while its holder is paused, and then both insert again. A unique constraint must still be the last guard."
    - "A DB never merges rows. Without a unique constraint two identical `INSERT`s give two rows."
---

## Short answer

An idempotent operation leaves the same result however many times it runs. A sender that times out has to send again, so the receiver may see the request twice. The surest guard is a unique constraint in the DB.

```mermaid
flowchart TD
  S["Send request"] -->|"timeout"| Q["Request or response lost?"]
  Q -->|"unknown, retry"| D["Receiver sees it twice"]
  D --> U["UNIQUE blocks the second"]
  U --> R["Return the earlier result"]
```

**3 points to say:**

1. Retries are mandatory, so duplicates happen.
2. Check-then-insert has a race condition.
3. A lock does not replace idempotency.

## 1. A timeout forces the sender to retry

A customer taps "Pay" and gets a timeout. They don't know whether the money left their account, and neither does the app. Maybe the request never arrived. Maybe the server charged the card and the reply was lost on the way back.

Don't resend and you may lose the order (at-most-once). Resend until you get a confirmation and you may charge twice (at-least-once). Most systems resend and let the receiver drop duplicates. That is what "exactly-once" usually means in practice.

## 2. Race condition when two retries arrive together

```java
if (!repo.existsByRequestId(id)) repo.save(order); // both requests see "not there"
```

Both check before either has written, so the order is saved twice. Add `UNIQUE (user_id, request_id)` and the DB only accepts the first. The second throws `DataIntegrityViolationException`; catch it, read the saved order in a new transaction and return that.

Sometimes you don't need this key at all: `UPDATE ... WHERE status = 'PENDING'` changes no rows the second time, and `SET x = 5` still gives 5 when repeated, unlike `x = x + 1`.

## 3. Why a distributed lock doesn't replace idempotency

A distributed lock only prevents two runs at the same time. A retry that comes a few seconds late gets the lock and charges again. The lock can also expire while its holder is paused. You need a durable record in the DB that this work was done.

## Follow-up questions

- **Which HTTP methods are idempotent?** Per the spec GET, PUT and DELETE are. POST needs an idempotency key.
- **A duplicate arrives while the first is still running?** Return 409 so the client tries again later.
- **Trap:** Turn on Kafka's exactly-once and relax, and your DB or an external API can still be written twice, because it only works inside Kafka.
