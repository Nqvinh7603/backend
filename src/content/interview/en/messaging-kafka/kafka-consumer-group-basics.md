---
title: "How do Kafka consumer groups work, and when does a rebalance happen?"
level: junior
access: free
order: 230
subtopic: kafka-core
tags: [kafka, consumer-group, rebalance]
posts: [kafka-consumer-group-rebalance-va-liveness, kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-rebalance-protocols, kafka-consumer-liveness-max-poll, queue-vs-pubsub-push-pull]
---

## Short answer

Consumers **sharing a `group.id`** split the partitions: **each partition goes to one consumer** in the group at a time, so the number of active consumers is **at most the number of partitions**. A **group coordinator** on a broker tracks members. A **rebalance** happens when consumers join/leave, are considered dead (missed heartbeats or exceeded `max.poll.interval.ms`), when a topic's partition count changes, or when a subscription pattern matches a new topic.

## 1. What does the assignment look like?

```text
topic orders (6 partitions), group billing
  consumer A: p0, p1
  consumer B: p2, p3
  consumer C: p4, p5
  consumer D: (idle, standby)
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

## Summary

- Same group: partitions are split, one consumer each.
- Useful consumers ≤ partitions.
- Different groups read independently.
- One `group.id` per application.
- Rebalance: eager stops the whole group; cooperative/KIP-848 moves only what's needed.

## Follow-up questions

- **How do you reduce rebalances during deploys?** `group.instance.id` (static membership) + a large enough `session.timeout.ms`, and a cooperative assignor.
- **What do you monitor?** Rebalance count as a metric; constant rebalancing is a symptom of consumers processing too slowly.
- **Trap:** "More consumers always speed things up." The partition count is the limit.
