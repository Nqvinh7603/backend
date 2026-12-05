---
title: "Idempotency part 1: at-least-once, unique constraints and an Idempotency-Key on PostgreSQL"
description: "Why every distributed system is at-least-once, three ways to make an operation idempotent, an Idempotency-Key implementation tested with 20 concurrent requests on PostgreSQL, a case study of duplicate bookings caused by a non-unique request_id, and why a distributed lock is no substitute for idempotency."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [idempotency, at-least-once, idempotency-key, unique-constraint, upsert]
---

> **Idempotency** series: **1. Concepts, APIs and the database** · [2. Kafka and payment-gateway IPNs](/en/posts/idempotency-kafka-va-ipn-thanh-toan)

:::summary
```mermaid
sequenceDiagram
    participant C as Client
    participant S as Service
    participant D as Database
    C->>S: POST /payments (attempt 1)
    S->>D: charge, COMMIT
    S--xC: response lost (timeout)
    C->>S: POST /payments (retry)
    S->>D: charge again?
```

- You can't tell "request lost" from "response lost", so you must retry: every channel is **at-least-once**.
- Exactly-once is achievable for **processing** (at-least-once + receiver-side dedup), not for delivery.
- Three ways: a conditional update following a state machine, a unique constraint or upsert, a dedup table in the same transaction as the business change.
- **Idempotency-Key**: claim the key with `INSERT ... ON CONFLICT DO NOTHING` in the same transaction; with external calls, use two phases.
- Storing `request_id` without UNIQUE prevents nothing; a lock stops concurrent runs, not repeated ones.

**Read on if:** your clients retry on timeout, or you've seen two records from one click.
:::

::::sheet
### Why retries are unavoidable
The sender can't tell "request lost" from "response lost", so it must **retry**. Every channel is therefore **at-least-once**, and retries can duplicate work.

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Payment service
  participant D as Database
  C->>S: POST /payments (try 1)
  S->>D: charge, COMMIT
  S--xC: response lost (timeout)
  C->>S: POST /payments (retry)
  S->>D: charge again?
```

### Exactly-once lives at the receiver
There's no exactly-once **delivery**. What you can build is exactly-once **processing**: at-least-once plus a receiver that spots the second attempt and skips it.

| Level | How | Result |
| --- | --- | --- |
| At-most-once | Send once, no retry | May be lost |
| At-least-once | Retry until acked | May be duplicated |
| Exactly-once processing | At-least-once + dedupe | You build it |

### Three ways to be idempotent
Write "set the target state" instead of "add to it", let a **unique constraint** referee, or record "processed" in a **dedupe table** in the same transaction as the business change.

```sql
-- conditional update on a state machine
UPDATE booking SET status = 'PAID'
WHERE id = 981
  AND status = 'PENDING_PAYMENT';
-- second time: 0 rows, nothing changes
INSERT INTO booking (user_id, request_id, ...)
VALUES (42, 'b1c9...', ...)
ON CONFLICT (user_id, request_id) DO NOTHING;
```

### Idempotency-Key in an API
In **one transaction**: claim the key with `INSERT ... ON CONFLICT DO NOTHING`, run the business logic, save the response in the same row. 20 concurrent requests with one key create one transaction.

- Claimed: run the logic, save the response, `COMPLETED`
- Key exists, same hash: replay the stored response
- Key exists, different hash: `422 IDEMPOTENCY_KEY_REUSED`
- External calls: two phases `IN_PROGRESS` → `COMPLETED`

### A lock doesn't replace idempotency
A lock only stops two runs **at the same time**. A retry that arrives after the first run releases the lock starts over; idempotency needs a **durable record** that the work is done.

```mermaid
flowchart TD
  A["Try 1: take lock, charge"] --> B["Release lock, response lost"]
  B --> C["Retry: gets the lock again"]
  C --> D["Charges a second time"]
  E["UNIQUE (user_id, request_id)"] -->|"blocks"| D
