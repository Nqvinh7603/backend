---
title: "What is idempotency and why do distributed systems need it?"
level: junior
access: free
order: 90
tags: [idempotency, delivery-semantics, distributed-systems]
posts: [idempotency-trong-he-thong-phan-tan]
related: [idempotency-key-external-call-timeout, timeout-retry-backoff-jitter, webhook-handler-security-ordering]
---

## Short answer

An idempotent operation leaves the same final state whether it runs once or many times. Distributed systems need it because a sender can't tell "the request was lost" from "the response was lost", so it must retry, and retries turn every channel into at-least-once. If the receiver is idempotent, retries are harmless. The reliable way is a unique constraint in the DB, not a check in code.

## Deep dive

### Delivery semantics

| Semantics | How | Risk |
|---|---|---|
| At-most-once | No retries | Loss |
| At-least-once | Retry until acked | Duplicates |
| Exactly-once | At-least-once + receiver dedupe | Design effort |

Exactly-once delivery over an unreliable network is impossible; what you can achieve is **exactly-once processing**: idempotent consumers, a dedupe store, unique constraints.

### Why check-then-insert isn't enough

```java
if (!repo.existsByRequestId(id)) repo.save(order); // race
```

Two concurrent requests both see "not there" and both insert. Only a unique constraint (`UNIQUE (user_id, request_id)`) sees every concurrent request and rejects the second row; catch `DuplicateKeyException` and return the existing result.

### A distributed lock does not replace idempotency

A lock only prevents two runs at the same time. A retry arriving after the first run released the lock still runs again; the lock may also expire before the first run finishes. Idempotency needs a **durable** record that the work was done; a lock is just an optimisation that reduces contention.

Other techniques: conditional updates on state (`WHERE status = 'PENDING'`), naturally idempotent operations (`SET x = 5` instead of `x = x + 1`), versions.

## Tips & follow-ups

- Follow-up: "Which HTTP methods are idempotent?" → GET, PUT, DELETE per spec; POST needs an idempotency key.
- Kafka's idempotent producer only dedupes between producer and broker; consumers still have to dedupe.
- Senior angle: pick the dedupe key from the business (event id, `campaign_id + user_id`), not from time.
- **Common misconception:** Kafka exactly-once removes all duplicates. It only covers read-process-write within Kafka, not your DB or external APIs.
