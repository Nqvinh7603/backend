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

An **idempotent** operation gives the **same end result** whether it runs once or many times. The sender can't tell **a lost request from a lost response**, so it must retry, which means any channel can **duplicate**. The surest guard is a **unique constraint in the DB**.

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

## 1. What does idempotent mean?

Like a lift call button: press it once or ten times, the lift comes once. A "Pay" button that isn't idempotent charges twice on a double click.

| Semantics | How | Risk |
|---|---|---|
| At-most-once | no retry | loss |
| At-least-once | retry until acked | duplicates |
| Exactly-once | at-least-once + receiver dedup | design effort |

## 2. Why isn't check-then-insert enough?

```java
if (!repo.existsByRequestId(id)) repo.save(order); // both requests see "not there"
```

- Only a **unique constraint** (`UNIQUE (user_id, request_id)`) blocks the second copy when two requests arrive together.
- Catch `DataIntegrityViolationException` and **return the earlier result**.

## 3. Can a distributed lock replace it?

**No.** A lock only prevents two runs **at the same time**. A retry arriving **after** the lock is released runs again, and a lock can expire midway. Idempotency needs a **durable record** that the work was done.

Other ways: `UPDATE ... WHERE status = 'PENDING'`, or `SET x = 5` instead of `x = x + 1`.

## Follow-up questions

- **Which HTTP methods are idempotent?** GET, PUT, DELETE per the spec; POST needs an idempotency key.
- **A duplicate arrives while the first is still running?** Return 409 so the client retries later; don't run in parallel.
- **Trap:** "Turning on Kafka exactly-once removes duplicates." It only applies inside Kafka, not to your DB or external APIs.
