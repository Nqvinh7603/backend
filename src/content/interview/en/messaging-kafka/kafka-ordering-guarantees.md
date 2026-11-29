---
title: "What ordering does Kafka guarantee, and how do you make an order's events get processed in order end to end?"
level: mid
access: pro
order: 430
subtopic: consumer
tags: [kafka, ordering]
posts: [kafka-dual-write-exactly-once-va-thu-tu, kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-producer-no-message-loss-config, kafka-poison-pill-retry-dlq]
---

## Short answer

Kafka **only guarantees order within a partition**; there's no global order across a topic. To keep an order's events in sequence: use **`orderId` as the key** so they share a partition, keep order on producer retries (**idempotent producer**), and keep order while consuming (**no parallel processing of records with the same key**, no retry that skips ahead).

## 1. Where can ordering break?

| Stage | What breaks it | How to keep it |
|---|---|---|
| Source | Two instances emit events for one order, clock skew | One source of truth (outbox in commit order), increasing versions |
| Producer | Retries with several in-flight requests write a later batch first | `enable.idempotence=true` (keeps order with in-flight ≤ 5) |
| Partition | Different keys, adding partitions | Key = `orderId`, fixed partition count |
| Consumer | Parallel thread pools, retries via another topic | Parallelize by key, block retries per key |
| Target | Async DB writes reordering | Check the version on write |

## 2. How do you parallelize but keep per-key order?

- **Confluent Parallel Consumer** with ordering = KEY.
- Or **hash keys into N single-threaded queues**: each key always uses one queue.

## 3. Where's the last line of defence?

**At the target.** Each event carries a `version` or `sequence`; the consumer drops events with a version less than or equal to the current state:

```sql
UPDATE orders SET status = :s, version = :v WHERE id = :id AND version < :v;
-- 0 rows: an old or duplicate event, skip
```

For a state machine (CREATED → PAID → SHIPPED): reject invalid transitions and **park the event to wait**.

## 4. Is there global ordering?

Only with **a single partition**, which **can't scale**. The business rarely needs it.

## Summary

- Order exists only within a partition.
- Key = the entity that needs ordering.
- An idempotent producer keeps order on retries.
- Consumers parallelize by key, not by record.
- Versions at the target are the last defence.

## Follow-up questions

- **Ordering per what unit?** Usually per entity, not system-wide.
- **Does a retry topic break ordering?** Yes: the failed record takes a detour while later records of the same key move on. Design consumers to tolerate reordering rather than trusting the infrastructure absolutely.
- **Trap:** "A Kafka topic is ordered." Only each partition is.
