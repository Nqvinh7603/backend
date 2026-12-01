---
title: "What is idempotency and why do distributed systems need it?"
level: junior
access: free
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
---

## Short answer

An **idempotent** operation leaves the **same final state** whether it runs once or many times. A sender **can't tell "request lost" from "response lost"**, so it must retry, and retries make every channel **at-least-once**; the surest way to block duplicates is a **unique constraint in the DB**.

```mermaid
flowchart TD
  S["Send request"] -->|"timeout"| Q["Request or response lost?"]
  Q -->|"unknown, retry"| D["Receiver sees it twice"]
  D --> U["UNIQUE blocks the second"]
  U --> R["Return the old result"]
```

**3 points to say:**

1. **Idempotent** = run many times, **same final state**; retries are mandatory, so every channel is really **at-least-once**.
2. Use a **unique constraint** in the DB, catch the duplicate error and return the old result; **check-then-insert** has a race.
3. A **distributed lock** only reduces contention, it **doesn't replace idempotency**: a retry after the lock is released runs again.

## 1. What delivery semantics exist?

| Semantics | How | Risk |
|---|---|---|
| At-most-once | No retries | Loss |
| At-least-once | Retry until acked | Duplicates |
| Exactly-once | At-least-once + receiver dedup | Design effort |

Exactly-once **delivery** over an unreliable network is impossible; what you can achieve is **exactly-once processing**: idempotent consumers, a dedupe store, unique constraints.

## 2. Why isn't check-then-insert enough?

```java
if (!repo.existsByRequestId(id)) repo.save(order); // race: both requests see "not there"
```

- Only a **unique constraint** (`UNIQUE (user_id, request_id)`) sees every concurrent request and blocks the second row.
- Catch `DuplicateKeyException` and **return the original result**.

## 3. Can a distributed lock replace idempotency?

- **No**. A lock only prevents two runs **at the same time**.
- A retry arriving **after** the first run released the lock still runs again; the lock can also **expire** before the first run finishes.
- Idempotency needs **a durable record** that the work was done; a lock is just an optimisation that reduces contention.

## 4. Other techniques?

- **Conditional UPDATE** on state: `WHERE status = 'PENDING'`.
- **Naturally idempotent** operations: `SET x = 5` instead of `x = x + 1`.
- **Versions** (optimistic locking).

## Follow-up questions

- **Which HTTP methods are idempotent?** GET, PUT, DELETE per the spec; POST needs an idempotency key.
- **What should the dedupe key be?** Business-based (event id, `campaign_id + user_id`), not time-based.
- **An everyday example?** A lift call button: press it once or ten times and the lift comes once. A "Pay" button without an idempotency key charges twice on a double click.
- **What if a duplicate arrives while the first request is still running?** The idempotency record is `IN_PROGRESS`: return **409** (or 425/202) so the client retries later, don't run both; once done, store the response and replay it verbatim for repeats.
- **Trap:** "Kafka exactly-once removes duplicates." It applies only within Kafka's read-process-write loop, not to a DB or external APIs.

::::deep[What Kafka's idempotent producer protects against]
`enable.idempotence=true` attaches a producer id and sequence number to each batch, so the broker discards duplicates when **the producer retries a send to the broker**. It knows nothing about whether a consumer finished processing: a consumer that crashes before committing its offset rereads the message and processes it again. So consumers still need their own dedup (a processed_event table, upserts).
::::
