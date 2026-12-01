---
title: "acks=0/1/all, retries and the idempotent producer: how do you configure Kafka to neither lose nor duplicate messages?"
level: mid
access: free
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
---

## Short answer

No message loss: **`acks=all`**, a topic with **RF=3** and **`min.insync.replicas=2`**, retries bounded by `delivery.timeout.ms`. Retries without duplicates or reordering: **`enable.idempotence=true`** (the default since Kafka 3.0).

```mermaid
sequenceDiagram
  participant P as Producer
  participant B as Broker
  P->>B: Send batch PID 7, seq 5
  B--xP: ACK lost on the network
  P->>B: Retry batch PID 7, seq 5
  B-->>P: Seq already seen, drop duplicate, ACK
```

**3 points to say:**

1. **`acks=all` + RF=3 + `min.insync.replicas=2`**, and disable **unclean leader election**.
2. **Idempotence** (default since 3.0, in-flight ≤ 5): the broker uses **producer id + sequence number** to drop duplicates.
3. Bound retries **by time**, not by count; on the consumer side **disable auto-commit, commit after processing, stay idempotent**.

## 1. How do the `acks` levels differ?

| acks | Data lost when | Latency |
|---|---|---|
| 0 | Network errors, a broker dies | Lowest |
| 1 | The leader dies before followers copy | Medium |
| all | Only if the whole ISR is lost (with `min.insync` ≥ 2) | Higher |

`acks=all` with `min.insync.replicas=1` lets the ISR shrink to just the leader: **equivalent to `acks=1`**.

## 2. A configuration for financial data?

```properties
acks=all
enable.idempotence=true
max.in.flight.requests.per.connection=5   # ≤ 5 still keeps order when idempotent
retries=2147483647
delivery.timeout.ms=120000
# topic: replication.factor=3, min.insync.replicas=2
# broker: unclean.leader.election.enable=false
```

**Don't set `retries=3` and call it safe**: one leader election can outlast three attempts. Bound it by **time** (`delivery.timeout.ms`) and handle the final failure in the callback (record it, alert, put it in an outbox).

## 3. What are the idempotent producer's limits?

Each producer has a **PID**; each batch to a partition carries an **increasing sequence**; the broker rejects batches with a sequence it has seen. Limits:

- **Only within one producer session**: a restart gets a new PID, unless you use a `transactional.id`.
- **Only per partition**.
- **No protection against the app calling `send()` twice itself**.

## Follow-up questions

- **`min.insync.replicas=2` with one replica left?** The producer gets `NotEnoughReplicas` and the write is rejected: durability over availability.
- **How much slower is `acks=all`?** Measure p99; usually a few ms within one region. Lost messages usually come from forgetting one of the three layers: producer, topic/broker, consumer.
- **Trap:** "`acks=all` writes to every replica." Only to the replicas currently in the ISR.
