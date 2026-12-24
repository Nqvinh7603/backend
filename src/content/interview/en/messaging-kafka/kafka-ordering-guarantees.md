---
title: "What ordering does Kafka guarantee, and how do you make an order's events get processed in order end to end?"
level: mid
access: pro
order: 440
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
  wrong:
    - "Speed is not the issue. More consumers reading partitions in parallel make one order's events drift even more."
    - "`acks=all` is about durability. Kafka has no topic-wide order, only order within a partition."
    - "`linger.ms` is only the wait to fill a batch. Sent sooner, the events still scatter across partitions."
---

## Short answer

Kafka **only keeps order within a partition**. For an order's events to stay in sequence: use **`orderId` as the key**, enable the **idempotent producer**, and have the consumer **never process same-key records in parallel**.

```mermaid
flowchart TD
  P["Producer, key = orderId"] --> K["Same partition"]
  K --> C["Consumer: parallel by key"]
  C --> D["Target checks version"]
```

**3 points to say:**

1. Order exists only within a partition.
2. The key is the entity that needs order.
3. A version at the target is the last guard.

## 1. Where does ordering break?

Like sending three letters to one person through three different post offices: the later one may arrive first. Send them through one office and they arrive in order.

- **Producer**: without a key, `Created`, `Paid`, `Shipped` scatter across partitions.
- **Retries**: without idempotence, a resent batch can land after a newer one.
- **Consumer**: parallel processing in a thread pool reorders records.

## 2. Parallel yet ordered per key?

- Route work by **key hash** into internal queues: same key, same thread.
- Or use a library (Confluent Parallel Consumer, key-ordered mode).

## 3. Where is the last line of defense?

The target stores a **version**: drop events whose version is less than or equal to the stored one. Retry topics, replays or infrastructure glitches may reorder, and data still stays correct.

## Follow-up questions

- **Is there global ordering?** Only with a single-partition topic, losing parallelism; rarely truly needed.
- **Do retry topics break ordering?** Yes: a failed record takes a detour while later same-key records continue.
- **Trap:** "A Kafka topic is ordered." Only each partition is.
