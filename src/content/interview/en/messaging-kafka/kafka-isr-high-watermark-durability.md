---
title: "What are the ISR, high watermark and unclean leader election, and why is Kafka durable without fsync before ACK?"
level: senior
access: max
order: 330
subtopic: producer
tier: extended
tags: [kafka, isr, durability, replication]
posts: [kafka-vi-sao-nhanh-va-ben, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-producer-no-message-loss-config, why-kafka-is-fast, kafka-partition-count-sizing]
quiz:
  question: "A topic has RF=3, `min.insync.replicas=2`, and the producer uses `acks=all`. Both followers drop out of the ISR, leaving only the leader. What happens to new writes?"
  options:
    - "They succeed, the leader writes and replicas catch up later"
    - "They are rejected with a `NotEnoughReplicas` error"
    - "They succeed but consumers can never read them"
    - "Kafka enables unclean election to get more replicas"
  answer: 1
  why: "With `acks=all` the leader only accepts writes while the ISR has at least `min.insync.replicas` members; with 1 left the producer gets `NotEnoughReplicas`. That trades availability for durability."
  wrong:
    - "That is how `acks=1` behaves. With `acks=all` the leader requires `min.insync.replicas` in the ISR before accepting a write."
    - "The write is rejected up front, so no record is written and left hanging."
    - "Unclean election is a setting for picking a leader outside the ISR when the leader dies. It does not turn itself on or add replicas."
---

## Short answer

The **ISR** is the set of replicas **keeping up with the leader**; the **high watermark** is the offset **every ISR replica has**, and consumers read only up to it. Kafka is **durable through copies**, not through flushing each message to disk.

```mermaid
flowchart TB
  P["Producer acks=all"] -->|"write offset 42"| L
  subgraph B["Partition orders-0, RF=3"]
    L["Broker 1 leader: up to 42"]
    F1["Broker 2 ISR: up to 42"]
    F2["Broker 3 ISR: up to 40"]
  end
  L -->|"replicate"| F1
  L -->|"replicate"| F2
  B -->|"HW = 40"| C["Consumer reads up to 40"]
  L -.->|"ack once all ISR have 42"| P
```

**3 points to say:**

1. Consumers read only up to the high watermark.
2. `acks=all`, RF=3, `min.insync.replicas=2`.
3. Unclean election can lose data.

## 1. Why doesn't Kafka fsync each message?

Like copying an important document to three different machines: one dies and two copies remain, no need to print after every line.

It writes to the OS **page cache** and replicates to other brokers. Lose one machine and the copies elsewhere survive.

## 2. How do ISR and `min.insync.replicas` work?

- A replica that can't fetch within `replica.lag.time.max.ms` (30 s) drops out of the ISR.
- With `acks=all`, the leader accepts writes only while the ISR has **at least `min.insync.replicas`**.
- RF=3, min ISR=2, only the leader left: writes fail with `NotEnoughReplicas`. That chooses durability over availability.

## 3. What does the high watermark protect?

Consumers can't read messages that too few replicas hold. If the leader dies, the new leader (from the ISR) surely has everything consumers saw.

**Unclean leader election** lets an out-of-ISR replica lead: more available, but **acknowledged messages are lost**.

## Follow-up questions

- **What do you monitor?** `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`; spread replicas across racks (`broker.rack`).
- **Why do replicas drop out of the ISR?** Slow disks, GC, flaky networks.
- **Trap:** "RF=3 survives losing 2 brokers and still writes." With `min.insync.replicas=2` it survives losing 1.
