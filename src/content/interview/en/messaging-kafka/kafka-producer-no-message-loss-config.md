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

No message loss takes three layers: producer **`acks=all`**, topic **RF=3 + `min.insync.replicas=2`**, consumer **commits only after processing**. Retries don't duplicate thanks to **`enable.idempotence=true`** (default since Kafka 3.0).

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

## 1. How do the `acks` levels differ?

Like registered mail: `acks=0` drops it in a mailbox and leaves, `acks=1` means the post office took it, `acks=all` means the office made its backup copies before signing.

| `acks` | Waits for | Risk |
|---|---|---|
| 0 | nothing | lost any time |
| 1 | the leader's write | leader dies before followers copy |
| all | every in-sync replica | safest |

## 2. How does the idempotent producer prevent duplicates?

The broker wrote the batch but the ACK was lost, so the producer resends. Each batch carries a **producer id + sequence number**; seeing a known sequence, the broker **drops the duplicate and still ACKs**.

It only prevents duplicates from producer retries, not consumers reprocessing.

## 3. Config for financial data?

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

## Follow-up questions

- **Only one replica left?** The producer gets `NotEnoughReplicas`: durability over availability.
- **How much slower is `acks=all`?** Usually a few ms within a region; measure p99.
- **Trap:** "`acks=all` writes to all replicas." Only to replicas currently in the ISR.
