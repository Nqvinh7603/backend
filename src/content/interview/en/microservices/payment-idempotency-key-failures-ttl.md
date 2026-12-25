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

Once processing starts, **store and replay the exact result**, errors included; only **release the key** if the failure came **before any side effect**.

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

## 1. Do you store errors?

Like a bank counter: if nothing touched the account, the customer can simply try again; once money moved, you hand back the same receipt.

| Failure happened | What to do with the key |
|---|---|
| Validation, insufficient funds (4xx) | store it, replay it as is |
| Before calling the gateway (DB hiccup) | delete the key, let the retry run again |
| After calling the gateway | keep the key, status `UNKNOWN`, ask the gateway or reconcile |

## 2. A key stuck in `PROCESSING`

```sql
INSERT INTO idem_keys (client_id, key, req_hash, status, locked_until)
VALUES (:c, :k, :h, 'PROCESSING', now() + interval '30 seconds')
ON CONFLICT (client_id, key) DO NOTHING;
```

- The pod died and `locked_until` has passed: a retry **takes over**, but first **asks the gateway** by your reference whether it charged.
- Always **send your key to the gateway**, so a repeated call doesn't charge twice there either.

## 3. How long is the TTL, and what after?

- Usually **24 hours**, longer than the client's retry window; a job deletes old keys in batches.
- A retry after the TTL is a **new request**. The last line of defence, before calling the gateway: `UNIQUE (order_id) WHERE status IN ('PROCESSING', 'SUCCEEDED')`.

## Follow-up questions

- **Redis or the DB?** The DB: key and result in the same transaction. Redis is fast but can lose keys on failover.
- **The outbound gateway call times out?** See [claiming a key around an outbound call](https://steelreed.com/en/interview/microservices/idempotency-key-external-call-timeout/).
- **Trap:** "On a 500, delete the key so the client can retry." If the gateway already charged, the retry charges again.
