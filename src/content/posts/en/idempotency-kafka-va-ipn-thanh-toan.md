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

[Part 1](/en/posts/idempotency-trong-he-thong-phan-tan) explained why every channel in a distributed system is at-least-once, and how to deduplicate at the API and database layers (unique constraints, conditional updates, an idempotency-key table sharing a transaction with the business change). This part applies the same ideas to the two places where duplicates happen most often in production: Kafka redelivering messages, and payment gateways calling your callback again. It ends with a summary table across all layers.

Read first: [part 1](/en/posts/idempotency-trong-he-thong-phan-tan), and [transactions and locking](/en/posts/transaction-isolation-locking) for conditional updates.

## 1. Idempotent Kafka consumers

An at-least-once consumer works in this order: receive a message → process it → commit the offset. A crash after processing but before the commit, or a rebalance in the middle, and the message is delivered again. Producers can send duplicates too (an outbox republishing, application-level retries). So the consumer has to deduplicate on its own:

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

Things to think through:

:::pitfall[Deduplicating on message_id misses duplicates where the producer created a new message]{level=senior}
A `(consumer_group, message_id)` key only protects against **the same message** being delivered again (a rebalance, a crash before the offset commit). If the producer retries at the application level (catching an exception and calling send again, or an outbox republishing a message that went out but wasn't marked yet) and generates a fresh UUID for `message_id` each time, the consumer sees two different messages and processes both. Use a stable business key where one exists (`transaction_id`, `order_id + event_type`), or have the producer generate `message_id` once and store it with the outbox row so a republish reuses the same id.
:::

:::tradeoff[Side effects outside the database in a consumer: accept duplicates or route through the DB]{level=senior}
Sending an email, a push notification or calling a partner API can't join the database transaction with the dedupe table, so a crash right after sending but before committing still sends again.
- **Accept at-least-once**: fine for effects that are harmless when repeated (a "your order shipped" email arriving twice). Cheap, no extra infrastructure.
- **Write a "to-do" row to the database** (in the same transaction as the dedupe row), and let a separate worker perform it and mark it done, calling the external party with that task's own idempotency key. Right for anything involving money or that must not repeat (calling a refund API), at the cost of an extra table, a worker and some latency.
- **Ask before acting** (if the external party has a lookup API): check "already sent/refunded?" before each call; one extra request, and still a small gap without an idempotency key.
:::

- **Ordering**: an old message can arrive after a newer one (retries, multiple partitions). Store a `version` or `event_time` on the target row and only update when the incoming one is newer: `UPDATE ... WHERE id = ? AND version < ?`.
- **Cleanup**: keep `processed_message` longer than the window in which a message can be redelivered (topic retention + your maximum replay window), then purge in batches or partition the table by day.

## 2. Kafka's idempotent producer

A producer sends a batch, the broker writes it but the ack is lost, the producer retries: without protection the broker writes the batch **twice**. `enable.idempotence=true` solves exactly this case:

- Each producer gets a **Producer ID** (PID) and an epoch; each batch sent to a partition carries an increasing **sequence number**.
- The broker remembers the last sequence for each (PID, partition): a batch with a sequence it has already seen is dropped (and acknowledged as success), a batch that skips ahead is rejected instead of being written out of order.
- Requirements: `acks=all`, `retries > 0`, `max.in.flight.requests.per.connection ≤ 5`.
- Since Kafka 3.0, idempotence is **on by default** in the producer.

:::til[The 5 in max.in.flight comes from the broker remembering only the last 5 batches]{level=senior}
For each (producer ID, partition), the broker keeps metadata for the **last 5 batches** so it can recognise a resent one. That's why an idempotent producer allows at most 5 unacknowledged requests per connection: a retry of any of those batches is still recognised, and a batch arriving with an out-of-order sequence is rejected rather than written in the wrong order. Before idempotence existed (older Kafka), keeping order across retries meant setting `max.in.flight=1` and paying for it in throughput.
:::

Its scope is narrower than many people assume:

- It only deduplicates within one producer **session**: a restart gets a new PID; to survive restarts you need a `transactional.id`.
- It only covers duplicates caused by **the client's own internal retries**. If the application itself calls `send()` twice (a try/catch, an outbox republish), those are two distinct messages to the broker.
- It says nothing about the consumer side.

:::pitfall[Setting acks=1 silently turns the idempotent producer off]{level=senior}
Because idempotence has been on by default since Kafka 3.0, many people assume they always have it. But if you explicitly set `acks=1` (or `retries=0`, or `max.in.flight > 5`) without setting `enable.idempotence`, the producer quietly disables idempotence to honour the conflicting setting. Conversely, explicitly setting `enable.idempotence=true` together with `acks=1` makes the producer fail at startup with a `ConfigException`. The safe habit: always spell out `enable.idempotence=true` and `acks=all` for important data, so conflicts surface immediately instead of silently.
:::

The course's sample wallet service gets this part right (`acks=all`, `retries=30`, `enable.idempotence=true`, `max.in.flight=5`), but two details undermine it: it sends messages **without a key**, so transactions for the same account land on different partitions and lose their order; and it wraps `kafkaTemplate.send()` in a try/catch, even though `send()` is asynchronous and broker errors live in the returned `CompletableFuture` rather than being thrown. Use `debit_account` or `transaction_id` as the key, and handle the future's outcome.

The "outbox republishes" case above comes from how a relay works: it sends the message and only then marks the outbox row as sent, so dying between the two steps means sending again. The "transactional outbox" section of [Case study: a synchronous fraud check over Kafka](/en/posts/kafka-request-reply-case-study) has an outbox schema, a relay query using `FOR UPDATE SKIP LOCKED`, and the trade-off between a polling relay and CDC (Debezium reading the WAL or binlog): CDC has lower latency and doesn't scan the table, at the cost of running Kafka Connect; both are at-least-once.

## 3. Case study: a payment gateway's IPN

### 3.1. The flow

This section only covers the idempotency side of the IPN. The full integration flow (building the payment URL, signing and verifying the HMAC signature, the return URL, the IPN and the response codes sent back to the gateway) is in [Integrating a VNPay-style payment gateway](/en/posts/tich-hop-cong-thanh-toan-vnpay).

With a redirect-style gateway (VNPay and similar): the backend creates an order in `PENDING_PAYMENT` and returns a signed payment URL to the frontend; the user pays on the gateway's page; then the result comes back by **two routes**:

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

- **IPN** (Instant Payment Notification): the gateway calls the backend directly. This is the **source of truth**. The gateway resends it if it doesn't get a correctly formatted reply.
- **Return URL**: the browser comes back, for display only. Users can edit its parameters, or close the tab before the redirect, so the frontend must ask the backend for the real status.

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

The key points:

1. **Verify the signature and the amount** before trusting any parameter. Compare amounts in minor units (VNPay-style gateways send the amount multiplied by 100).
2. **State machine**: only transition out of `PENDING_PAYMENT`; final states (`PAID`, `FAILED`, `EXPIRED`) are never overwritten. The conditional update referees two IPNs arriving at once.
3. **Reply codes** exactly as the gateway's spec defines them for each case (already confirmed, bad checksum, wrong amount, order not found); the gateway uses them to decide whether to resend. Reply "already confirmed" to a resend rather than an error, or the gateway will keep retrying forever.
4. **A unique constraint on the gateway's transaction number** in the payment/ledger table, as the last line of defence against bugs in the code.
5. **The IPN never arrives**: a periodic reconciliation job calls the gateway's transaction-query API for orders stuck in `PENDING_PAYMENT` for more than N minutes; once the payment window has passed, mark them `EXPIRED` and release the held nights/seats.

:::tradeoff[Trust the IPN, the return URL, or ask the gateway yourself]{level=senior}
- **Return URL**: reaches the user fastest but travels through the browser, can be edited and may never arrive. Display only.
- **IPN**: server-to-server, signed, retried; the primary source of truth. It can be late, duplicated, or lost entirely if your endpoint is down for long.
- **Active query** (the transaction-query API): the most certain, used for reconciliation and for overdue IPNs. Costs requests and is rate-limited, so it doesn't replace the IPN for every order.
A sound design uses all three: the IPN updates the status, the return URL triggers the frontend to ask the backend, and the reconciliation job patches the orders that slipped through.
:::

## 4. What to store, what to return, how long to keep it

| Layer | Dedupe key | Stored | Returned to the repeat | Kept for |
| --- | --- | --- | --- | --- |
| API | `(client_id, Idempotency-Key)` | Body hash, status, response status + body | The original response; `422` if the body differs; `409` if in progress | 24 hours to a few days |
| Creating a record | Business key `(user_id, request_id)` | The record itself | The existing record | Forever (it's data) |
| State transition | The current state | Nothing extra | The current outcome | n/a |
| Consumer | `(consumer_group, message_id)` or a business id | A "processed" marker | Skip, commit the offset | > retention + replay window |
| Kafka producer | (PID, partition, sequence) | Kept by the broker | A successful ack | For the producer session |
| IPN | Order id + final state, unique gateway transaction number | Transaction, ledger entries | The "already confirmed" code | Forever |

## Exercises

### Exercise 1: Review a producer config

Task: a producer has `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, no `enable.idempotence`, and sends messages without keys. List the risks and fix them.

Solution: `acks=1` and `max.in.flight=10` switch idempotence off; a retry after a lost ack writes a duplicate; more than one in-flight request without idempotence lets retries reorder writes; `acks=1` loses data if the leader dies before followers copy it. Without keys there's no per-account ordering. Fix: `acks=all`, `enable.idempotence=true`, `max.in.flight=5`, key = `account_id`, topic `min.insync.replicas=2`, and the consumer still deduplicates on a business id.

## Interview questions

### Junior

:::interview[Why not update the payment status from the return URL?]{level=junior}
The return URL travels through the browser: the user can edit its parameters, or close the tab before the redirect so it never arrives. Use it only for display and to make the frontend ask the backend for the real status. The status is updated from the signed server-to-server IPN, plus a reconciliation job.
:::

### Mid

:::interview[How do you build an idempotent Kafka consumer?]{level=mid}
In one database transaction: insert (consumer_group, message_id or a business id) into a processed_message table with ON CONFLICT DO NOTHING, and only if the insert succeeded, write the business change; commit the offset after the transaction commits. A redelivered message hits the key and is skipped. Handle ordering with a version or event_time, and purge the dedupe table after retention plus the replay window.
:::

:::interview[How long should a processed_message table be kept?]{level=mid}
Longer than the period during which a message can be redelivered: the topic's retention plus the largest replay window you allow (resetting offsets during an incident). Anything shorter and a replay reprocesses old messages. Purge in batches or partition the table by day so deletes are cheap; if you deduplicate on a business key stored in the data table itself, there's nothing to purge.
:::

### Senior

:::interview[How does Kafka's idempotent producer work, and what are its limits?]{level=senior}
The producer has a PID and epoch, and each batch to a partition carries a sequence number; the broker remembers recent sequences per (PID, partition), drops duplicate batches and rejects out-of-order ones. It needs acks=all, retries > 0, max.in.flight ≤ 5; it's on by default since Kafka 3.0 but silently disabled if you set acks=1 without spelling out enable.idempotence. Limits: only within one producer session (a restart gets a new PID, so you need a transactional.id), only for the client's own internal retries, not for the application calling send twice, and nothing about consumers.
:::

:::interview[How would you design a payment gateway IPN handler?]{level=senior}
Verify the signature, find the order, compare the amount, and only then act. If the order is already in a final state, reply "already confirmed" so the gateway stops resending. Update through a state-machine conditional update (only from PENDING_PAYMENT), write the transaction and ledger entries in the same transaction, and keep a unique constraint on the gateway's transaction number. The return URL is display-only. A reconciliation job queries the gateway for overdue pending orders, marks them EXPIRED and releases held resources.
:::

:::interview[Kafka has exactly-once, so why must consumers still be idempotent?]{level=senior}
Kafka's exactly-once (idempotent producer, transactions, read_committed) only covers the read-from-Kafka, process, write-to-Kafka loop, where offsets and output commit in the same Kafka transaction. Writing to PostgreSQL, calling an API or sending an email falls outside that transaction; a crash between the database write and the offset commit still reprocesses the message. Side effects outside Kafka still need deduplication in the database, in the same transaction as the business change.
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
