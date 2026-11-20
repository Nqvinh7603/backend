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

At every hop of a distributed system, a sender that gets no acknowledgement sends again, so the same piece of work can arrive two or three times (**at-least-once**). Idempotency is the property that makes "arrived several times" behave like "arrived once". By the end you'll be able to choose how to deduplicate at the API and database layers, and build an Idempotency-Key that survives concurrent requests.

[Part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan) covers Kafka and payment-gateway IPNs. The API contract (headers, status codes) is in [Async jobs, Idempotency-Key and API docs](/en/posts/rest-api-async-job-va-idempotency-key).

:::summary
- The sender can't tell "request lost" from "response lost", so it must retry: every channel is at-least-once.
- Exactly-once is achievable for **processing** (at-least-once + receiver-side dedupe), not for delivery.
- Three techniques: a state-machine conditional update, a unique constraint/upsert, a dedupe table in the same transaction as the business change.
- Idempotency-Key: claim the key with `INSERT ... ON CONFLICT DO NOTHING` in the same transaction; concurrent duplicates wait on the unique index.
- With an outbound call, switch to two phases `IN_PROGRESS` → `COMPLETED`, and pass the key down to the external system.
- #1 trap: storing a `request_id` without UNIQUE, or checking "does it exist?" in code, deduplicates nothing.
- A lock stops concurrent runs, not repeated runs.

**Picture it:** idempotency is a sign-for-delivery book at a counter: whoever comes back with the same ticket number is shown their old signature, not handed the goods again.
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

## 1. Why there is no free "exactly-once"

**Key idea:** the sender can't know whether the request or only the response was lost, so it has to retry, and retries can duplicate. The only way out is for the **receiver** to recognise the second attempt and not redo it.

| Guarantee | How | Consequence |
| --- | --- | --- |
| At-most-once | Send once, never retry | Can be lost |
| At-least-once | Retry until acknowledged | Can be duplicated |
| Exactly-once | At-least-once + receiver-side deduplication | You have to build it |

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

That's why people say "exactly-once processing" (or effectively-once) rather than "exactly-once delivery".

On the sending side, how to retry without causing a retry storm (retry only transient errors, cap the attempts, back off with jitter, open a circuit breaker once the other side is clearly down) is in [Timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker). From the protocol angle, [synchronous communication with REST and gRPC](/en/posts/giao-tiep-dong-bo-rest-grpc-http2) uses the same delivery-guarantee table and enables gRPC retries only for idempotent methods.

