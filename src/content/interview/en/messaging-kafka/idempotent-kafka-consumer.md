---
title: "How do you design an idempotent Kafka consumer, and how long should you keep the processed-message table?"
level: mid
access: pro
order: 510
subtopic: reliable-processing
tags: [idempotency, kafka, consumer]
posts: [idempotency-kafka-va-ipn-thanh-toan]
related: [messaging-delivery-semantics, kafka-dual-write-outbox, payment-ipn-vs-return-url]
quiz:
  question: "A consumer debits a wallet on `PaymentCaptured`, then crashes before committing the offset. After a rebalance the message is redelivered. How do you avoid debiting twice?"
  options:
    - "Store `eventId` in a unique dedup table, in the same transaction as the debit"
    - "Turn on `enable.idempotence=true` in the producer so the broker drops duplicates"
    - "Turn on auto-commit so the offset is committed before the crash"
    - "Set `acks=all` so the broker delivers each message exactly once"
  answer: 0
  why: "Kafka delivers at-least-once, so duplicates are normal; only consumer-side dedup in the same transaction stops them. An idempotent producer only drops duplicates from producer retries, not redelivery to consumers."
  wrong:
    - "An idempotent producer only drops duplicates from producer retries. Here the broker redelivers the same message to the consumer."
    - "Auto-commit runs on a timer and does not know whether the debit happened. A badly timed crash means a double debit or a lost message."
    - "`acks=all` is producer-side durability: wait for enough replicas before the ACK. It has nothing to do with redelivery to consumers."
---

## Short answer

Kafka delivers **at-least-once**, so messages can **repeat**. A consumer must give the **same result when a message repeats**: store the **`eventId`** in a unique dedup table **in the same transaction** as the processing.

```mermaid
flowchart TD
  M["Receive PaymentCaptured"] --> T["Open DB transaction"]
  T --> D{"INSERT eventId into dedup table"}
  D -->|"duplicate key"| S["Skip, commit offset"]
  D -->|"new"| W["Debit the wallet"]
  W --> C["Commit DB, then commit offset"]
```

**3 points to say:**

1. Repeated delivery is normal.
2. Dedup in the same transaction as the work.
3. External calls get an idempotency key.

## 1. How do you write an idempotent consumer?

Like a cashier stamping "paid" on a voucher: handed the same voucher again, they see the stamp and don't pay twice.

```sql
INSERT INTO processed_event(consumer, event_id) VALUES ('wallet', :eventId);
-- unique violation means skip; otherwise debit in the same transaction
```

If the consumer crashes before committing the offset, the message is redelivered; the dedup row committed with the debit, so the second run is blocked.

## 2. What other options exist?

- Naturally idempotent operations: **upsert**, `SET status = 'PAID'` instead of adding.
- **Versions**: only apply events with a version above the stored one.
- External APIs (email, payment gateway): send `eventId` as an **idempotency key**.

## 3. How long do you keep the dedup table?

At least the **topic's retention**, since messages older than retention can't be redelivered. Clean up with a time-based delete job.

## Follow-up questions

- **Where is `eventId` generated?** At the producer, stable across retries; the dedup key should include the consumer name.
- **Is `enable.idempotence` on the producer enough?** No: it only removes duplicates from producer retries, not redelivery to consumers.
- **Trap:** "Check whether it was processed, then process." Without atomicity, two concurrent consumers both see "not yet".
