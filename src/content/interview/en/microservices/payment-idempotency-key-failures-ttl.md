---
title: "A payment API with idempotency keys: do you store a 500, what about a key stuck in `PROCESSING` after a pod dies, and a client retrying after the key expired?"
level: senior
access: pro
order: 350
subtopic: resilience
tier: extended
tags: [idempotency, payment, reliability, api-design]
posts: [idempotency-trong-he-thong-phan-tan, rest-api-async-job-va-idempotency-key, idempotency-kafka-va-ipn-thanh-toan]
related: [idempotency-key-rest-api, idempotency-key-external-call-timeout, idempotency-distributed-systems, payment-reconciliation-late-ipn]
quiz:
  question: "Keys expire after 24 hours. A mobile app queues a payment while offline and retries 30 hours later with the same key. What stops a double charge?"
  options:
    - "Nothing is needed: the same key is always recognised"
    - "The key is gone, so it is a new request; a business constraint such as UNIQUE per `order_id` must block the second charge"
    - "Make the TTL infinite so every key is kept forever"
    - "Reject any request with an unknown key with 404"
  answer: 1
  why: "Past the TTL the server no longer remembers the key, so the idempotency key cannot help. The second line is a constraint per order: one order has at most one successful charge."
  wrong:
    - "After 24 hours the key is deleted and the server has nothing to compare, so a retry at 30 hours looks brand new."
    - "Keeping every key forever grows the store without end. A key is one layer; the per-order constraint is still needed."
    - "Every first request carries an unknown key, so rejecting unknown keys blocks all legitimate payments."
---

## Short answer

Once processing has happened, store the result and replay it exactly, errors included. Delete the key only if the failure came before any side effect.

```mermaid
flowchart TD
  R["Request + key"] --> I{"INSERT key<br/>ON CONFLICT?"}
  I -->|"new"| P["PROCESSING,<br/>locked_until"]
  I -->|"running"| C["409 + Retry-After"]
  I -->|"done"| S["Replay stored result"]
  P --> X{"Failed before calling<br/>the payment gateway?"}
  X -->|"yes"| F["Delete key, allow retry"]
  X -->|"no"| D["Store final result"]
```

**3 points to say:**

1. Release the key only if nothing happened yet.
2. Taking over `PROCESSING` means asking the gateway first.
3. Past the TTL, a UNIQUE per order blocks double charges.

## 1. Keep or delete the key depending on whether the gateway was called

Two 500s can mean very different things. If the DB failed before the gateway call, no money moved and running again from the start is safe. If the failure came after the call, the customer may already be charged, so the key has to stay.

| Failure happened | What to do with the key |
|---|---|
| Validation, insufficient funds (4xx) | store it, replay it as is |
| Before calling the gateway (DB hiccup) | delete the key, let the retry run again |
| After calling the gateway | keep the key, status `UNKNOWN`, ask the gateway or reconcile |

## 2. `locked_until` lets a retry take over a key stuck in `PROCESSING`

```sql
INSERT INTO idem_keys (client_id, key, req_hash, status, locked_until)
VALUES (:c, :k, :h, 'PROCESSING', now() + interval '30 seconds')
ON CONFLICT (client_id, key) DO NOTHING;
```

When a pod dies midway, its key stays in `PROCESSING`. After 30 seconds the next retry may take it over with an `UPDATE` conditioned on `locked_until < now()`, so only one request wins.

That request must ask the gateway by reference whether the charge went through before deciding to call again. Always send the key to the gateway so it can reject duplicates too.

## 3. After the 24-hour TTL, a constraint on `order_id` blocks the second charge

The TTL must be longer than the period in which clients retry. After that the key is gone, so a retry looks like a new request.

What remains is a partial unique index on the payments table: `(order_id) WHERE status IN ('PROCESSING', 'UNKNOWN', 'SUCCEEDED')`. Insert the payment row before calling the gateway, and stop if the order is already there.

## Follow-up questions

- **Redis or the DB?** The DB: key and result in the same transaction. Redis is fast but can lose keys on failover.
- **The outbound gateway call times out?** See [claiming a key around an outbound call](https://steelreed.com/en/interview/microservices/idempotency-key-external-call-timeout/).
- **Trap:** If you delete the key on every 500, sometimes the gateway has already charged and the retry charges again.
