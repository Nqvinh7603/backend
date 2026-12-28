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

Kafka consumers usually run at-least-once, so a message can arrive twice. Store its `eventId` in a table with a unique key, in the same transaction as the work. Keep that table at least as long as the topic's retention.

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

## 1. The consumer dies right after the debit

The wallet is down 200,000 and the DB has committed, but the offset hasn't. The partition moves to another consumer, which reads from the old offset and meets the same `PaymentCaptured`. With nothing to stop it, the customer loses 400,000.

```sql
INSERT INTO processed_event(consumer, event_id) VALUES ('wallet', :eventId)
ON CONFLICT DO NOTHING;
-- 1 row: new event, debit in the same transaction
-- 0 rows: already processed, skip and commit the offset
```

This row commits together with the debit, so the second attempt inserts 0 rows and stops there. If the first attempt rolls back, the row goes with it, and the redelivered message is still processed.

## 2. Sometimes you don't need the extra table

`UPDATE orders SET status = 'PAID'` gives the same result however often it runs, and so does an upsert. If events carry a version number, apply one only when it is higher than the version you have stored.

A DB transaction can't cover an email or a payment gateway call. Send the `eventId` along as an idempotency key so the other side can drop the repeat, if it supports that.

## 3. The topic keeps 7 days, so how long for the dedup table

At least 7 days, because a message still in the topic can be read again. Add a few days on top: Kafka deletes whole segments, so a message can outstay its limit. If you replay from a dead letter topic, go by that topic's retention. A daily job deletes the old rows.

## Follow-up questions

- **Where is `eventId` generated?** On the sending side, once per event, and it stays the same across retries.
- **Is `enable.idempotence` on the producer enough?** No, it only blocks duplicates from producer retries. It does nothing when a consumer reads a message again.
- **Trap:** If you `SELECT` to see whether an event was processed and then process it, two consumers running close together both see "not yet" and the money is taken twice. Let the unique key decide.
