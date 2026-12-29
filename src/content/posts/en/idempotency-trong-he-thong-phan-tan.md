---
title: "Idempotency part 1: at-least-once, unique constraints and an Idempotency-Key on PostgreSQL"
description: "A guest taps book once, the network is shaky, and it becomes two real bookings and two charges. This post explains why the sender has no choice but to resend, and how PostgreSQL can recognise the second attempt with one unique constraint."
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
When no answer comes back, the sender can't tell whether the job was done, so all it can do is send again. That leaves the receiver to recognise the second attempt and return exactly what the first one returned. The safest place for that is a unique constraint in the database, written in the same transaction as the business change.
:::

::::sheet
### Timeouts and retries cause duplicate requests
On a timeout, the sender can't tell whether the request or the response was lost, so it resends. This is **at-least-once** delivery, and the receiver may see duplicates.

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

### Exactly-once processing through deduplication
No channel guarantees delivery exactly once. What you can build is **exactly-once processing**: messages may repeat, but only the first is processed.

| Level | How | Result |
| --- | --- | --- |
| At-most-once | Send once, no retry | May be lost |
| At-least-once | Retry until acked | May be duplicated |
| Exactly-once processing | At-least-once + dedupe | You write the dedupe |

### Three ways to write idempotent database operations
You can change state with a conditional `UPDATE`, block duplicate rows with a **unique constraint**, or record processed ids in a **dedupe table** in the same transaction as the business change.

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

### Handling the Idempotency-Key header in an API
In one transaction, the server inserts the key with `INSERT ... ON CONFLICT DO NOTHING`, runs the business logic and saves the response in the same row. 20 concurrent requests with one key create one payment.

- Key inserted: run the logic, save the response, set `COMPLETED`
- Key exists, same hash: return the stored response
- Key exists, different hash: `422 IDEMPOTENCY_KEY_REUSED`
- External call: commit `IN_PROGRESS`, call, then set `COMPLETED`

### A distributed lock doesn't replace idempotency
A lock only stops two runs at the same time. A retry that arrives after the lock is released runs everything again, so you need a database row recording that the work is done.

```mermaid
flowchart TD
  A["Try 1: take lock, charge"] --> B["Release lock, response lost"]
  B --> C["Retry: gets the lock again"]
  C --> D["Charges a second time"]
  E["UNIQUE (user_id, request_id)"] -->|"blocks"| D
```

### Remember
- A channel that retries is at-least-once, so the receiver must dedupe.
- The dedupe table and business change share one transaction.
- Duplicates wait on the unique index, so no extra lock is needed.
- Use Redis only as an early filter; the database decides what is a duplicate.
### Interview points
- Is there exactly-once delivery? → No, only exactly-once processing via dedupe.
- What happens to two duplicates at once? → The second `INSERT` waits on the unique index.
- Can a distributed lock replace idempotency? → No, a lock doesn't stop a later repeat.
### Common mistakes
- Storing `request_id` without UNIQUE, so duplicate rows aren't blocked.
- Calling `existsByRequestId` before inserting, so two concurrent requests both insert.
- Using a constant lock value, so `DEL` removes another client's lock.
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

A homestay site has clients send a `request_id` and carefully stores it in the `booking` table. A guest taps book, the server writes it and commits, and then the response is lost on the way back. The app resends by itself. The server runs everything again, sees the night is taken and replies "no rooms left". The person who took it is this same guest.

So the guest books somewhere else. At the end of the month they find two bookings and two charges. Both attempts carried the same `request_id`, but the code never checked it. The column has no UNIQUE constraint either.

## Timeouts lead to resends and at-least-once delivery

From the app's side, a request lost on the way there and a response lost on the way back look the same: a timeout. Don't resend and you may lose the booking. Resend and you may create it twice.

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

Kafka, payment gateway webhooks and even Nginx when configured to retry all face the same situation. They all choose to resend, so what you receive is always at-least-once. When people say exactly-once, they mean the processing: the message still arrives several times, but only the first has an effect.

## UNIQUE and ON CONFLICT prevent duplicate bookings

Some operations give the same result when repeated. The second time `UPDATE booking SET status = 'PAID' WHERE id = 981 AND status = 'PENDING_PAYMENT'` runs, it changes 0 rows, and that 0 tells you it is a repeat. Whenever a job is a change of state, I write it this way. In contrast, running `balance = balance + 100000` again adds more money.

