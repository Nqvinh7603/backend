---
title: "What do at-most-once, at-least-once and exactly-once mean?"
level: junior
access: free
order: 30
tags: [delivery-semantics, reliability]
posts: [message-broker-va-cach-chon]
related: [kafka-offset-commit-strategies, idempotent-kafka-consumer, kafka-transactions-exactly-once]
---

## Short answer

At-most-once: a message is processed at most once and may be lost (commit first, process after). At-least-once: nothing is lost but processing may repeat (process first, commit after). Exactly-once: the end effect is as if each message was processed exactly once. In practice, default to at-least-once with idempotent consumers; that is how you get "effectively exactly-once".

## Deep dive

The crux is the order of "process" and "record that it was processed" (offset commit / ack):

| Semantics | Order | Crash in between |
|---|---|---|
| At-most-once | commit → process | Committed but not processed: lost |
| At-least-once | process → commit | Processed but not committed: reprocessed |
| Exactly-once | process + commit atomically | Both succeed or neither |

Producers have the same story: send without retry (may lose), retry on timeout (may duplicate because the broker wrote it but the ACK was lost), or use an idempotent producer so the broker drops duplicates.

True exactly-once is only possible when state and offsets live in one transactional system: Kafka transactions for Kafka → Kafka flows (Kafka Streams `processing.guarantee=exactly_once_v2`), or storing offsets in the same DB transaction as your data. When the side effect is sending an email or calling an external payment API, no broker can guarantee exactly-once; you need an idempotency key on the receiving side.

Choose by business need: metrics/logs can live with at-most-once; orders and payments need at-least-once + idempotency.

## Tips & follow-ups

- Follow-up: does Kafka have exactly-once? Yes within Kafka (read-process-write), not for external side effects.
- Senior point: say "exactly-once processing" rather than "exactly-once delivery"; delivery over a network cannot be guaranteed exactly once.
- **Common misconception:** `enable.idempotence=true` gives end-to-end exactly-once. It only removes duplicates from a producer writing to one partition.
