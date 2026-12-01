---
title: "How do Kafka consumer groups work, and when does a rebalance happen?"
level: junior
access: free
order: 230
subtopic: kafka-core
tags: [kafka, consumer-group, rebalance]
posts: [kafka-consumer-group-rebalance-va-liveness, kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-rebalance-protocols, kafka-consumer-liveness-max-poll, queue-vs-pubsub-push-pull]
quiz:
  question: "A topic has 6 partitions and a group runs 8 consumers with the same `group.id`. What happens?"
  options:
    - "The 8 consumers split evenly, each getting 3/4 of a partition"
    - "6 consumers get one partition each, 2 consumers sit idle"
    - "Each consumer reads all 6 partitions, so each message goes to 8 places"
    - "Kafka creates 2 extra partitions to match the consumer count"
  answer: 1
  why: "Within a group each partition goes to only one consumer, so useful consumers max out at the partition count. One message reaching many places is what happens across different groups."
---

## Short answer

Consumers with **the same `group.id`** split the partitions: **each partition goes to one consumer** in the group, so useful consumers are **≤ the partition count**. A **rebalance** happens when members join/leave, are considered dead, or the partition count/subscription changes.

```mermaid
flowchart TD
  T["Topic: 4 partitions"] --> G["Group A: 2 consumers"]
  T --> H["Group B: 1 consumer"]
  G --> A1["C1 reads P0, P1"]
  G --> A2["C2 reads P2, P3"]
  H --> B1["C3 reads P0–P3"]
```

**3 points to say:**

1. Within a group, **one consumer per partition**; consumers beyond the partition count **sit idle**.
2. **Different groups read independently**, each with its own offsets; one **`group.id`** per application.
3. **Rebalance** on join/leave, lost heartbeat, exceeding `max.poll.interval.ms`, or a partition count change; **eager** stops the whole group, **cooperative/KIP-848** moves only what is needed.

## 1. What does the assignment look like?

```text
topic orders (6 partitions), group billing
  consumer A: p0, p1
  consumer B: p2, p3
  consumer C: p4
  consumer D: p5
```

- **Two consumers in one group never read the same partition**: that's how Kafka keeps per-partition order.
- **Different groups read independently**, each with its own offsets.
- **A 7th consumer** with 6 partitions sits idle: going beyond the partition count adds no throughput.

## 2. What if two services share a `group.id`?

**A common bug.** If an email service and an analytics service share a group, **each message reaches only one of them**: each loses about half the data. Even subscribing to different topics in one group, a rebalance on one side still stalls the other.

Convention: **one logical application = its own `group.id`**.

## 3. What does a rebalance cost?

| Protocol | Behaviour |
|---|---|
| Eager (old) | Every consumer drops all partitions, stops, and gets a new assignment: "stop-the-world" for seconds to tens of seconds |
| Cooperative / KIP-848 | Only the necessary partitions move |

A rebalance is also when **duplicates happen easily** if offsets weren't committed.

## Follow-up questions

- **How do you reduce rebalances during deploys?** `group.instance.id` (static membership) + a large enough `session.timeout.ms`, and a cooperative assignor.
- **What do you monitor?** Rebalance count as a metric; constant rebalancing is a symptom of consumers processing too slowly.
- **Trap:** "More consumers always speed things up." The partition count is the limit.
