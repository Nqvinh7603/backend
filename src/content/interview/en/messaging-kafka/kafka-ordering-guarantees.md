---
title: "What ordering does Kafka guarantee, and how do you make an order's events get processed in order end to end?"
level: mid
access: pro
order: 430
subtopic: consumer
tags: [kafka, ordering]
posts: [kafka-dual-write-exactly-once-va-thu-tu, kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-producer-no-message-loss-config, kafka-poison-pill-retry-dlq]
quiz:
  question: "Events `Created`, `Paid`, `Shipped` of one order must stay in order. The producer sends them without a key to a 10-partition topic. What is the core fix?"
  options:
    - "Use `orderId` as the key so all of an order's events go to one partition"
    - "Add consumers so processing keeps up before events drift"
    - "Turn on `acks=all` so Kafka keeps order across the whole topic"
    - "Set `linger.ms` to 0 so sends go out immediately in order"
  answer: 0
  why: "Kafka only keeps order within one partition; without a key one order's events spread across partitions. `acks=all` is about durability, and Kafka has no topic-wide order."
---

## Short answer

Kafka **only keeps order within one partition**. To keep one order's events in order end to end: **`orderId` as the key**, an **idempotent producer** for retries, and a consumer that **never parallelizes records with the same key**.

```mermaid
flowchart TD
  P["Producer, key = orderId"] -->|"idempotent producer"| T["Same partition, in order"]
  T --> C["Consumer parallel by key"]
  C -->|"retries never skip ahead"| D["Target checks version"]
```

**3 points to say:**

1. Order **exists only within a partition**; key = **the entity that needs order** (`orderId`).
2. An **idempotent producer** keeps order on retry; the consumer goes **parallel by key, not by record**.
3. A **version at the target** is the last line of defense: drop events whose version is less than or equal to what is stored.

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

## Follow-up questions

- **Ordering per what unit?** Usually per entity, not system-wide.
- **Does a retry topic break ordering?** Yes: the failed record takes a detour while later records of the same key move on. Design consumers to tolerate reordering rather than trusting the infrastructure absolutely.
- **Trap:** "A Kafka topic is ordered." Only each partition is.
