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

Kafka only keeps order within a partition. To keep one order's events in sequence, use `orderId` as the key, enable the idempotent producer, and don't let the consumer process records with the same key in parallel.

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

## 1. The log prints `Shipped` before `Paid`

Work back from the consumer to the producer and there are three places that can swap them:

1. The consumer hands records to a thread pool. `Paid` gets a slow thread and `Shipped` finishes first.
2. The producer has idempotence off and several batches in flight. The first one fails, and its resend lands behind the second.
3. The records have no key. The three events sit in three partitions, and whichever consumer is faster finishes first.

Fix the third one first by sending with `orderId` as the key. Once events are scattered across partitions, they are hard to put back in order later. `acks=all` or more consumers won't help, because Kafka has no topic-wide order.

## 2. Many threads are fine if one order stays on one thread

Create a few queues inside the consumer, one thread each, and pick the queue by the hash of `orderId`. Different orders run in parallel, while one order's events always line up behind each other. If you'd rather not write the offset handling for this yourself, use Confluent Parallel Consumer in key-ordered mode.

Even so, a retry topic or a replay can deliver an old event late. So give each event an increasing version and let the SQL that saves the result check it:

```sql
UPDATE orders SET status = 'PAID', version = 2
WHERE id = 7 AND version < 2;
```

If the order is already at version 3 (`Shipped`), this updates 0 rows and the status doesn't go backwards.

## Follow-up questions

- **Is there global ordering?** Only with a single-partition topic, which gives up parallelism. It is rarely needed.
- **Do retry topics break ordering?** Yes. The failed record takes a detour while later records with the same key go ahead.
- **Trap:** Saying the whole topic is ordered. It looks true when you test with one partition, then events drift in production with many.
