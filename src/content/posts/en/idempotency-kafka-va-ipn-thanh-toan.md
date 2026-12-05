---
title: "Idempotency part 2: Kafka consumers, the idempotent producer and payment-gateway IPNs"
description: "Idempotency in messaging and payments: deduplicating Kafka consumers with a processed_message table, the idempotent producer (PID, sequence numbers, max.in.flight ≤ 5) and its limits, a state-machine IPN handler for a VNPay-style gateway, reconciliation, and a summary of what to store and for how long at each layer."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [idempotent-consumer, kafka-producer, payment-ipn, transactional-outbox, reconciliation]
---

> **Idempotency** series: [1. Concepts, APIs and the database](/en/posts/idempotency-trong-he-thong-phan-tan) · **2. Kafka and payment-gateway IPNs**

:::summary
```mermaid
flowchart TB
  M["Message / IPN arrives again"] --> D{"Key already there?"}
  D -->|"no"| W["Write marker + business change<br/>in one transaction"]
  D -->|"yes"| S["Skip, reply 'already confirmed'"]
  W --> C["Commit offset / reply received"]
```

- A consumer deduplicates with a `processed_message` table: INSERT `ON CONFLICT DO NOTHING` **in the same transaction** as the business change, then commit the offset.
- If the producer retries at the application level with a new `message_id`, id-based dedup loses; use a stable business key.
- The **idempotent producer** (PID + sequence) only stops duplicates from the client's internal retries within one session; it needs `acks=all`.
- The **IPN** is the source of truth, the return URL is display only, a reconciliation job patches missed orders.
- IPN handler: signature → amount → only move from `PENDING_PAYMENT`; resends get "already confirmed".

**Read on if:** you write Kafka consumers that write to a DB, or integrate a payment gateway with callbacks.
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

## 1. The problem

A Kafka consumer crashes after saving a notification but before committing the offset; after the rebalance, **8,000 customers** get "transfer successful" twice. The same month, the payment gateway resends an IPN three times for one order, and the handler awards loyalty points three times.

## 2. Key idea

Every channel is **at-least-once**: Kafka redelivers after a crash before the offset commit or during a rebalance; the gateway resends IPNs until it gets the right reply code. So the receiver must deduplicate itself, with a key written **in the same transaction** as the business change.

| Duplicate source | Dedup key | Reply to the repeat |
| --- | --- | --- |
| Kafka consumer | `(consumer_group, message_id)` or a business id | skip, commit offset |
| Producer retry after a lost ack | PID + sequence (handled by the broker) | the broker acks without writing again |
| Gateway IPN | order status + the gateway's transaction id | "already confirmed" |
| An old message arriving after a newer one | `version` or `event_time` | ignore the older one |

### 2.1 What does the idempotent producer stop?

The broker writes a batch but the ack is lost and the producer retries: without idempotence it's written **twice**. With `enable.idempotence=true` the broker remembers the last sequence per (PID, partition) and drops batches it has seen. It's on by default since Kafka 3.0 and needs `acks=all` and `max.in.flight.requests.per.connection ≤ 5`.

It does **not** stop: the application calling `send()` twice, an outbox republishing, a producer restart (new PID). Consumers still have to deduplicate.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| A `processed_message` table | the consumer writes to a DB | side effects outside the DB (email, APIs) |
| A "to-do" table + worker | side effects involving money, must not repeat | harmless repeats |
| Accept duplicates | an "order delivered" email twice is fine | refunds, loyalty points |

## 3. In Java

Dedup and business change in one DataSource transaction.

```java
@KafkaListener(topics = "wallet-transactions", groupId = "notification")
@Transactional
public void onFundTransfer(FundTransferEvent event) {
    int fresh = jdbc.update("""
        INSERT INTO processed_message (consumer_group, message_id) VALUES ('notification', ?)
        ON CONFLICT DO NOTHING""", event.messageId());
    if (fresh == 0) return;                       // already done: skip, offset still commits
    notificationRepository.save(Notification.from(event));
}
// Crash before the offset commit: the message comes back, the INSERT hits the primary key, skip.
```

The primary key is `(consumer_group, message_id)`. Keep rows longer than the topic retention plus the longest replay window, and delete in batches. Other languages: the same pattern in Go (`sarama`, `franz-go`) or Node.js (`kafkajs`): marker and business change in one DB transaction.

::::deep[An idempotent IPN handler]
Redirect-style gateways (VNPay and similar) report results two ways. The **IPN** calls your backend directly, is signed, and is the source of truth. The **return URL** goes through the browser, can be tampered with, and the tab may close: the frontend only uses it to ask the backend for the real status.

