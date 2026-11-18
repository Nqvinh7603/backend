---
title: "Idempotency part 1: at-least-once, unique constraints and an Idempotency-Key on PostgreSQL"
description: "Why every distributed system is at-least-once, three ways to make an operation idempotent, an Idempotency-Key implementation tested with 20 concurrent requests on PostgreSQL, a case study of duplicate bookings caused by a non-unique request_id, and why a distributed lock is no substitute for idempotency."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [idempotency, at-least-once, idempotency-key, unique-constraint, upsert]
---

> **Idempotency** series: **1. Concepts, APIs and the database** · [2. Kafka and payment-gateway IPNs](/en/posts/idempotency-kafka-va-ipn-thanh-toan)

A money transfer travels through a mobile app, an API gateway, a payment service, a database, Kafka, and finally a notification service. At every hop, a sender that doesn't get an acknowledgement sends again. Resending is the only way not to lose work, but it turns every distributed system into **at-least-once**: the same piece of work may arrive two or three times. Idempotency is the property that makes "arrived several times" behave like "arrived once".

Part 1 deals with the API and database layers: why exactly-once doesn't come for free, three ways to make an operation idempotent, a tested Idempotency-Key implementation, a duplicate-booking case study, and why locks don't replace idempotency. [Part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan) moves on to Kafka consumers and producers and payment-gateway IPNs. The API contract itself (headers, status codes) is covered in [Async jobs, Idempotency-Key and API docs](/en/posts/rest-api-async-job-va-idempotency-key).

## 1. Why there is no free "exactly-once"

Three delivery guarantees for a message or request:

| Guarantee | How | Consequence |
| --- | --- | --- |
| At-most-once | Send once, never retry | Can be lost |
| At-least-once | Retry until acknowledged | Can be duplicated |
| Exactly-once | At-least-once + receiver-side deduplication | You have to build it |

The core problem is that the sender **cannot tell apart** two situations: the request was lost on the way, or it was fully processed and the response was lost on the way back.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Payment service
    participant D as Database
    C->>S: POST /payments (attempt 1)
    S->>D: debit, COMMIT
    S--xC: response lost (timeout)
    Note over C: Was the account debited or not?
    C->>S: POST /payments (retry)
    S->>D: debit again?
```

Without retries you may lose a payment; with retries you may debit twice. The only way out is for the **receiver** to recognise the second attempt and not redo it. That's why people say "exactly-once processing" (or effectively-once) rather than "exactly-once delivery".

Note: retries don't only come from clients. Reverse proxies retry too: Nginx with `proxy_next_upstream` passes a request to the next backend when the first one fails to connect or times out. Since 1.9.13 it won't retry a `POST`/`PATCH` that was already sent, but if someone enables `proxy_next_upstream error timeout non_idempotent;`, a `POST /orders` that already wrote to the database and only timed out while sending the response gets sent again and creates a second order, without the client ever retrying. Details, and how to cap the number of tries, are in [Reverse proxying with Nginx](/en/posts/reverse-proxy-nginx-routing).

:::til[Kafka's exactly-once only holds inside Kafka]{level=senior}
Kafka offers exactly-once semantics (idempotent producer + transactions + consumers with `isolation.level=read_committed`), but it only covers the **read from Kafka, process, write back to Kafka** loop (which is exactly what Kafka Streams uses). As soon as a consumer writes to PostgreSQL, calls a payment API or sends an email, that side effect lives outside Kafka's transaction; a crash between the database write and the offset commit still means reprocessing. The consumer has to be idempotent on its own.
:::

## 2. Three ways to make an operation idempotent

### 2.1. Naturally idempotent: write "set the value", not "change the value"

```sql
-- Not idempotent: running it again adds the money again
UPDATE account SET balance = balance + 100000 WHERE id = 'A';

