---
title: "Idempotency part 2: Kafka consumers, the idempotent producer and payment-gateway IPNs"
description: "Idempotency in messaging and payments: deduplicating Kafka consumers with a processed_message table, the idempotent producer (PID, sequence numbers, max.in.flight ≤ 5) and its limits, a state-machine IPN handler for a VNPay-style gateway, reconciliation, and a summary of what to store and for how long at each layer."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [idempotent-consumer, kafka-producer, payment-ipn, transactional-outbox, reconciliation]
---

> **Idempotency** series: [1. Concepts, APIs and the database](/en/posts/idempotency-trong-he-thong-phan-tan) · **2. Kafka and payment-gateway IPNs**

[Part 1](/en/posts/idempotency-trong-he-thong-phan-tan) explained why every channel is at-least-once, and how to deduplicate at the API and database layers. This part applies the same ideas to the two places where duplicates happen most often in production: Kafka redelivering messages, and payment gateways calling your callback again. Afterwards you can write a consumer and an IPN handler that are harmless to repeat.

Read first: [part 1](/en/posts/idempotency-trong-he-thong-phan-tan), and [transactions and locking](/en/posts/transaction-isolation-locking) for conditional updates.

:::summary
- A consumer deduplicates with a `processed_message` table: INSERT `ON CONFLICT DO NOTHING` **in the same transaction** as the business change, commit the offset afterwards.
- Trap #1: if the producer retries at the application level with a fresh `message_id`, deduplicating on the id doesn't help. Use a stable business key.
- The idempotent producer (PID + sequence) only covers the client's own internal retries, within one session. It needs `acks=all`, `max.in.flight ≤ 5`.
- On by default since Kafka 3.0, but setting `acks=1` without spelling out `enable.idempotence` silently turns it off.
- The IPN is the source of truth, the return URL is display-only, a reconciliation job patches missed orders.
- IPN handler: signature → amount → state machine (only out of `PENDING_PAYMENT`). A resend gets "already confirmed", not an error.
- Side effects outside the DB (email, APIs): accept duplicates, or route them through a to-do table.

**Picture it:** the dedupe table is a delivery sign-off book: once a parcel is signed for, a courier bringing it again just hears "already received".
:::

::::sheet
### An idempotent Kafka consumer
An **at-least-once** consumer can receive the same message again. Record "processed" in a **`processed_message`** table in the **same transaction** as the business change; commit the offset afterwards.

```java
@KafkaListener(topics = "wallet-transactions")
@Transactional
public void on(FundTransferEvent e) {
    int fresh = jdbc.update("""
      INSERT INTO processed_message VALUES (?, ?)
      ON CONFLICT DO NOTHING""", GROUP, e.messageId());
    if (fresh == 0) return; // duplicate: skip
    notifications.save(Notification.from(e));
}
```

### The dedupe key must be stable
If the producer retries at the application level and generates a **new `message_id`**, deduplicating on that id catches nothing. Use a stable **business key** instead.

- A retry that builds a new event: new id, slips through
- A business key like `(user_id, request_id)`: caught
- Keep markers longer than retention plus the replay window
- Emails, API calls: accept duplicates or go through a task table

### The idempotent producer
**`enable.idempotence`** lets the broker spot a batch resent after a lost ack, using the **PID and sequence number**. It only stops duplicates from the client's internal retries, within one session.

| Requirement | Value |
| --- | --- |
| `acks` | `all` |
| `max.in.flight` | ≤ 5 |
| On by default | Since Kafka 3.0 |

### IPN is the source of truth
The payment gateway reports results two ways. The **IPN** calls the backend directly, signed, possibly several times; the **return URL** goes through the browser and is for display only.

```mermaid
sequenceDiagram
  participant B as Browser
  participant BE as Backend
  participant PG as Payment gateway
  PG->>BE: signed IPN, may be resent
  BE-->>PG: received code
  PG->>B: redirect to return URL
  B->>BE: ask for the real status
```

### An idempotent IPN handler
Check in order, then update with a **conditional update** following the state machine. A resend gets "already confirmed", **not** an error.

- Verify the signature first
- Compare the amount with the order
- Only transition from `PENDING_PAYMENT`
- A reconciliation job patches orders that missed the IPN

