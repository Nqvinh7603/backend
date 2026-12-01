---
title: "How does Kafka choose a record's partition, and what goes wrong when you change a live topic's partition count?"
level: junior
access: pro
order: 220
subtopic: kafka-core
tags: [kafka, partitioning, message-key]
posts: [kafka-producer-ben-trong, kafka-vi-sao-nhanh-va-ben, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-topic-partition-offset, kafka-ordering-guarantees, kafka-partition-count-sizing]
quiz:
  question: "A topic has 6 partitions keyed by `orderId`, and per-order ordering works. The team grows it to 12 partitions. What is the effect?"
  options:
    - "None, Kafka moves old data to match the new mapping"
    - "Keys keep their old partition since Kafka remembers each key's mapping"
    - "Many keys move to another partition, so ordering can break during the switch"
    - "It cannot be done, the partition count is fixed at creation"
  answer: 2
  why: "Partition = `murmur2(key) % N`, so changing N changes the mapping, and old data is not moved. The partition count can grow but never shrink."
---

## Short answer

A record **with a key** goes to partition **`murmur2(key) % N`**: same key, same partition, so **order is kept**. A record **without a key** uses the **sticky partitioner**, filling a batch before switching. The partition count **can only grow**, and growing it **moves keys to other partitions**.

```mermaid
flowchart TD
  R["Record"] --> K{"Has a key?"}
  K -->|"Yes"| H["murmur2 of key mod N"]
  H --> P["Same key, same partition"]
  K -->|"No"| S["Sticky: fill batch, switch"]
  P -->|"N grows"| X["Key moves partition"]
```

**3 points to say:**

1. With a key: **`murmur2(key) % N`**, same key same partition, **order kept per key**.
2. Without a key: the **sticky partitioner** (Kafka 2.4+, uniform sticky since 3.3) gives bigger batches, **no ordering**.
3. **Adding partitions remaps keys** and breaks ordering during the transition; you **can't shrink**, so create a new topic instead.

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

## Follow-up questions

- **How do you pick the key?** By the unit that needs ordering (`orderId`, `accountId`), not a low-cardinality field (`country`) that skews load.
- **Do null keys keep order?** No. Choose generous partition counts up front to avoid growing later.
- **Trap:** "Adding partitions is safe and changes nothing." It remaps keys to partitions.