```

### Remember
- Every channel is at-least-once; the receiver must dedupe.
- The dedupe table and business change share one transaction.
- Duplicates wait on the unique index, no extra lock needed.
- Redis dedupe is an early filter, not the source of truth.
### Interview points
- Is there exactly-once delivery? → No, only exactly-once processing via dedupe.
- Concurrent duplicate requests? → The second `INSERT` waits on the unique index.
- Can a distributed lock replace idempotency? → No, locks don't stop repeat runs.
### Common mistakes
- Storing `request_id` without UNIQUE: decorative data only.
- `existsByRequestId` then insert: two concurrent requests both get through.
- `DEL` on a lock with a constant value, deleting another client's lock.
::::

::::lab
**Task:** Add `Idempotency-Key` to MiniWallet's `POST /transfers` (Phase 2): the same request sent twice, even 20 times at once, moves money only once.

**Write yourself:** the three-branch handler, the 20-concurrent-request test · **Agent may help with:** Flyway `V2`, the SHA-256 helper.

1. Create the table `idempotency_record(idem_key PRIMARY KEY, request_hash, status, http_status, response_body text)`.
2. Write a `@Transactional` handler: claim the key with `INSERT ... ON CONFLICT DO NOTHING`; if claimed, transfer and store the response in that row.
3. Handle an existing key: same hash returns the stored response, a different hash returns `422 IDEMPOTENCY_KEY_REUSED`.
4. Send the same `curl -H 'Idempotency-Key: k1'` command twice: same `transferId`, the balance drops only once.
5. Write a test firing 20 requests with one key at once; print the distinct responses, the `transfer` row count, the balances.

### What you should see
```text
first  -> 201 {"transferId":1,"status":"COMPLETED"}
retry  -> 201 {"transferId":1,"status":"COMPLETED"}
20 concurrent, same key -> distinct responses = [201 {"transferId":1,"status":"COMPLETED"}]
same key, other amount  -> 422 {"error":"IDEMPOTENCY_KEY_REUSED"}
new key                 -> 201 {"transferId":2,"status":"COMPLETED"}
transfers = 2, balance A = 400.00, balance B = 600.00
```

### Break it
Drop the `PRIMARY KEY` and turn the claim into a `SELECT` that checks for the key, then an `INSERT`. Fire the 20 same-key requests again: my run created 10 transfers, and A lost 3000 instead of 300.

### Questions the agent asks you
- A duplicate arrives before the first request has committed: what does its `INSERT` do?
- Why does the Phase 1 `FOR UPDATE` lock not stop a double transfer?
- If `transfer` had to call a bank over HTTP, where does this design break?
::::

## 1. The problem

`POST /bookings` stores `request_id`, but the column has **no UNIQUE**. Attempt 1 commits and the response is lost; the retry runs the whole flow again, sees the nights already `BOOKED`, and says "someone else booked this room". The customer books elsewhere: **two real bookings**, charged twice.

## 2. Key idea

Senders must retry, so only the **receiver** can give you exactly-once by deduplicating. People say "exactly-once processing", not "exactly-once delivery". Reverse proxies can also retry on the client's behalf (Nginx `proxy_next_upstream` with `non_idempotent`).

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Conditional update (`WHERE status = 'PENDING'`) | state transitions | creating rows, incrementing |
| Unique constraint, upsert on a business key | creating rows with a client-issued or natural key | there's no stable key |
| Dedup table in the same transaction | the general case, storing responses for replay | a different transaction from the business change |
| Distributed lock | reducing contention | as a substitute for idempotency |

`balance = balance + 100000` adds again on rerun; `status = 'PAID' WHERE status = 'PENDING_PAYMENT'` reruns with **0 rows**. The affected row count tells you whether it's the first time.

### 2.1 How does an Idempotency-Key work?

A table `idempotency_record(client_id, idem_key, request_hash, status, http_status, response_body, expires_at)` with primary key `(client_id, idem_key)`.

- **Claimed** (1 row inserted): run the business logic, store the response, `COMPLETED`, commit.
- **Key exists, same body hash**: return the stored response.
- **Key exists, different hash**: `422`, the client misused the key.

PostgreSQL makes a second INSERT **wait** while an uncommitted transaction holds the unique key, so 20 concurrent requests with the same key create one transaction, no extra lock needed. With an external call (a payment gateway) you can't hold the transaction open: use two phases `IN_PROGRESS` → `COMPLETED`, duplicates get `409`, and pass the same key down to the external system.

## 3. In Java

Claim first, before locking any resource, in the same transaction.

```java
@Transactional
public BookingResponse book(long userId, BookingRequest req) {
    Long newId = jdbc.query("""
        INSERT INTO booking (user_id, request_id, homestay_id, checkin, checkout)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (user_id, request_id) DO NOTHING
        RETURNING id""",
        rs -> rs.next() ? rs.getLong(1) : null,
        userId, req.requestId(), req.homestayId(), req.checkin(), req.checkout());
    if (newId == null) {                                   // retry: return the first result
        return bookings.findByUserAndRequest(userId, req.requestId()).toResponse();
    }
    availability.lockAndBook(req.homestayId(), req.checkin(), req.checkout(), newId);
    return bookings.findById(newId).toResponse();          // 201, the same booking_id on every retry
}
// Needs: ALTER TABLE booking ADD CONSTRAINT booking_user_request_uq UNIQUE (user_id, request_id);
```

If nothing is available, `lockAndBook` throws and the whole transaction rolls back, including the claim. In MySQL use `ON DUPLICATE KEY UPDATE id = id`, not `INSERT IGNORE` (which also swallows truncation, type and foreign key errors).

::::deep[Why a Redis lock can't replace idempotency]
A lock like `SET key 1 NX PX ttl` then `DEL`:

| Gap | Consequence |
| --- | --- |
| The retry arrives after the lock is released | a second charge |
| The TTL expires while the first run is still going (GC pause, slow DB) | two concurrent runs |
| `DEL` doesn't compare a token, the value is a constant `"1"` | deleting another client's lock |

A durable record (a unique constraint, a dedup table) is idempotency; a lock only reduces contention. If you still need a lock, use a random token and compare-then-delete in Lua; for shared resources add a fencing token or lock in the DB.

The same booking code also sends an email and a Kafka event **inside** the transaction: if the commit fails, the "success" email is already out. Fix it with a **transactional outbox**, and downstream consumers must be idempotent.
::::

## 4. Working with AI

**Hand to AI:** the migration adding UNIQUE, an Idempotency-Key handler, a test with 20 threads on the same key via `CountDownLatch` on Testcontainers.

**Check in AI-written code:**

- [ ] Every `request_id` or `idem_key` column has a UNIQUE constraint in the DB.
- [ ] No `existsByRequestId` then `save`: claim with `INSERT ... ON CONFLICT`.
- [ ] The claim is in the same transaction as the business change, before locking resources.
- [ ] A retry returns the result as if the first attempt succeeded, not an error.
- [ ] A distributed lock is not the only duplicate protection.

## 5. Exercises

### Exercise 1: Design a top-up webhook

The bank calls `POST /topups` whenever money arrives, may call several times, sometimes twice almost simultaneously. Design the table and handler so the wallet is credited once.

::::deep[Solution to Exercise 1]
Table `topup(bank_txn_id text PRIMARY KEY, wallet_id, amount, received_at)`: the bank's transaction id is the natural key.

In one transaction: `INSERT INTO topup ... ON CONFLICT (bank_txn_id) DO NOTHING RETURNING bank_txn_id`. If a row comes back, `UPDATE wallet SET balance = balance + :amount WHERE id = :wallet`; if not, it's already processed, return 200. Two simultaneous requests: the second waits on the unique index and then gets "0 rows". Verify the webhook signature before anything else.
::::

### Exercise 2: Review "dedup with Redis"

The AI wrote `if (redis.setIfAbsent("pay:" + key, "1", Duration.ofSeconds(30))) { charge(); } else { return 409; }`, calling it "duplicate-proof". Find two gaps, show how to prove them, fix it.

::::deep[Solution to Exercise 2]
1. **The TTL expires while `charge()` is still running** (a 40 s slow gateway): the retry gets the lock and charges twice. Proof: a fake `charge()` sleeping 35 s, a retry at second 31.
2. **A retry after 30 s** once the first run finished: the Redis key has expired and everything runs again. No durable record says "already charged".

Fix: an `idempotency_record` table in the DB keyed by `(client_id, idem_key)`, two phases `IN_PROGRESS` → `COMPLETED` because of the gateway call; pass the same key to the gateway. Keep Redis as an early filter if you like.
::::

## Summary

- Retries are mandatory; only exactly-once processing exists.
- Conditional update, unique constraint or dedup table: dedup in the same transaction.
- Idempotency-Key: claim, replay, `422`; duplicates wait on the unique index.
- `request_id` without UNIQUE prevents nothing.
- Locks stop concurrent runs, not repeated ones.

Read more: [Part 2: Kafka and payment-gateway IPNs](/en/posts/idempotency-kafka-va-ipn-thanh-toan).

## Useful phrases for interviews

- "Every hop retries on timeout, so I assume at-least-once everywhere and make the receiver idempotent."
- "Exactly-once delivery isn't really a thing; what we build is at-least-once delivery with deduplication."
- "I'd rather let a unique constraint referee concurrent requests than rely on a check in application code."
- "The dedupe row and the business change commit in the same transaction, otherwise there's a window."
- "A replay gets the original response back, byte for byte; a reused key with a different body gets a 422."
- "Once there's an outbound call, we switch to two phases and pass the same key down to the gateway."
- "A lock stops concurrent runs, not repeated ones, so it can't be our idempotency mechanism."
- "The lock actually hid the bug: instead of a double booking, users got a wrong error for a booking that had succeeded."