When creating a booking, the database needs an id to recognise a request it has already seen. That id is `request_id`, and the UNIQUE constraint makes sure each one creates only one row:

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

The `INSERT` comes first, even before locking the room. If it adds a row, this is the first attempt, so carry on. If not, read the existing booking and return it just as before. The guest never needs to know they sent it twice. If there is no room, `lockAndBook` throws, the transaction rolls back, and the new row goes with it, so the guest can try again.

Two requests at the same moment are fine too. When PostgreSQL sees another transaction holding the same UNIQUE key, it makes the second `INSERT` wait until the other one commits or rolls back. Fire 20 requests at once with the same id and you get one transaction.

Many people write `existsByRequestId` and then `save`. Two requests check together, both find nothing, and both save. On MySQL, use `ON DUPLICATE KEY UPDATE id = id` and avoid `INSERT IGNORE`, which also ignores other errors such as a bad foreign key.

## Idempotency-Key prevents duplicate API requests

Public APIs usually take this id in an `Idempotency-Key` header and keep a separate table, `idempotency_record`, with the primary key `(client_id, idem_key)`. Besides the key, the table stores a hash of the body and the response that was sent. A known key with the same hash gets the stored response. A known key with different content gets a 422, because the client is reusing the key for something else.

This table has to be written in the same transaction as the business change. Separate them and one day the money will be taken before the key is saved.

If the job has to call a payment gateway, you can't hold a transaction open while waiting on the network. Split it in two: write `IN_PROGRESS` and commit, make the call, then change it to `COMPLETED`. A duplicate that arrives in between gets a 409. Pass the same key on to the gateway so it can block duplicates too, and have a job ask the gateway about rows that stay `IN_PROGRESS` too long.

## A Redis lock doesn't replace idempotency

A distributed lock stops two runs at the same time. A resend usually comes later, when the first run has finished and released the lock, so it gets the lock and charges again. A lock doesn't record that the work was done; a row in a table does. I put a lock in front only to reduce contention, and leave the duplicate check to the database.

## Exercises

### Exercise 1: Prevent double credits in a top-up webhook

A bank calls `POST /topups` whenever money comes in. It may call several times, sometimes twice at almost the same moment. Design the table and the handler so the wallet is credited only once.

::::deep[Solution to Exercise 1]
The bank already gives you a unique id: its own transaction number. Create `topup(bank_txn_id text PRIMARY KEY, wallet_id, amount, received_at)`.

Check the webhook's signature first. Then, in one transaction, run `INSERT INTO topup ... ON CONFLICT (bank_txn_id) DO NOTHING RETURNING bank_txn_id`. If a row comes back, run `UPDATE wallet SET balance = balance + :amount WHERE id = :wallet`. If not, the work is already done, so return 200 and they will stop calling.

With two calls at once, the later one waits on the primary key and then gets 0 rows.
::::

### Exercise 2: Find the bugs in deduplication with Redis setIfAbsent

AI writes `if (redis.setIfAbsent("pay:" + key, "1", Duration.ofSeconds(30))) { charge(); } else { return 409; }`. Find two cases where the customer is still charged twice, how to prove them, and the fix.

::::deep[Solution to Exercise 2]
Case one: `charge()` takes longer than 30 seconds because the gateway is slow. The key expires, the resend gets through and charges again. Prove it with a fake `charge()` that sleeps 35 seconds and a resend at second 31.

Case two: the first attempt finished long ago and the customer resends after 30 seconds. The key is gone and everything runs again, because nothing recorded that the money was taken.

The fix: an `idempotency_record` table in the database with the primary key `(client_id, idem_key)`, two steps `IN_PROGRESS` then `COMPLETED` because there is an outside call, and the same key passed on to the payment gateway. Redis can stay as an early filter for double-clicks.
::::

## Useful phrases for interviews

- "Every hop retries on timeout, so I assume at-least-once everywhere and make the receiver idempotent."
- "Exactly-once delivery isn't really a thing; what we build is at-least-once delivery with deduplication."
- "I'd rather let a unique constraint referee concurrent requests than rely on a check in application code."
- "The dedupe row and the business change commit in the same transaction, otherwise there's a window."
- "A replay gets the original response back, byte for byte; a reused key with a different body gets a 422."
- "Once there's an outbound call, we switch to two phases and pass the same key down to the gateway."
- "A lock stops concurrent runs, not repeated ones, so it can't be our idempotency mechanism."
- "The lock actually hid the bug: instead of a double booking, users got a wrong error for a booking that had succeeded."
