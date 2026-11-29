---
title: "acks=0/1/all, retries and the idempotent producer: how do you configure Kafka to neither lose nor duplicate messages?"
level: mid
access: free
order: 320
subtopic: producer
tags: [kafka, producer, acks, idempotence]
posts: [kafka-vi-sao-nhanh-va-ben, kafka-dual-write-exactly-once-va-thu-tu, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-isr-high-watermark-durability, kafka-offset-commit-strategies, kafka-transactions-exactly-once]
---

## Short answer

`acks=0` **waits for nothing**, `acks=1` waits for **the leader** to write, `acks=all` waits for **every ISR replica**. To lose no messages: **`acks=all`**, a topic with **`replication.factor=3`** and **`min.insync.replicas=2`**, retries left at the default (effectively infinite) and bounded by `delivery.timeout.ms`. To keep retries from duplicating or reordering: **`enable.idempotence=true`** (the default since Kafka 3.0); the broker uses the producer id and sequence numbers to drop duplicates.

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

## Summary

- `acks=all` + RF=3 + `min.insync.replicas=2`.
- Idempotence on (default since 3.0), in-flight ≤ 5.
- Bound retries by time, not count.
- Disable unclean leader election.
- Consumers: auto-commit off, commit after processing, idempotent.

## Follow-up questions

- **`min.insync.replicas=2` with one replica left?** The producer gets `NotEnoughReplicas` and the write is rejected: durability over availability.
- **How much slower is `acks=all`?** Measure p99; usually a few ms within one region. Lost messages usually come from forgetting one of the three layers: producer, topic/broker, consumer.
- **Trap:** "`acks=all` writes to every replica." Only to the replicas currently in the ISR.
