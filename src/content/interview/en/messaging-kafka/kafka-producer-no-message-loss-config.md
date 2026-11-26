---
title: "acks=0/1/all, retries and the idempotent producer: how do you configure Kafka to neither lose nor duplicate messages?"
level: mid
access: free
order: 110
tags: [kafka, producer, acks, idempotence]
posts: [kafka-vi-sao-nhanh-va-ben, kafka-dual-write-exactly-once-va-thu-tu, cau-hinh-kafka-theo-muc-tieu]
related: [kafka-isr-high-watermark-durability, kafka-offset-commit-strategies, kafka-transactions-exactly-once]
---

## Short answer

`acks=0` waits for nothing, `acks=1` waits for the leader to write, `acks=all` waits for every replica in the ISR. To avoid loss: `acks=all`, a topic with `replication.factor=3` and `min.insync.replicas=2`, leave retries at the default (effectively infinite) and bound them with `delivery.timeout.ms`. To keep retries from duplicating or reordering: `enable.idempotence=true` (the default since Kafka 3.0); the broker uses a producer id and sequence numbers to drop duplicates.

## Deep dive

### acks

| acks | Loses data when | Latency |
|---|---|---|
| 0 | Network error, broker dies | Lowest |
| 1 | Leader dies before followers copy | Medium |
| all | Only if the whole ISR is lost (with min.insync ≥ 2) | Higher |

`acks=all` with `min.insync.replicas=1` lets the ISR shrink to just the leader, which is effectively `acks=1`.

### Config for financial data

```properties
acks=all
enable.idempotence=true
max.in.flight.requests.per.connection=5   # ≤5 still keeps order when idempotent
retries=2147483647
delivery.timeout.ms=120000
# topic: replication.factor=3, min.insync.replicas=2
# broker: unclean.leader.election.enable=false
```

Do not set `retries=3` and call it safe: a leader election can outlast three attempts. Bound by time (`delivery.timeout.ms`) and handle the final failure in the callback (record it, alert, route to an outbox).

### Idempotent producer and its limits

Each producer gets a PID; each batch to a partition carries an increasing sequence; the broker rejects sequences it has already seen. Limits: only within one producer session (a restart gets a new PID unless you use `transactional.id`), only per partition, and it cannot stop duplicates caused by the application calling `send()` twice.

The consumer side must also be right: disable auto-commit, commit after processing, make consumers idempotent.

## Tips & follow-ups

- Cover all three layers: producer, topic/broker, consumer. Message loss usually comes from the forgotten one.
- Follow-up: what happens with `min.insync.replicas=2` and only one replica left? The producer gets `NotEnoughReplicas` and writes are rejected: durability over availability.
- Senior point: measure p99 latency when moving to `acks=all`; within one region it usually adds only a few ms.
- **Common misconception:** `acks=all` means written to all replicas. It means all replicas currently in the ISR.