::::deep[Retries from the reverse proxy, and the limits of Kafka's exactly-once]
Reverse proxies retry too: Nginx with `proxy_next_upstream` passes a request to the next backend when the first one fails to connect or times out. Since 1.9.13 it won't retry a `POST`/`PATCH` that was already sent.

But if someone enables `proxy_next_upstream error timeout non_idempotent;`, a `POST /orders` that already wrote to the database and only timed out while sending the response gets sent again and creates a second order, without the client ever retrying. Details, and how to cap the number of tries, are in [Reverse proxying with Nginx](/en/posts/reverse-proxy-nginx-routing).

:::til[Kafka's exactly-once only holds inside Kafka]{level=senior}
Kafka's exactly-once (idempotent producer + transactions + consumers with `isolation.level=read_committed`) only covers the **read from Kafka, process, write back to Kafka** loop (exactly what Kafka Streams uses). Writing to PostgreSQL, calling a payment API or sending an email is a side effect outside Kafka's transaction. A crash between the database write and the offset commit still means reprocessing, so the consumer has to be idempotent on its own.
:::
::::

## 2. Three ways to make an operation idempotent

**Key idea:** write "set the target state" instead of "add to it"; let the database's unique constraint referee; or record "processed" in a dedupe table in the same transaction as the business change.

### 2.1. Naturally idempotent: write "set the value", not "change the value"

```sql
-- Not idempotent: running it again adds the money again
UPDATE account SET balance = balance + 100000 WHERE id = 'A';

-- Idempotent: set the target state, guarded by the current state
UPDATE booking SET status = 'PAID', paid_at = now()
WHERE id = 981 AND status = 'PENDING_PAYMENT';
-- Second run: 0 rows affected, nothing changes
```

The second statement is a **conditional update driven by a state machine** (it only allows `PENDING_PAYMENT → PAID`). The affected row count (`0` or `1`) tells you whether this was the first time.

### 2.2. Unique constraints and upserts

The database sees every concurrent request, so let it referee. An upsert means "insert, and if the row already exists do something else (here: nothing)".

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

::::deep[MySQL: why not to use INSERT IGNORE to skip duplicates]
:::pitfall[MySQL's INSERT IGNORE swallows far more than duplicate keys]{level=mid}
`INSERT IGNORE` downgrades **every** ignorable error to a warning, not just duplicate keys, even in strict mode. Over-long strings get truncated, wrongly typed values become defaults, foreign-key violations are silently skipped: you think you're deduplicating while you're writing corrupted data.

Use `INSERT ... ON DUPLICATE KEY UPDATE id = id` (a no-op) or catch error `1062` explicitly. PostgreSQL's `ON CONFLICT (column) DO NOTHING` only ignores conflicts on the constraint you name.
:::
::::

[The cart and checkout post](/en/posts/gio-hang-va-dat-hang-spring) uses exactly this for the order button: a unique `(user_id, request_id)` on `orders` blocks double clicks, in the same transaction as the stock decrement.

### 2.3. A deduplication store

With no natural key, record "already processed" in a separate table: idempotency keys for APIs, `processed_message` for consumers. The dedupe row and the business change must be written in **the same transaction**, otherwise there's a gap. A short-lived variant appears in [the Discord-style chat design](/en/posts/thiet-ke-he-thong-chat-discord): the client attaches a `nonce` to each message, the server remembers `(user_id, nonce) → message_id` for a few minutes, and a resend returns the existing message instead of creating a new one.

:::tradeoff[Which idempotency technique to pick]{level=senior}
| Technique | Strength | Cost / limit |
| --- | --- | --- |
| Conditional update / state machine | cheapest, no extra table, correct for any state transition | doesn't work for creates or increments |
| Unique constraint on a business key (`(user_id, request_id)`, `(order_id, payment_attempt)`) | blocks duplicates in the database even in parallel | one index; needs a client-supplied or natural key |
| Separate dedupe store (idempotency keys, processed messages) | most general, can store the response to replay it | a table, an index, a cleanup job; must share the transaction |
| Dedupe in Redis | fast, built-in TTL | not transactional with the database: an early filter only, never the source of truth |

Money systems usually combine them: an idempotency key at the API, a state machine for the transaction status, and a unique constraint on ledger entries.
:::

## 3. An Idempotency-Key at the API: implementation and test run

**Key idea:** in **one transaction**: claim the key with `INSERT ... ON CONFLICT DO NOTHING` → run the business logic → store the response on the same row. If the key already exists, return the stored response, or `422` if the body differs.

The same need shows up in [the URL shortener design](/en/posts/thiet-ke-url-shortener): the `POST` that creates a link needs an idempotency key so one click doesn't create two links.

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

The handler's three branches:

- **Key claimed** (1 row inserted): run the business logic, store `http_status` + `response_body`, mark `COMPLETED`, commit.
- **Key exists, same hash**: a replay, return the original response.
- **Key exists, different hash**: the client misused the key, return `422 IDEMPOTENCY_KEY_REUSED`.

A business failure (insufficient balance) is an outcome too, and gets stored. An infrastructure failure rolls back, the key goes with it, and a retry starts fresh.

Test run: **20 requests with the same key at once** created a single payment, and all twenty got the same response.

::::deep[Full Java code and the 20-concurrent-request run]
The core (plain JDBC so it's easy to run; in Spring it's an `@Transactional` method using `JdbcTemplate`):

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

The full version ran on Java 21, PostgreSQL 16, driver 42.7. Account A held 1,000,000; 20 requests with the same key fired at once on virtual threads, each transferring 300,000:

```text
distinct responses = [ApiResponse[status=201, body={"payment_id":1}]]
same key, other amount -> ApiResponse[status=422, body={"error":"IDEMPOTENCY_KEY_REUSED"}]
new key -> ApiResponse[status=201, body={"payment_id":2}]
payments = 2, balance A = 400000
```

Twenty requests created a single payment, and all twenty got the same response. Reusing the key with a different amount was rejected; a new key created the second payment. The final balance of 400,000 is exactly two debits.

:::pitfall[Storing the response in a jsonb column makes replays not quite identical]{level=mid}
In my first run I stored `response_body` as `jsonb`, and the 20 requests came back as two "different responses": `{"payment_id":1}` from the first request and `{"payment_id": 1}` from the replays. `jsonb` stores a parsed form, and PostgreSQL re-formats it on the way out (adds whitespace, reorders keys, drops duplicate keys).

A client that compares strings or verifies a signature over the body will notice. Store the response as `text`/`bytea` (along with important headers such as `Location`) if replays must be byte-for-byte identical.
:::
::::

:::til[PostgreSQL makes a second INSERT wait while an uncommitted transaction holds the unique key]{level=senior}
Transaction A has inserted key `k1` but not committed; transaction B running `INSERT ... ON CONFLICT DO NOTHING` with the same key does **not** return immediately, it waits for A. If A commits, B gets "0 rows" (already exists); if A rolls back, B's insert succeeds. I measured B waiting the full ~2 seconds A stayed open.

That's why "claim the key in the same transaction as the business logic" handles concurrent duplicates without a separate lock. The flip side: a duplicate holds a connection while it waits, so keep the transaction short. InnoDB waits the same way (it takes a lock on the duplicate record).
:::

:::tradeoff[Claiming the key in one transaction vs a two-phase IN_PROGRESS then COMPLETED]{level=senior}
- **One transaction** (the approach above): key, business change and response commit together. Simple, and you never get orphaned keys. Only valid when the whole operation lives in one database and runs quickly.
- **Two phases**: commit the key as `IN_PROGRESS` (a short transaction), call the external system (payment gateway, another service), then commit `COMPLETED` + response. Required whenever there's an outbound call, because you can't hold a database transaction open while waiting seconds for HTTP. Duplicates arriving meanwhile get `409`.
- The cost of two phases: handle keys stuck in `IN_PROGRESS` when the process dies mid-way (store `locked_until`, allow a takeover after it expires). The outbound call must itself be idempotent (pass the same key down to the gateway) so the rerun doesn't charge twice.
:::

## 4. Case study: duplicate bookings because `request_id` isn't UNIQUE

**Key idea:** the table has a `request_id` column but no unique constraint, so a retry of a booking that already succeeded runs the whole flow again. The fix is `UNIQUE (user_id, request_id)`, claimed **before** locking the rooms.

### 4.1. Context

The course's sample homestay project has `POST /api/v1/bookings` whose body carries a `request_id`. The `booking` table has a `request_id text NOT NULL` column, but **no unique constraint**. The booking flow, in one transaction: `SELECT ... FOR UPDATE` the `homestay_availability` rows (one per night) still `AVAILABLE`; if there are enough nights, flip them to `BOOKED` and insert the booking.

### 4.2. What happens when the client retries

Attempt 1 commits but its response is lost. Attempt 2 arrives with the same `request_id`:

- Nothing checks `request_id`, so attempt 2 runs the whole flow again.
- The nights are already `BOOKED`, so the `SELECT ... FOR UPDATE` filtered on `status = 'AVAILABLE'` returns fewer rows than nights: the service answers **HOMESTAY_BUSY**.
- The user sees "this place is already booked" right after booking it. They book elsewhere: **two real bookings**, one unintended charge.

The pessimistic lock did prevent double-booking the same nights, so the bug shows up as **a wrong error for an operation that succeeded**. For non-exclusive resources (orders, wallet top-ups), the same hole creates duplicate rows directly.

### 4.3. The fix

```sql
ALTER TABLE booking ADD CONSTRAINT booking_user_request_uq UNIQUE (user_id, request_id);
```

At the start of the transaction, `INSERT ... ON CONFLICT (user_id, request_id) DO NOTHING RETURNING id`. If no row comes back, return the existing booking **as if the first attempt had just succeeded** (same `booking_id`, `201` or `200`). Claim the `request_id` *before* locking availability, so a retry never reaches the "is it still free?" logic.

:::pitfall[Storing a request_id without a UNIQUE constraint deduplicates nothing]{level=mid}
A `request_id NOT NULL` column without a unique index is decoration. Checking in code (`existsByRequestId`, then insert) isn't enough either: two concurrent requests both see "not there yet" and both insert. Only a database constraint can referee every parallel request.

Scope it to the caller (`(user_id, request_id)`). If the table already holds duplicates, clean them up first; PostgreSQL can build the unique index `CONCURRENTLY` and then attach it as a constraint, avoiding a long table lock.
:::

The same code also sends the email and the Kafka event inside the booking transaction (fixed with a transactional outbox).

::::deep[A related bug: email and Kafka event inside the transaction, fixed with an outbox]
The email and the event go out **inside** the transaction. If the commit fails, the "booking confirmed" email is already out; if the process crashes after the commit, the event is lost. The fix is a **transactional outbox**: write the event to an `outbox` table in the same transaction, and have a separate process read and publish it. An outbox is at-least-once, so downstream consumers must be idempotent (see [part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan)).

[Code review: two worked reviews](/en/posts/code-review-bat-dong-va-review-mau) reviews this same flow and writes the bugs above (no UNIQUE on `request_id`, email and events inside the transaction) as labelled review comments, each with its consequence and a suggested fix.
::::

## 5. Locks don't replace idempotency

**Key idea:** a lock only prevents two runs **at the same time**; a retry that arrives after the first attempt released the lock still redoes everything. Idempotency needs a durable record that the work is done.

The Redis lock code in the course repo uses `SET key 1 NX PX ttl`:

```java
Boolean ok = redisTemplate.opsForValue().setIfAbsent(lockKey, "1", ttl);  // constant value "1"
// ... do the work ...
redisTemplate.delete(lockKey);                                             // DEL without checking the owner
```

:::pitfall[A lock prevents concurrent runs, not repeated runs]{level=senior}
A retry that arrives after the first attempt finished and released the lock will acquire it and debit a second time. Two more holes:

- The lock's TTL can expire while the first attempt is still running (a GC pause, a slow database), letting the second run in parallel.
- A blind `DEL` with the constant value `"1"` lets one client delete another client's lock. You need a random token plus compare-and-delete in Lua.

Idempotency needs a **durable record** (a unique constraint, a dedupe table); the lock is just an optimisation to reduce contention. If you still need a lock on a shared resource, use a fencing token (an increasing number the database checks to reject a stale lock holder), or a database lock (`SELECT ... FOR UPDATE`, advisory locks, see [transactions and locking](/en/posts/transaction-isolation-locking)).
:::

## Exercises

### Exercise 1: Wallet top-ups via a bank webhook

Task (paraphrased): the bank calls a `POST /topups` webhook whenever money comes in; it may call again several times, occasionally twice almost simultaneously. Design the table and handler so the wallet is credited exactly once.

::::deep[Solution to Exercise 1: a topup table keyed by bank_txn_id]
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

A second webhook with the same `bank_txn_id` waits on the unique index, then gets 0 rows, skips the credit and still returns `200`.

A senior would add: verify the webhook signature, check that `amount` matches on a duplicate (a mismatch is an incident worth alerting on, not something to skip silently), and reconcile against the bank statement.
::::

## Remember

- Explain why retries are mandatory, and why you get exactly-once processing but not exactly-once delivery.
- Know when to use a conditional update, a unique constraint or a dedupe table, and the "same transaction" rule.
- Redraw the three branches of an Idempotency-Key handler, and explain why concurrent duplicates wait on the unique index.
- Know when you must switch to two phases `IN_PROGRESS` → `COMPLETED`, and what it costs.
- Explain why a distributed lock can't replace idempotency.

## Interview questions

### Junior

:::interview[What is idempotency and why do distributed systems need it?]{level=junior}
**An idempotent operation reaches the same final state whether it runs once or many times; distributed systems need it so retries are safe.**

A sender can't distinguish "the request was lost" from "the response was lost", so it has to retry, and retries make every channel at-least-once. An idempotent receiver makes those retries harmless.
:::

:::interview[Why isn't checking "does it exist yet?" in code before inserting enough to prevent duplicates?]{level=junior}
**Because it's a check-then-act race: two concurrent requests both see "not there" and both insert.**

Only a unique constraint in the database sees every parallel request and can stop the second row.
:::

### Mid

:::interview[What's the difference between at-most-once, at-least-once and exactly-once?]{level=mid}
**At-most-once can lose, at-least-once can duplicate, and exactly-once is really at-least-once plus receiver-side deduplication.**

At-most-once: no retries. At-least-once: retry until acknowledged. Exactly-once delivery isn't achievable over an unreliable network; what you can build is exactly-once processing (idempotent consumers, unique constraints, a dedupe store).
:::

:::interview[Can a distributed lock replace idempotency?]{level=mid}
**No. A lock only prevents two runs at the same time; a retry that arrives after the first attempt released the lock still runs again.**

The lock can also expire before the first attempt finishes. Idempotency needs a durable record that the work was done (a unique constraint, a dedupe table); a lock is only an optimisation to reduce contention.
:::

### Senior

:::interview[When do you claim the idempotency key in one transaction, and when do you use two phases?]{level=senior}
**One transaction when the whole operation lives in one database and is short; two phases when there's an external call.**

- One transaction: key, change and response commit together, and concurrent duplicates simply wait on the unique index.
- Two phases (commit IN_PROGRESS, call out, commit COMPLETED): because you can't keep a transaction open while waiting on HTTP. Handle stuck keys with an expiring lease, return 409 to in-flight duplicates, and pass the key down so the external call is itself idempotent.
:::

:::interview[Bug report: a user is told "this place is already booked" right after successfully booking it. How do you investigate?]{level=senior}
**I'd suspect a retry of a request that had already succeeded: the second attempt ran the whole flow and found the nights BOOKED by attempt 1.**

Check the logs by request_id for two requests a few seconds apart, and check whether the table has a unique constraint on request_id. Fix: unique (user_id, request_id), claim it before locking availability, and return the existing booking to the repeat.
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
