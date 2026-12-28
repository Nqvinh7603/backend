---
title: "What is consumer lag, how do you measure it, and should you add consumers as soon as lag grows?"
level: mid
access: pro
order: 450
subtopic: consumer
tags: [kafka, consumer-lag, monitoring]
posts: [kafka-so-partition-lag-va-tac-vu-dai, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-partition-count-sizing, kafka-consumer-liveness-max-poll, kafka-message-key-partitioning]
quiz:
  question: "Lag keeps growing. The topic has 12 partitions, 12 consumers are running, and almost all lag sits on one partition. What should you do first?"
  options:
    - "Add 12 consumers to double processing speed"
    - "Grow to 24 partitions, then add consumers"
    - "Treat it as a hot partition: check key spread, change the key or salt it"
    - "Raise `max.poll.records` so each poll pulls more"
  answer: 2
  why: "Consumers already equal partitions and lag is concentrated in one place, so more consumers or partitions cannot split one hot key's load. Diagnose the distribution first, then fix the key."
  wrong:
    - "There are already 12 consumers for 12 partitions. Twelve more would get no partition at all."
    - "All records of one key still land in one partition. More partitions cannot split a hot key, and they change the key mapping."
    - "Pulling more records per poll does not make processing faster, and it makes exceeding `max.poll.interval.ms` more likely."
---

## Short answer

Lag is the number of messages still waiting: log end offset minus committed offset, best expressed in seconds. When it grows, first see which partitions it sits on. More consumers only help when load is even and there are partitions to hand out.

```mermaid
flowchart TB
  subgraph T["Topic orders"]
    P0["P0: log end 1,000"]
    P1["P1: log end 9,000"]
  end
  P0 -->|"commit 990, lag 10"| C1["Consumer 1"]
  P1 -->|"commit 2,000, lag 7,000"| C2["Consumer 2: hot key"]
  C3["Consumer 3: extra, idle"]
  C1 --> DB["Downstream DB"]
  C2 --> DB
```

**3 points to say:**

1. Express lag as time.
2. Diagnose before scaling.
3. Hot partition: fix the key.

## 1. Measure consumer lag per partition

`kafka-consumer-groups --describe` prints the lag of each partition. For P1 in the diagram the log ends at 9,000 and the group has committed up to 2,000, so 7,000 messages are waiting. A consumer handling 100 messages a second needs 70 seconds to clear them, not counting new arrivals.

For ongoing monitoring use the consumer metric `records-lag-max`, or Burrow. Alert when lag keeps rising for several minutes rather than on a fixed threshold.

## 2. Find the cause of lag before adding consumers

If lag rises evenly on every partition, check whether the DB or API behind has slowed down and whether the group keeps rebalancing. If the downstream is healthy and traffic really grew, add consumers, up to the partition count.

If only one partition lags, there are two suspects: a bad message being retried forever, or one very busy key.

## 3. Fix a hot partition

Say one customer sends 40% of the messages. With `customerId` as the key, all of that 40% goes to one partition. More partitions won't split it, since the same key still goes to the same place.

If you only need order within each order, switch the key to `orderId`. Another way is to salt the key, adding a suffix that spreads it over a few partitions, at the price of losing that customer's ordering. A really large customer can have its own topic.

## Follow-up questions

- **Autoscale on lag?** Yes, KEDA does it. Cap it at the partition count and stay within what the DB behind can take.
- **Is zero lag good?** Not always. If work is handed to another thread while auto-commit is on, the offset can get ahead of the processing.
- **Trap:** Adding consumers while the DB is slow sends it more queries, slows it further and makes the lag grow faster.
