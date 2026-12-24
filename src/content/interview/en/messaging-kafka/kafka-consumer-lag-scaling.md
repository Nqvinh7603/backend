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

**Lag** is the backlog of unprocessed messages: **log end offset minus committed offset**, best expressed in **seconds**. When lag grows, **diagnose before scaling**; more consumers only help when load is evenly spread.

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

## 1. How do you diagnose?

Like a supermarket queue getting longer: maybe too few counters, or maybe one counter is stuck with a customer buying a whole cart.

- Look at lag **per partition**: concentrated or even?
- Are there constant **rebalances**?
- Is the **downstream** (DB, API) slower?
- Did incoming traffic really grow, or is a **bad message** blocking?

## 2. One key is 40% of traffic?

All messages with that key land in one partition, so one consumer carries them. More consumers or partitions can't split it.

- Use a finer key, or **salt** it (add a random suffix) if strict ordering isn't needed.
- Move the big customer to its own topic.

## 3. How do you measure lag?

`kafka-consumer-groups --describe`, Burrow, the `records-lag-max` metric. Alert on a **steady upward trend**, not a fixed threshold.

## Follow-up questions

- **Autoscale on lag?** Yes (KEDA), but cap it at the partition count and downstream capacity.
- **Is zero lag good?** Not always: auto-commit with async processing can commit before processing.
- **Trap:** "Growing lag means too few consumers." Very often it's a slow downstream or skewed keys.
