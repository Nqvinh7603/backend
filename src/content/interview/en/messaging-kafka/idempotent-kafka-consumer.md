---
title: "How do you design an idempotent Kafka consumer, and how long should you keep the processed-message table?"
level: mid
access: free
order: 510
subtopic: reliable-processing
tags: [idempotency, kafka, consumer]
posts: [idempotency-kafka-va-ipn-thanh-toan]
related: [messaging-delivery-semantics, kafka-dual-write-outbox, payment-ipn-vs-return-url]
---

## Short answer

Kafka delivers **at-least-once**, so a consumer must produce **the same result even if it gets a message several times**. The common approach: each event carries **a unique `eventId`**; **in the same DB transaction** as the processing, insert the `eventId` into a `processed_message` table with a unique key, and skip on a unique violation. You can also rely on naturally idempotent operations (upserts, versioned state changes).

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

## Summary

- At-least-once means consumers must be idempotent.
- `eventId` + a unique dedup table, in the same transaction as the side effect.
- Or naturally idempotent operations, or versions.
- External side effects: idempotency keys.
- Keep dedup records ≥ the topic retention.

## Follow-up questions

- **Where is `eventId` generated?** By the producer, stable across retries; never regenerated in the consumer. Include the consumer name in the dedup key so several groups can share the table.
- **Does Kafka exactly-once replace this?** No, not when the target is a DB or an external API.
- **Trap:** "Check whether it's processed, then process." Without atomicity, two concurrent consumers both see "not yet".