-- Idempotent: set the target state, guarded by the current state
UPDATE booking SET status = 'PAID', paid_at = now()
WHERE id = 981 AND status = 'PENDING_PAYMENT';
-- Second run: 0 rows affected, nothing changes
```

The second statement is a **conditional update driven by a state machine**: it only moves `PENDING_PAYMENT → PAID`, so running it again changes nothing. The affected row count (`0` or `1`) tells you whether this was the first time.

### 2.2. Unique constraints and upserts

Let the database, the only component that sees every concurrent request, be the referee:

```sql
-- PostgreSQL
INSERT INTO booking (user_id, request_id, homestay_id, checkin, checkout)
VALUES (42, 'b1c9...', 7, '2026-12-20', '2026-12-23')
ON CONFLICT (user_id, request_id) DO NOTHING
RETURNING id;   -- no row returned means it already existed

-- MySQL
INSERT INTO booking (user_id, request_id, homestay_id, checkin, checkout)
VALUES (42, 'b1c9...', 7, '2026-12-20', '2026-12-23')
ON DUPLICATE KEY UPDATE id = id;   -- no-op, affected rows = 0 if it already existed
```

:::pitfall[MySQL's INSERT IGNORE swallows far more than duplicate keys]{level=mid}
`INSERT IGNORE` looks like the quickest way to "skip if duplicate", but it downgrades **every** ignorable error to a warning, not just duplicate keys: over-long strings get truncated, wrongly typed values become defaults, foreign-key violations are silently skipped, even in strict mode. You think you're deduplicating while you're actually writing corrupted data. Use `INSERT ... ON DUPLICATE KEY UPDATE id = id` (a no-op) or catch error `1062` explicitly. PostgreSQL's `ON CONFLICT (column) DO NOTHING` only ignores conflicts on the constraint you name.
:::

### 2.3. A deduplication store

When the operation has no natural key, record "already processed this" in a separate table: an idempotency-key table for APIs, a `processed_message` table for consumers. The non-negotiable rule: write the dedupe row and the business change in **the same transaction**, otherwise there's a gap between the two writes.

:::tradeoff[Which idempotency technique to pick]{level=senior}
- **Conditional update / state machine**: the cheapest, no extra table, correct for any state transition. Doesn't work for creates or increments.
- **Unique constraint on a business key** (`(user_id, request_id)`, `(order_id, payment_attempt)`): blocks duplicates in the database even when two requests run in parallel; costs one index. Needs a client-supplied or natural key.
- **A separate dedupe store** (idempotency keys, processed messages): the most general, and it can store the response to replay it; costs a table, an index, a cleanup job, and it must share a transaction with the business change.
- **Dedupe in Redis**: fast with built-in TTL, but not transactional with the database, so use it only as an early filter, never as the source of truth.
Money systems usually combine them: an idempotency key at the API, a state machine for the transaction status, and a unique constraint on ledger entries.
:::

## 3. An Idempotency-Key at the API: implementation and test run

The key table (PostgreSQL):

```sql
CREATE TABLE idempotency_record (
  client_id      text        NOT NULL,
  idem_key       text        NOT NULL,
  request_hash   char(64)    NOT NULL,          -- SHA-256 of the canonicalised body
  status         text        NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED')),
  http_status    int,
  response_body  text,                          -- text, not jsonb (see the pitfall below)
  created_at     timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  PRIMARY KEY (client_id, idem_key)
);
CREATE INDEX idempotency_record_expires ON idempotency_record (expires_at);  -- for the cleanup job
```

The flow runs in **one transaction**: claim the key → business logic → store the response. The core (plain JDBC so it's easy to run; in Spring it's an `@Transactional` method using `JdbcTemplate`):

```java
ApiResponse pay(String clientId, String key, PaymentRequest req) throws Exception {
    String hash = sha256(canonicalJson(req));
    try (Connection c = dataSource.getConnection()) {
        c.setAutoCommit(false);
        try {
            int claimed = update(c, """
                INSERT INTO idempotency_record (client_id, idem_key, request_hash, status)
                VALUES (?, ?, ?, 'IN_PROGRESS')
                ON CONFLICT (client_id, idem_key) DO NOTHING""", clientId, key, hash);
            // If another transaction holds the same key, this INSERT WAITS until it commits/rolls back

            if (claimed == 0) {                               // key exists: a replay or a misused key
                StoredRecord r = findRecord(c, clientId, key);
                c.commit();
                if (!r.requestHash().equals(hash)) return new ApiResponse(422, "{\"error\":\"IDEMPOTENCY_KEY_REUSED\"}");
                return new ApiResponse(r.httpStatus(), r.responseBody());   // return the original response
            }

            ApiResponse result;
            int debited = update(c, "UPDATE account SET balance = balance - ? WHERE id = ? AND balance >= ?",
                    req.amount(), req.from(), req.amount());
            if (debited == 0) {
                result = new ApiResponse(422, "{\"error\":\"INSUFFICIENT_BALANCE\"}");  // a business outcome: stored
            } else {
                update(c, "UPDATE account SET balance = balance + ? WHERE id = ?", req.amount(), req.to());
                long paymentId = insertPayment(c, req);
                result = new ApiResponse(201, "{\"payment_id\":" + paymentId + "}");
            }
            update(c, """
                UPDATE idempotency_record SET status = 'COMPLETED', http_status = ?, response_body = ?
                WHERE client_id = ? AND idem_key = ?""", result.status(), result.body(), clientId, key);
            c.commit();
            return result;
        } catch (Exception e) {
            c.rollback();      // infrastructure failure: the key disappears too, so a retry starts fresh
            throw e;
        }
    }
}
```

I ran the full version (Java 21, PostgreSQL 16, driver 42.7) with account A holding 1,000,000 and fired **20 requests with the same key at once** on virtual threads, each transferring 300,000:

```text
distinct responses = [ApiResponse[status=201, body={"payment_id":1}]]
same key, other amount -> ApiResponse[status=422, body={"error":"IDEMPOTENCY_KEY_REUSED"}]
new key -> ApiResponse[status=201, body={"payment_id":2}]
payments = 2, balance A = 400000
```

Twenty requests created a single payment, and all twenty got the same response; reusing the key with a different amount was rejected; a new key created the second payment. The final balance of 400,000 is exactly two debits.

:::til[PostgreSQL makes a second INSERT wait while an uncommitted transaction holds the unique key]{level=senior}
When transaction A has inserted key `k1` but not committed, transaction B running `INSERT ... ON CONFLICT DO NOTHING` with the same key does **not** return immediately: it waits for A to finish. If A commits, B gets "0 rows" (already exists); if A rolls back, B's insert succeeds. I measured B waiting the full ~2 seconds A stayed open. That's why "claim the key in the same transaction as the business logic" handles concurrent duplicates without a separate lock. The flip side is that a duplicate holds a connection while it waits, so keep the transaction short; InnoDB waits in the same way (it takes a lock on the duplicate record).
:::

:::pitfall[Storing the response in a jsonb column makes replays not quite identical]{level=mid}
In my first run I stored `response_body` as `jsonb`, and the 20 requests came back as two "different responses": `{"payment_id":1}` from the first request and `{"payment_id": 1}` from the replays. `jsonb` stores a parsed form, and PostgreSQL re-formats it on the way out (adds whitespace, reorders keys, drops duplicate keys). A client that compares strings or verifies a signature over the body will notice. Store the response as `text`/`bytea` (along with important headers such as `Location`) if replays must be byte-for-byte identical.
:::

:::tradeoff[Claiming the key in one transaction vs a two-phase IN_PROGRESS then COMPLETED]{level=senior}
- **One transaction** (the approach above): key, business change and response commit together. Simple, and you never get orphaned keys. Only valid when the whole operation lives in one database and runs quickly.
- **Two phases**: commit the key as `IN_PROGRESS` first (a short transaction), call the external system (payment gateway, another service), then commit `COMPLETED` + response. Required whenever there's an outbound call, because you can't hold a database transaction open while waiting seconds for HTTP. Duplicates arriving meanwhile get `409`. Cost: you must handle keys stuck in `IN_PROGRESS` when the process dies mid-way (store `locked_until`, allow a takeover after it expires), and the outbound call must itself be idempotent (pass the same key down to the gateway) so the rerun doesn't charge twice.
:::

## 4. Case study: duplicate bookings because `request_id` isn't UNIQUE

### 4.1. Context

The course's sample homestay project has a `POST /api/v1/bookings` API whose body carries a `request_id`, and the `booking` table has a `request_id text NOT NULL` column, but **no unique constraint**. The booking flow, in one transaction: `SELECT ... FOR UPDATE` the `homestay_availability` rows (one row per night) that are still `AVAILABLE`; if there are enough nights, flip them to `BOOKED` and insert the booking.

### 4.2. What happens when the client retries

Attempt 1 commits but its response is lost. Attempt 2 arrives with the same `request_id`:

- Nothing checks `request_id`, so attempt 2 runs the whole flow again.
- The nights are already `BOOKED`, so the `SELECT ... FOR UPDATE` filtered on `status = 'AVAILABLE'` returns fewer rows than nights, and the service answers **HOMESTAY_BUSY**.
- The user sees "this place is already booked" right after booking it themselves. They go and book another homestay, and now there are **two real bookings** and an unintended charge.

The lesson: the pessimistic lock did prevent double-booking the same nights, so the bug doesn't show up as a "double booking" but as **a wrong error for an operation that succeeded**. For non-exclusive resources (orders, wallet top-ups), the same hole creates duplicate rows directly.

### 4.3. The fix

```sql
ALTER TABLE booking ADD CONSTRAINT booking_user_request_uq UNIQUE (user_id, request_id);
```

In the service: at the start of the transaction, `INSERT ... ON CONFLICT (user_id, request_id) DO NOTHING RETURNING id`; if no row comes back, read the existing booking and return it **as if the first attempt had just succeeded** (same `booking_id`, `201` or `200`). Order matters: claim the `request_id` *before* locking availability, so a retry never reaches the "is it still free?" logic.

:::pitfall[Storing a request_id without a UNIQUE constraint deduplicates nothing]{level=mid}
A `request_id NOT NULL` column without a unique index is decoration. Checking in code (`existsByRequestId`, then insert) isn't enough either: two concurrent requests both see "not there yet" and both insert. Only a database constraint can referee every parallel request. Scope it to the caller (`(user_id, request_id)`), and if the table already holds duplicates, clean them up before adding the constraint (PostgreSQL can build the unique index `CONCURRENTLY` and then attach it as a constraint, avoiding a long table lock).
:::

A related bug in the same code: the confirmation email and the Kafka event are sent **inside** the booking transaction. If the commit fails, the "booking confirmed" email is already out; if the process crashes after the commit, the event is lost. The standard fix is a **transactional outbox**: write the event to an `outbox` table in the same transaction, and have a separate process read the outbox and publish. An outbox is at-least-once, so downstream consumers must be idempotent (see [part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan)).

[Code review: two worked reviews](/en/posts/code-review-bat-dong-va-review-mau) reviews this same booking flow and writes the bugs above (no UNIQUE on `request_id`, email and events inside the transaction) as labelled review comments, each with its consequence and a suggested fix.

## 5. Locks don't replace idempotency

A common reflex: "wrap the operation in a Redis distributed lock and duplicates are gone." The lock code in the course repo uses `SET key 1 NX PX ttl`:

```java
Boolean ok = redisTemplate.opsForValue().setIfAbsent(lockKey, "1", ttl);  // constant value "1"
// ... do the work ...
redisTemplate.delete(lockKey);                                             // DEL without checking the owner
```

:::pitfall[A lock prevents concurrent runs, not repeated runs]{level=senior}
A lock only guarantees two requests don't run **at the same time**. A retry that arrives after the first attempt finished and released the lock will acquire it and redo everything: a second debit. Two more holes: the lock's TTL can expire while the first attempt is still running (a GC pause, a slow database), letting the second run in parallel; and a blind `DEL` with the constant value `"1"` lets one client delete another client's lock (you need a random token plus compare-and-delete in Lua). Idempotency needs a **durable record** that the work is done (a unique constraint, a dedupe table); the lock is just an optimisation to reduce contention. If you still need a lock on a shared resource, use a fencing token the database can check, or a database lock (`SELECT ... FOR UPDATE`, advisory locks, see [transactions and locking](/en/posts/transaction-isolation-locking)).
:::

## Exercises

### Exercise 1: Wallet top-ups via a bank webhook

Task (paraphrased): the bank calls a `POST /topups` webhook whenever money comes in; it may call again several times, occasionally twice almost simultaneously. Design the table and handler so the wallet is credited exactly once.

Solution:

```sql
CREATE TABLE topup (
  bank_txn_id  text PRIMARY KEY,           -- the bank's transaction id: a natural key
  wallet_id    bigint NOT NULL,
  amount       bigint NOT NULL CHECK (amount > 0),
  received_at  timestamptz NOT NULL DEFAULT now()
);
-- In one transaction:
INSERT INTO topup (bank_txn_id, wallet_id, amount) VALUES (:txn, :wallet, :amount)
ON CONFLICT (bank_txn_id) DO NOTHING;
-- only if the INSERT returned 1 row:
UPDATE wallet SET balance = balance + :amount WHERE id = :wallet;
COMMIT;
```

A second webhook with the same `bank_txn_id` waits on the unique index, then gets 0 rows, skips the credit and still returns `200`. A senior would add: verify the webhook signature, check that `amount` matches on a duplicate (a mismatch is an incident worth alerting on, not something to skip silently), and reconcile against the bank statement.

## Interview questions

### Junior

:::interview[What is idempotency and why do distributed systems need it?]{level=junior}
An idempotent operation reaches the same final state whether it runs once or many times. Distributed systems need it because a sender can't distinguish "the request was lost" from "the response was lost", so it has to retry, and retries make every channel at-least-once. An idempotent receiver makes retries safe.
:::

:::interview[Why isn't checking "does it exist yet?" in code before inserting enough to prevent duplicates?]{level=junior}
Two concurrent requests both run the check, both see "not there", and both insert. It's a check-then-act race. Only a unique constraint in the database sees every parallel request and can stop the second row.
:::

### Mid

:::interview[What's the difference between at-most-once, at-least-once and exactly-once?]{level=mid}
At-most-once: no retries, messages can be lost. At-least-once: retry until acknowledged, messages can be duplicated. Exactly-once delivery isn't achievable over an unreliable network; what you can build is exactly-once processing, which is at-least-once plus receiver-side deduplication (idempotent consumers, unique constraints, a dedupe store).
:::

:::interview[Can a distributed lock replace idempotency?]{level=mid}
No. A lock only prevents two runs at the same time; a retry that arrives after the first attempt released the lock still runs again. The lock can also expire before the first attempt finishes. Idempotency needs a durable record that the work was done (a unique constraint, a dedupe table); a lock is only an optimisation to reduce contention.
:::

### Senior

:::interview[When do you claim the idempotency key in one transaction, and when do you use two phases?]{level=senior}
One transaction when the whole operation lives in one database and is short: key, change and response commit together, and concurrent duplicates simply wait on the unique index. Two phases (commit IN_PROGRESS, call out, commit COMPLETED) when there's an external call, because you can't keep a transaction open while waiting on HTTP; you then handle stuck keys with an expiring lease, return 409 to in-flight duplicates, and pass the key down so the external call is itself idempotent.
:::

:::interview[Bug report: a user is told "this place is already booked" right after successfully booking it. How do you investigate?]{level=senior}
I'd suspect a retry of a request that had already succeeded: the response was lost, the client resent it, and the second attempt ran the whole flow and found the nights BOOKED (by attempt 1). Check the logs by request_id for two requests a few seconds apart, and check whether the table has a unique constraint on request_id. Fix: unique (user_id, request_id), claim it before locking availability, and return the existing booking to the repeat.
:::

## Useful phrases for interviews

- "Every hop retries on timeout, so I assume at-least-once everywhere and make the receiver idempotent."
- "Exactly-once delivery isn't really a thing; what we build is at-least-once delivery with deduplication."
- "I'd rather let a unique constraint referee concurrent requests than rely on a check in application code."
- "The dedupe row and the business change commit in the same transaction, otherwise there's a window."
- "A replay gets the original response back, byte for byte; a reused key with a different body gets a 422."
- "Once there's an outbound call, we switch to two phases and pass the same key down to the gateway."
- "A lock stops concurrent runs, not repeated ones, so it can't be our idempotency mechanism."
- "The lock actually hid the bug: instead of a double booking, users got a wrong error for a booking that had succeeded."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