```java
@GetMapping("/payment/ipn")
public IpnReply ipn(@RequestParam Map<String, String> params) {
    if (!signature.verify(params)) return IpnReply.INVALID_CHECKSUM;          // signature first
    Order order = orders.findByTxnRef(params.get("txn_ref")).orElse(null);
    if (order == null) return IpnReply.ORDER_NOT_FOUND;
    if (order.amountMinor() != Long.parseLong(params.get("amount"))) return IpnReply.INVALID_AMOUNT;
    if (order.isFinal()) return IpnReply.ALREADY_CONFIRMED;                 // a resend
    boolean ok = "00".equals(params.get("response_code"));
    int changed = ok ? orders.markPaid(order.id(), params.get("gateway_txn_no"))   // WHERE status = 'PENDING_PAYMENT'
                     : orders.markFailed(order.id(), params.get("response_code"));
    return changed == 1 ? IpnReply.CONFIRMED : IpnReply.ALREADY_CONFIRMED;
}
```

- The conditional update arbitrates when two IPNs arrive at once; a unique gateway transaction id is the last line of defence.
- A resend must get "already confirmed", not an error, or the gateway keeps resending.
- If the IPN never arrives: a reconciliation job queries the gateway's API for orders `PENDING_PAYMENT` longer than N minutes; past the deadline they become `EXPIRED`.
::::

## 4. Working with AI

**Hand to AI:** listeners, the dedup table, Testcontainers tests delivering the same message twice, tests sending IPNs again in parallel.

**Check in AI-written code:**

- [ ] Dedup sits in the same transaction as the business change, not check-then-insert across two transactions.
- [ ] `message_id` is generated once and stored with the outbox row, or a business key is used.
- [ ] The producer states `enable.idempotence=true` and `acks=all` explicitly.
- [ ] The IPN handler checks signature and amount before anything else; it only moves from `PENDING_PAYMENT`.
- [ ] IPN resends get the gateway's "already confirmed" code as specified.

## 5. Exercises

### Exercise 1: Review a producer config

The AI configured a producer "for speed": `acks=1`, `retries=10`, `max.in.flight.requests.per.connection=10`, no `enable.idempotence`, messages without keys. Name the risks and fix it.

::::deep[Solution to Exercise 1]
- `acks=1` and `max.in.flight=10` **silently disable** idempotence; retries after a lost ack create duplicates. (Setting `enable.idempotence=true` explicitly with `acks=1` throws a `ConfigException` at startup, which is why you should state it.)
- In-flight > 1 without idempotence means retries can reorder writes.
- `acks=1` loses data if the leader dies before followers copy it.
- No key means no per-account ordering.

Fix: `enable.idempotence=true`, `acks=all`, `max.in.flight ≤ 5`, key by `account_id`; consumers still deduplicate.
::::

### Exercise 2: Read a triple-points incident

Logs: the same `txn_ref=ORD-88` has 3 `IPN received` lines 30 s apart, each followed by `points +5000`. The handler returned HTTP 200 with body `{"status":"error","msg":"order already paid"}` for the 2nd and 3rd. Diagnose and fix.

::::deep[Solution to Exercise 2]
- **Diagnosis:** the handler awards points **before** checking the status, and resends got an error code, so the gateway kept resending.
- **Fix:** check `order.isFinal()` and do the conditional update first; award points in the same transaction as `markPaid`, only when `changed == 1`. Reply to resends with the gateway's "already confirmed" code. Add a unique `(order_id)` on the points table as the last line of defence.
::::

## Summary

- Every channel is at-least-once; the receiver deduplicates.
- Dedup in the same transaction as the business change, then commit the offset.
- The idempotent producer only stops the client's internal retries; state `enable.idempotence=true`, `acks=all`.
- The IPN is the source of truth; the return URL is display only.
- IPN resends get "already confirmed", never an error.

Read more: [Part 1: Concepts, APIs and the database](/en/posts/idempotency-trong-he-thong-phan-tan).

## Useful phrases for interviews

- "Our consumers are at-least-once, so every handler starts by inserting the message id into a dedupe table in the same transaction."
- "Where we have a business key, we deduplicate on that rather than on the message id."
- "Idempotence is on by default since Kafka 3.0, but we still set it explicitly so a conflicting acks setting fails fast."
- "The idempotent producer only protects against its own retries; it can't tell that the application sent the same thing twice."
- "We treat the IPN as the source of truth; the return URL only drives the UI."
- "A resent IPN for an order that's already final gets an 'already confirmed' reply, never an error."
- "A reconciliation job queries the gateway for orders stuck in pending and expires them after the payment window."
- "For side effects outside the database, we either accept duplicates or route them through a task table with its own idempotency key."
