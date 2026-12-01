---
title: "How do you design an idempotent Kafka consumer, and how long should you keep the processed-message table?"
level: mid
access: free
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
---

## Short answer

Kafka delivers **at-least-once**, so a consumer must give **the same result even on duplicates**: store the **`eventId`** in a dedup table with a unique key **in the same transaction** as the processing; skip it if it is already there.

```mermaid
flowchart TD
  M["Receive event + eventId"] --> T["Open DB transaction"]
  T --> I["INSERT processed_message"]
  I -->|"unique key violation"| S["Skip, commit offset"]
  I -->|"insert succeeds"| P["Run business logic"]
  P --> C["Commit DB, then offset"]
```

**3 points to say:**

1. **At-least-once** means messages can repeat; the consumer must be **idempotent**, not rely on the broker.
2. **`eventId` + a unique dedup table**, in the same transaction as the side effect; or naturally idempotent operations (**upsert**, **version**).
3. For calls to external systems, send an **idempotency key**; keep the dedup table **≥ the topic's retention**.

## 1. How do you write an idempotent consumer?

```java
@Transactional
public void handle(PaymentEvent e) {
    int inserted = jdbc.update(
        "INSERT INTO processed_message(consumer, event_id, processed_at) " +
        "VALUES (?, ?, now()) ON CONFLICT DO NOTHING", "billing", e.id());
    if (inserted == 0) return;                       // already processed
    accountRepo.credit(e.accountId(), e.amount());
}
// commit the offset after the transaction commits
```

**The dedup insert and the side effect must share one transaction.** Checking in Redis and writing the DB separately still loses or duplicates on a crash between the two.

## 2. What other approaches exist?

| Approach | Example |
|---|---|
| Naturally idempotent | `UPDATE order SET status='PAID' WHERE id=? AND status='PENDING'`; upsert by business key |
| Version | Apply only events with a higher version than the current state: blocks duplicates and reordering |
| External side effects | Pass an **idempotency key** to the receiver (payment gateway, email), or record the "intent" in an outbox |

## 3. How long do you keep the dedup table?

Duplicates come from:

- **Producer retries**: minutes.
- **Rebalances**: seconds to minutes.
- **Offset resets or replays**: up to the retention (e.g. 7 days).

Keep it **at least retention + a few days**, partitioned by day so deletes are cheap (`DROP PARTITION`). At very high volume, keep it short and rely on versions for replays.

## Follow-up questions

- **Where is `eventId` generated?** By the producer, stable across retries; never regenerated in the consumer. Include the consumer name in the dedup key so several groups can share the table.
- **Does Kafka exactly-once replace this?** No, not when the target is a DB or an external API.
- **Trap:** "Check whether it's processed, then process." Without atomicity, two concurrent consumers both see "not yet".
