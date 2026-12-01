---
title: "What are the ISR, high watermark and unclean leader election, and why is Kafka durable without fsync before ACK?"
level: senior
access: pro
order: 330
subtopic: producer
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
---

## Short answer

The **ISR** is the set of replicas **keeping up with the leader** (within `replica.lag.time.max.ms`, default 30 seconds); the **high watermark** is the offset **every ISR replica has**, and consumers read only up to it. Kafka is **durable through replication, not fsync**.

```mermaid
flowchart TD
  P["Producer acks=all"] --> L["Leader has offsets 0–9"]
  L --> F1["Follower 1 has 0–9"]
  L --> F2["Follower 2 has 0–7"]
  F1 --> HW["HW = 8: read up to 7"]
  F2 --> HW
```

**3 points to say:**

1. **ISR** = replicas keeping up with the leader; **HW** = the offset all ISR replicas have, consumers read only up to the HW.
2. Durability comes from **several copies in page cache**, not fsync: **`acks=all` + RF=3 + `min.insync.replicas=2`**.
3. **Unclean leader election** lets an out-of-ISR replica lead: **more available, but loses acknowledged messages**.

## 1. Why doesn't Kafka fsync every message?

- Kafka lets **the OS flush the page cache** (by default it doesn't force `flush.messages`).
- **A broker crash** (the process dies) doesn't lose the page cache; only **a machine losing power** does.
- With RF=3 spread over 3 racks/AZs, losing an acknowledged message needs **simultaneous power loss in several zones** before the flush.

Kafka 4.0 runs KRaft; recovery uses **leader epochs** to truncate old replicas' logs to match the new leader, avoiding divergence after failover.

## 2. What does the high watermark protect?

```text
leader:   0 1 2 3 4 5     LEO=6
follower: 0 1 2 3         LEO=4
HW = 4 → consumers read up to offset 3
```

If consumers could read unreplicated data and the leader then died, with the new leader lacking those offsets, consumers would see **data "vanish"**. The HW prevents that.

## 3. How do durability and availability conflict?

| Setting | Durability | Availability |
|---|---|---|
| `min.insync.replicas=2`, RF=3 | Lose 1 broker with no data loss | Lose 2 and writes are rejected |
| `unclean.leader.election.enable=true` | May lose acknowledged messages | The partition comes back at once |
| `acks=1` | Lost if the leader dies | Writes need only the leader |

Unclean election only suits **data you can afford to lose** (logs, metrics). For payments keep it `false` and accept the partition being offline until an ISR replica returns.

## Follow-up questions

- **When does a replica drop out of the ISR?** When it can't fetch within `replica.lag.time.max.ms`: slow disks, GC, network.
- **What do you monitor?** `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`; set rack awareness (`broker.rack`).
- **Trap:** "RF=3 tolerates losing 2 brokers and still writes." With `min.insync.replicas=2` it tolerates losing only 1.
