---
title: "What ordering does Kafka guarantee, and how do you make an order's events get processed in order end to end?"
level: mid
access: pro
order: 140
tags: [kafka, ordering]
posts: [kafka-dual-write-exactly-once-va-thu-tu, kafka-vi-sao-nhanh-va-ben]
related: [kafka-message-key-partitioning, kafka-producer-no-message-loss-config, kafka-poison-pill-retry-dlq]
---

## Short answer

Kafka only guarantees order within a partition; there is no global order across a topic. To keep an order's events in sequence, use `orderId` as the key so they land in the same partition, keep order through producer retries (idempotent producer), and keep order while consuming (no parallel processing of records with the same key, no retries that skip ahead).

## Deep dive

Ordering can break at every hop:

| Hop | What breaks it | How to keep it |
|---|---|---|
| Source | Two instances emitting for one order, clock skew | One source of truth (outbox in commit order), increasing versions |
| Producer | Retries with several in-flight requests letting a later batch land first | `enable.idempotence=true` (keeps order with in-flight ≤ 5) |
| Partition | Different keys, adding partitions | Key = `orderId`, fixed partition count |
| Consumer | Thread pools in parallel, retries moving a record to another topic | Parallelism per key (one lane per key), retries that block per key |
| Sink | Async DB writes reordering | Version check on write |

On the consumer side, to add parallelism while keeping per-key order, use something like Confluent Parallel Consumer (ordering = KEY) or hash keys into N single-threaded queues yourself.

The last line of defence is at the sink: each event carries a `version` or `sequence`, and the consumer ignores events whose version is less than or equal to the current state (`UPDATE ... WHERE version < :v`). That also handles duplicates. With a state machine (CREATED → PAID → SHIPPED) you can reject invalid transitions and park the event to retry later.

Global order only exists with a single-partition topic, which does not scale; the business rarely truly needs it.

## Tips & follow-ups

- Ask back: ordering per what unit? Usually per entity, not system-wide.
- Follow-up: do retry topics break ordering? Yes: the failed record takes a detour while later records for the same key move on.
- Senior point: design consumers that tolerate reordering (versions, idempotency) instead of trusting infrastructure absolutely.
- **Common misconception:** a Kafka topic is ordered. Only each partition is.
