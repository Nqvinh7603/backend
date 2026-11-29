---
title: "How does Kafka choose a record's partition, and what goes wrong when you change a live topic's partition count?"
level: junior
access: pro
order: 220
subtopic: kafka-core
tags: [kafka, partitioning, message-key]
posts: [kafka-producer-ben-trong, kafka-vi-sao-nhanh-va-ben, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-topic-partition-offset, kafka-ordering-guarantees, kafka-partition-count-sizing]
---

## Short answer

A record **with a key** goes to partition **`murmur2(key) % partition count`**: the same key always lands in the same partition and **keeps its order**. A record **without a key** uses the **sticky partitioner** (since Kafka 2.4; improved to uniform sticky in 3.3+): it fills one partition until the batch is full, then switches, giving bigger batches. The partition count **can grow but not shrink**, and **growing it remaps keys**, breaking per-key order during the transition.

## 1. What does adding partitions cause?

From 6 to 8: `hash % 6` differs from `hash % 8`, so new events for `order-42` may **go to a different partition** than old ones.

- Two consumers may process the old and new events of **the same order in parallel**, out of order.
- **Compacted topics**: old and new values of one key live in two partitions, so compaction no longer keeps "the latest" properly.

## 2. How do you grow it more safely?

- **Stop producers**, let consumers drain, then add partitions.
- Or **create a new topic** with more partitions and migrate gradually (dual write or mirror), letting consumers finish the old topic first.

**Shrinking** isn't supported (it would mean merging logs and breaking offsets): create a new topic and migrate.

## 3. What if one key is too hot?

One merchant at 40% of traffic: add a **suffix** (`merchant-7#0..3`) to spread it over several partitions. The cost is **losing global order for that key**; only do it if the business accepts order per smaller unit (per order instead of per merchant).

## Summary

- With a key: `murmur2(key) % N`, same key, same partition.
- Without a key: sticky partitioner, no ordering.
- Adding partitions remaps keys.
- No shrinking; create a new topic instead.
- Hot keys: salt the key, accepting narrower ordering.

## Follow-up questions

- **How do you pick the key?** By the unit that needs ordering (`orderId`, `accountId`), not a low-cardinality field (`country`) that skews load.
- **Do null keys keep order?** No. Choose generous partition counts up front to avoid growing later.
- **Trap:** "Adding partitions is safe and changes nothing." It remaps keys to partitions.
