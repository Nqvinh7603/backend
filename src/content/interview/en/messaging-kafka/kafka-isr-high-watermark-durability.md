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

The ISR is the set of replicas keeping up with the leader. The high watermark is the offset every ISR replica has. Kafka is durable because several brokers hold the data, so it doesn't need to fsync each message.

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

## 1. The high watermark waits for the slowest ISR replica

The leader has written up to offset 42, broker 2 is at 42 as well, and broker 3 has only copied up to 40. The high watermark stays at 40, so consumers can't see 41 and 42 yet, and a producer using `acks=all` hasn't received its ACK.

If broker 3 stays behind for longer than `replica.lag.time.max.ms` (30 s), it is dropped from the ISR. The two remaining brokers both have 42, so the high watermark moves up. If the leader dies now, a new leader from the ISR still has everything consumers have read.

## 2. The ACK relies on copies on several brokers

Each broker writes the message to the page cache and the operating system flushes it to disk later. If one machine loses power, other brokers still have a copy. If every replica loses power together, data is still lost, so spread them across racks with `broker.rack`.

## 3. `min.insync.replicas` rejects writes when copies are missing

With RF=3 and `min.insync.replicas=2`, you can lose one broker and keep writing. Once only the leader is left in the ISR, producers using `acks=all` get `NotEnoughReplicas`. The topic stops accepting those writes rather than acknowledge a message that has a single copy.

## 4. Unclean leader election loses acknowledged messages

With `unclean.leader.election.enable` on, a replica outside the ISR may become leader when nobody in the ISR is left. The partition is back sooner, but messages that replica hadn't copied are lost. Keep it off for orders and payments.

## Follow-up questions

- **Which metrics do you watch?** `UnderReplicatedPartitions` and `UnderMinIsrPartitionCount`.
- **Why do replicas drop out of the ISR?** Usually slow disks, long GC pauses or a flaky network.
- **Trap:** RF=3 doesn't mean you can lose two brokers and keep writing. With the settings above, losing the second one gets writes rejected.
