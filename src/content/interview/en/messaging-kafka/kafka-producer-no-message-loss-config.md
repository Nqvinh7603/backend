---
title: "acks=0/1/all, retries and the idempotent producer: how do you configure Kafka to neither lose nor duplicate messages?"
level: mid
access: pro
order: 320
subtopic: producer
tags: [kafka, producer, acks, idempotence]
posts: [kafka-vi-sao-nhanh-va-ben, kafka-dual-write-exactly-once-va-thu-tu, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-isr-high-watermark-durability, kafka-offset-commit-strategies, kafka-transactions-exactly-once]
quiz:
  question: "A producer sends a record, the broker writes it, but the ACK is lost on the network, so the producer retries. With `enable.idempotence=true`, what happens?"
  options:
    - "The record is written twice, consumers must filter it"
    - "The producer reports an error and does not resend"
    - "The broker writes the new copy and deletes the old one"
    - "The broker sees the sequence already exists, drops the duplicate and still ACKs"
  answer: 3
  why: "The idempotent producer tags each batch with a producer id + sequence number, and the broker drops duplicates on retry. It is on by default since Kafka 3.0; it stops retry duplicates, not consumer reprocessing."
  wrong:
    - "That is what happens with idempotence off. With it on, the broker recognises the sequence and does not write it again."
    - "The producer still retries as usual. The broker prevents the duplicate, not a refusal to resend."
    - "Kafka's log is append-only; the broker never deletes or replaces a written record. The retry is dropped and the first copy stays."
---

## Short answer

To avoid losing messages, the producer uses `acks=all`, the topic has 3 replicas with `min.insync.replicas=2`, and the consumer commits only after processing. Retries don't create duplicates thanks to `enable.idempotence=true`, on by default since Kafka 3.0.

```mermaid
flowchart TD
  P["Producer acks=all, idempotence"] --> B["Topic RF=3, min ISR=2"]
  B --> C["Consumer: commit after processing"]
  P -->|"ACK lost, retry"| D["Broker sees old sequence, drops duplicate"]
```

**3 points to say:**

1. Three layers: producer, topic, consumer.
2. Idempotence drops retry duplicates.
3. Bound retries by time.

## 1. Choosing `acks` to avoid losing messages

With `acks=1`, the leader ACKs once it has written the record. If it dies before a follower copies it, the broker that takes over doesn't have the record, while the producer believes it was sent. `acks=all` waits until the replicas in the ISR (those keeping up with the leader) all have it.

| `acks` | Waits for | Lost when |
|---|---|---|
| 0 | nothing | a send fails and nobody notices |
| 1 | the leader's write | the leader dies before followers copy |
| all | every replica in the ISR | every written copy is lost |

## 2. The idempotent producer drops retry duplicates

The broker wrote the batch but its ACK never arrived, so the producer has to resend. Each batch carries a producer id and a sequence number. The broker sees that this number is already written, drops the resent copy and still ACKs.

This only covers producer retries. A consumer that crashes and reads again will still process twice.

## 3. Settings for a payments topic

```properties
# producer
acks=all
enable.idempotence=true
# bound retries by time
delivery.timeout.ms=120000
# topic
min.insync.replicas=2
unclean.leader.election.enable=false
```

If a record can't be sent within 120 seconds, the producer reports an error through the callback or the `Future`. Your code has to handle it; ignore it and the message is gone without anyone knowing.

## Follow-up questions

- **What if only one replica is left in the ISR?** The producer gets `NotEnoughReplicas`. The topic stops accepting writes in exchange for durability.
- **How much slower is `acks=all`?** Usually a few ms within a region, so measure p99 on your own system.
- **Trap:** Setting `acks=all` and forgetting `min.insync.replicas`. It defaults to 1, so with only the leader left in the ISR the ACK still comes back, and losing that leader loses the data.