### Remember
- The dedupe marker and the business change commit together.
- The dedupe key must stay the same across every retry.
- The idempotent producer only covers internal client retries.
- IPN is the truth; the return URL is for display.
### Interview points
- An idempotent consumer? → Insert marker ON CONFLICT in the same transaction, commit offset after.
- Why not trust the return URL? → Goes through the browser, tamperable, may never arrive.
- Exactly-once exists, why idempotent? → DB writes and emails are outside Kafka's transaction.
### Common mistakes
- Deduplicating on `message_id` when producer retries create new messages.
- Setting `acks=1` without explicit idempotence: silently turned off.
- Returning an error to a resent IPN, so the gateway keeps resending.
::::


## 1. Idempotent Kafka consumers

**Key idea:** an at-least-once consumer can receive the same message again, so record a "processed" marker in the database in the same transaction as the business change. A redelivered message hits the primary key and is skipped.

The order: receive a message → process it → commit the offset (the position read up to in the partition). A message is delivered again when:

- The consumer crashes after processing, before the offset commit.
- A rebalance (Kafka reassigning partitions among the group's consumers) happens midway.
- The producer sends a duplicate: an outbox republishes, or the application retries.

```sql
CREATE TABLE processed_message (
  consumer_group text        NOT NULL,
  message_id     uuid        NOT NULL,
  processed_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer_group, message_id)
);
```

```java
@KafkaListener(topics = "wallet-transactions", groupId = "notification")
@Transactional   // DataSource transaction: dedupe row and business change commit together
public void onFundTransfer(FundTransferEvent event) {
    int fresh = jdbc.update("""
        INSERT INTO processed_message (consumer_group, message_id) VALUES ('notification', ?)
        ON CONFLICT DO NOTHING""", event.messageId());
    if (fresh == 0) {
        log.info("duplicate {}, skip", event.messageId());
        return;                                   // let the offset be committed as usual
    }
    notificationRepository.save(Notification.from(event));
}
// The offset is committed after the method returns (AckMode.RECORD/BATCH). A crash before that:
// the message comes back, the dedupe INSERT hits the key and is skipped. The notification is never written twice.
```

Two more things:

- **Ordering**: an old message can arrive after a newer one (retries, multiple partitions). Store a `version` or `event_time` on the target row and only update when the incoming one is newer: `UPDATE ... WHERE id = ? AND version < ?`.
- **Cleanup**: keep `processed_message` longer than topic retention + your maximum replay window, then purge in batches or partition the table by day.

:::pitfall[Deduplicating on message_id misses duplicates where the producer created a new message]{level=senior}
A `(consumer_group, message_id)` key only protects against **the same message** being delivered again. If the producer retries at the application level (catching an exception and calling send again, or an outbox republishing a message that went out but wasn't marked yet) and generates a fresh UUID each time, the consumer sees two different messages and processes both. Use a stable business key where one exists (`transaction_id`, `order_id + event_type`), or generate `message_id` once and store it with the outbox row so a republish reuses the same id.
:::

::::deep[Side effects outside the database: three ways to handle them]
:::tradeoff[Side effects outside the database in a consumer: accept duplicates or route through the DB]{level=senior}
Sending an email, a push notification or calling a partner API can't join the database transaction with the dedupe table. A crash right after sending but before committing still sends again.
- **Accept at-least-once**: fine for effects that are harmless when repeated (a "your order shipped" email arriving twice). Cheap, no extra infrastructure.
- **Write a "to-do" row to the database** in the same transaction as the dedupe row; a separate worker performs it, marks it done, and calls the external party with that task's own idempotency key. Right for anything involving money or that must not repeat (calling a refund API). The cost: an extra table, a worker and some latency.
- **Ask before acting** (if the external party has a lookup API): check "already sent/refunded?" before each call. One extra request, and still a small gap without an idempotency key.
:::
::::

## 2. Kafka's idempotent producer

**Key idea:** `enable.idempotence=true` lets the broker recognise a batch the producer resent after a lost ack, using a PID and sequence numbers. It only covers the client's own internal retries and doesn't replace deduplication in the consumer.

The problem: the broker writes a batch but the ack is lost, the producer retries, and the broker writes it **twice**. How idempotence solves it:

- Each producer gets a **Producer ID** (PID) and an epoch (the producer's generation number); each batch sent to a partition carries an increasing **sequence number**.
- The broker remembers the last sequence for each (PID, partition): a batch with a sequence it has already seen is dropped (and still acknowledged as success); a batch that skips ahead is rejected instead of being written out of order.
- Requirements: `acks=all`, `retries > 0`, `max.in.flight.requests.per.connection ≤ 5` (unacknowledged requests per connection).
- Since Kafka 3.0, idempotence is **on by default** in the producer.

Its scope is narrower than many people assume:

- Only within one producer **session**: a restart gets a new PID; to survive restarts you need a `transactional.id`.
- Only **the client's own internal retries**. If the application calls `send()` twice (a try/catch, an outbox republish), those are two distinct messages.
- Nothing about the consumer side.

How `transactional.id` works inside (coordinator, control markers, fencing) is in [the producer internals post](/en/posts/kafka-producer-ben-trong).

:::pitfall[Setting acks=1 silently turns the idempotent producer off]{level=senior}
Idempotence has been on by default since Kafka 3.0, but setting `acks=1` (or `retries=0`, or `max.in.flight > 5`) without setting `enable.idempotence` makes the producer quietly turn it off. Explicitly setting `enable.idempotence=true` together with `acks=1`, on the other hand, fails at startup with a `ConfigException`. So always spell out `enable.idempotence=true` and `acks=all` for important data, so conflicts surface immediately.
:::

::::deep[Why 5, the sample wallet service's mistakes, and why an outbox republishes]
:::til[The 5 in max.in.flight comes from the broker remembering only the last 5 batches]{level=senior}
For each (producer ID, partition), the broker keeps metadata for the **last 5 batches** so it can recognise a resent one. That's why an idempotent producer allows at most 5 unacknowledged requests per connection: a retry of any of them is still recognised, and a batch with an out-of-order sequence is rejected rather than written in the wrong order. Before idempotence existed (older Kafka), keeping order across retries meant setting `max.in.flight=1` and paying for it in throughput.
:::

**The course's sample wallet service** gets this part right (`acks=all`, `retries=30`, `enable.idempotence=true`, `max.in.flight=5`), but two details undermine it:

- It sends messages **without a key**, so transactions for the same account land on different partitions and lose their order. Fix: use `debit_account` or `transaction_id` as the key.
- It wraps `kafkaTemplate.send()` in a try/catch. But `send()` is asynchronous: broker errors live in the returned `CompletableFuture` rather than being thrown. Fix: handle the future's outcome.

**Why an outbox republishes:** the relay (the process that reads the outbox table and pushes to Kafka) sends the message and only then marks the row as sent, so dying between the two steps means sending again. The "transactional outbox" section of [Case study: a synchronous fraud check over Kafka](/en/posts/kafka-request-reply-case-study) has an outbox schema, a relay query using `FOR UPDATE SKIP LOCKED`, and the trade-off between a polling relay and CDC (Debezium reading the WAL or binlog). CDC has lower latency and doesn't scan the table, at the cost of running Kafka Connect. Both are at-least-once. Why you need an outbox in the first place (dual writes) is in [the dual write and exactly-once post](/en/posts/kafka-dual-write-exactly-once-va-thu-tu); an outbox keeps one service consistent, across services you need a [saga](/en/posts/distributed-transaction-saga-2pc-outbox).
::::

## 3. Case study: a payment gateway's IPN

**Key idea:** the gateway reports the result by two routes, and only the signed IPN is trusted. The IPN handler checks the signature and amount, only transitions out of `PENDING_PAYMENT`, and replies "already confirmed" to a resend.

### 3.1. The flow

This section only covers the idempotency side. The full integration flow (building the URL, signing and verifying the HMAC signature, response codes) is in [Integrating a VNPay-style payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay).

With a redirect-style gateway (VNPay and similar), the backend creates an order in `PENDING_PAYMENT` and returns a signed URL. The user pays on the gateway's page, then the result comes back by **two routes**:

```mermaid
sequenceDiagram
    participant B as Browser
    participant FE as Frontend
    participant BE as Backend
    participant PG as Payment gateway
    BE-->>FE: signed payment URL
    FE->>PG: redirect, user pays
    PG->>BE: server-to-server IPN (may be resent many times)
    BE-->>PG: acknowledgement code
    PG->>B: redirect to return URL
    B->>FE: return URL with parameters
    FE->>BE: ask for order status
    BE-->>FE: status from the database
```

- **IPN** (Instant Payment Notification): the gateway calls the backend directly; this is the **source of truth**. Without a correctly formatted reply, the gateway resends it.
- **Return URL**: the browser comes back, for display only. Its parameters can be edited and the tab may be closed, so the frontend must ask the backend for the real status.

### 3.2. An idempotent IPN handler

```java
@GetMapping("/payment/ipn")
public IpnReply ipn(@RequestParam Map<String, String> params) {
    if (!signature.verify(params)) return IpnReply.INVALID_CHECKSUM;            // 1. signature first
    Order order = orders.findByTxnRef(params.get("txn_ref")).orElse(null);
    if (order == null) return IpnReply.ORDER_NOT_FOUND;
    if (order.amountMinor() != Long.parseLong(params.get("amount"))) return IpnReply.INVALID_AMOUNT;
    if (order.isFinal()) return IpnReply.ALREADY_CONFIRMED;                   // 2. a resend: do nothing

    boolean success = "00".equals(params.get("response_code"));
    int changed = tx.execute(s -> success
        ? orders.markPaid(order.id(), params.get("gateway_txn_no"))           // UPDATE ... WHERE status = 'PENDING_PAYMENT'
        : orders.markFailed(order.id(), params.get("response_code")));
    // changed == 0: a concurrent IPN just finished; still reply "already confirmed"
    return changed == 1 ? IpnReply.CONFIRMED : IpnReply.ALREADY_CONFIRMED;
}
```

1. **Verify the signature and the amount** before trusting any parameter. Compare amounts in minor units (VNPay-style gateways send the amount multiplied by 100).
2. **State machine** (the set of states and allowed transitions): only transition out of `PENDING_PAYMENT`; final states (`PAID`, `FAILED`, `EXPIRED`) are never overwritten. The conditional update referees two IPNs arriving at once.
3. **Reply codes** exactly as the gateway's spec defines them for each case (already confirmed, bad checksum, wrong amount, order not found); the gateway uses them to decide whether to resend. A resend gets "already confirmed", not an error, or the gateway keeps retrying forever.
4. **A unique constraint on the gateway's transaction number** in the payment/ledger table: the last line of defence against bugs in the code.
5. **The IPN never arrives**: a periodic reconciliation job calls the gateway's transaction-query API for orders stuck in `PENDING_PAYMENT` for more than N minutes. Once the payment window has passed, mark them `EXPIRED` and release the held nights/seats.

:::tradeoff[Trust the IPN, the return URL, or ask the gateway yourself]{level=senior}
- **Return URL**: fastest, but travels through the browser, can be edited and may never arrive. Display only.
- **IPN**: server-to-server, signed, retried; the primary source of truth. It can be late, duplicated, or lost entirely if your endpoint is down for long.
- **Active query** (the transaction-query API): the most certain, used for reconciliation and overdue IPNs. Costs requests and is rate-limited, so it doesn't replace the IPN for every order.
A sound design uses all three: the IPN updates the status, the return URL triggers the frontend to ask the backend, and the reconciliation job patches the orders that slipped through.
:::

## 4. What to store, what to return, how long to keep it

**Key idea:** every layer needs a dedupe key, but what it stores and how long it keeps it differ. Temporary keys (an Idempotency-Key, a consumer marker) expire; keys that live in the real data (records, transactions) are kept forever.

::::deep[Summary table for six layers: key, stored, returned, retention]
| Layer | Dedupe key | Stored | Returned to the repeat | Kept for |
| --- | --- | --- | --- | --- |
| API | `(client_id, Idempotency-Key)` | Body hash, status, response status + body | The original response; `422` if the body differs; `409` if in progress | 24 hours to a few days |
| Creating a record | Business key `(user_id, request_id)` | The record itself | The existing record | Forever (it's data) |
| State transition | The current state | Nothing extra | The current outcome | n/a |
| Consumer | `(consumer_group, message_id)` or a business id | A "processed" marker | Skip, commit the offset | > retention + replay window |
| Kafka producer | (PID, partition, sequence) | Kept by the broker | A successful ack | For the producer session |
| IPN | Order id + final state, unique gateway transaction number | Transaction, ledger entries | The "already confirmed" code | Forever |
::::

## Exercises

### Exercise 1: Review a producer config

Task: a producer has `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, no `enable.idempotence`, and sends messages without keys. List the risks and fix them.

::::deep[Solution to Exercise 1]
Risks:

- `acks=1` and `max.in.flight=10` switch idempotence off; a retry after a lost ack writes a duplicate.
- More than one in-flight request without idempotence lets retries reorder writes.
- `acks=1` loses data if the leader dies before followers copy it.
- Without keys there's no per-account ordering.

Fix: `acks=all`, `enable.idempotence=true`, `max.in.flight=5`, key = `account_id`, topic `min.insync.replicas=2`, and the consumer still deduplicates on a business id.
::::

## Remember

- Explain why deduplication must share a transaction with the business change, and when the offset is committed.
- Know when deduplicating on `message_id` fails, and why a business key is better.
- State the PID + sequence mechanism, the three config requirements and the three limits of the idempotent producer.
- Draw the gateway's two result routes and say which one is the source of truth.
- List the steps of an IPN handler, including what happens when the IPN never arrives.

## Interview questions

### Junior

:::interview[Why not update the payment status from the return URL?]{level=junior}
**Because the return URL travels through the browser: its parameters can be edited, and it may never arrive.**

If the user closes the tab before the redirect, it never comes. Use it only for display and to make the frontend ask the backend for the real status. The status is updated from the signed server-to-server IPN, plus a reconciliation job.
:::

### Mid

:::interview[How do you build an idempotent Kafka consumer?]{level=mid}
**In one database transaction: insert a "processed" marker with ON CONFLICT DO NOTHING, and only if it was inserted, write the business change; commit the offset after the transaction commits.**

The key is (consumer_group, message_id or a business id) in a processed_message table. A redelivered message hits the key and is skipped. Handle ordering with a version or event_time, and purge the dedupe table after retention plus the replay window.
:::

:::interview[How long should a processed_message table be kept?]{level=mid}
**Longer than the period during which a message can be redelivered: the topic's retention plus your largest replay window.**

The replay window is when you reset offsets during an incident. Anything shorter and a replay reprocesses old messages. Purge in batches or partition the table by day so deletes are cheap; if you deduplicate on a business key stored in the data table itself, there's nothing to purge.
:::

### Senior

:::interview[How does Kafka's idempotent producer work, and what are its limits?]{level=senior}
**The broker remembers recent sequences per (PID, partition), drops duplicate batches and rejects out-of-order ones. It only covers the client's own internal retries, within one producer session.**

- The producer has a PID and epoch, and each batch to a partition carries a sequence number.
- It needs acks=all, retries > 0, max.in.flight ≤ 5. On by default since Kafka 3.0, but silently disabled if you set acks=1 without spelling out enable.idempotence.
- Limits: a restart gets a new PID (you need a transactional.id), it doesn't stop the application calling send twice, and it says nothing about consumers.
:::

:::interview[How would you design a payment gateway IPN handler?]{level=senior}
**Verify the signature, find the order, compare the amount, and only then update through a state-machine conditional update. If the order is already final, reply "already confirmed" so the gateway stops resending.**

- Only transition out of PENDING_PAYMENT; write the transaction and ledger entries in the same transaction; keep a unique constraint on the gateway's transaction number.
- The return URL is display-only.
- A reconciliation job queries the gateway for overdue pending orders, marks them EXPIRED and releases held resources.
:::

:::interview[Kafka has exactly-once, so why must consumers still be idempotent?]{level=senior}
**Because Kafka's exactly-once only covers the read-from-Kafka → process → write-to-Kafka loop; database writes, API calls and emails fall outside that transaction.**

Exactly-once (idempotent producer, transactions, read_committed) commits offsets and output in the same Kafka transaction. A crash between the PostgreSQL write and the offset commit still reprocesses the message. Side effects outside Kafka still need deduplication in the database, in the same transaction as the business change.
:::

## Useful phrases for interviews

- "Our consumers are at-least-once, so every handler starts by inserting the message id into a dedupe table in the same transaction."
- "Where we have a business key, we deduplicate on that rather than on the message id."
- "Idempotence is on by default since Kafka 3.0, but we still set it explicitly so a conflicting acks setting fails fast."
- "The idempotent producer only protects against its own retries; it can't tell that the application sent the same thing twice."
- "We treat the IPN as the source of truth; the return URL only drives the UI."
- "A resent IPN for an order that's already final gets an 'already confirmed' reply, never an error."
- "A reconciliation job queries the gateway for orders stuck in pending and expires them after the payment window."
- "For side effects outside the database, we either accept duplicates or route them through a task table with its own idempotency key."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
