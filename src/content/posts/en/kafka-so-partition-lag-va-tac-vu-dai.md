---
title: "Kafka in practice (1): partition count, large messages, lag and long-running tasks"
description: "Common Kafka operating problems and the patterns that solve them: sizing partitions from write and read throughput, shrinking a topic, large messages with a claim check, consumer lag, long-running tasks, poison pills with retry topics and a DLT, and hot partitions."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [kafka, partitioning, consumer-lag, claim-check, dead-letter-topic, long-running-task]
---

> **Kafka problems and patterns** series: **1. Partition count, large messages, lag and long-running tasks** · [2. Dual writes, exactly-once and message ordering](/en/posts/kafka-dual-write-exactly-once-va-thu-tu)

:::summary
```mermaid
flowchart TB
  A["Lag grows"] --> B{"Produce rate up?"}
  B -- "yes, temporarily" --> C["Ride it out, check retention"]
  B -- "no" --> D{"Per-record processing slower?"}
  D -- "yes" --> E["Fix the slow dependency: DB, API, GC"]
  D -- "no" --> F["Scale consumers, add partitions if needed"]
```

- Partitions = target throughput / throughput per partition, computed for **both** writes and reads, take the larger.
- Partitions can only grow, and growing remaps keys; to shrink, move to a new topic.
- Large messages: don't raise the 1 MB limit; put the file in object storage and send a reference (**claim check**).
- **Lag** is the consumer's number one KPI: find the cause first, scale second.
- A **poison pill** with infinite retries jams the partition; cap retries and move it to a dead letter topic.

**Read on if:** you're about to create a topic, a consumer is falling behind, or one bad record has stalled a whole partition.
:::

::::sheet
### Choosing the partition count
Partitions = **target throughput / throughput of one partition**, computed for both the write side and the read side; take the larger, then leave room to grow.

| Side | Payments topic, peak 5,000 msg/s | Needs |
| --- | --- | --- |
| Write | 5,000 × 500 B = 2.5 MB/s | 1 partition |
| Read | One consumer handles 400 msg/s | 13 consumers |
| Pick | Room to grow, divides evenly | **16** |

### Shrinking: move to a new topic
Partitions **only grow**, and growing moves keys (`murmur2(key) % partitions`). To shrink, create a new topic and migrate step by step.

```mermaid
flowchart TD
  A["Create a right-sized topic"] --> B["Copy with MirrorMaker 2"]
  B --> C["Copy caught up: cut over"]
  C --> D["Producers write the new topic"]
  D --> E["Consumers pick an explicit start"]
```

### Large messages: claim check
The default record limit is about **1 MB**. Don't raise it to 10 MB; put the file in object storage and send only a **reference**.

- Upload the file to S3 **first**, then send the message
- The message carries object key, size, checksum
- A bucket lifecycle rule cleans up orphaned files
- For 1–5 MB files, try `zstd` compression first

### Lag: measure first, scale later
**Lag** = the partition's last offset minus the group's committed offset. Lag beyond retention means **lost data**. Find the cause before adding consumers.

```mermaid
flowchart TD
  A["Lag grows"] --> B{"Produce rate spiked?"}
  B -- yes --> C["Wait, check retention"]
  B -- no --> D{"Each record slower?"}
  D -- yes --> E["Fix DB, API, GC"]
  D -- no --> F["Scale consumers, partitions"]
```

### Long-running tasks
Not calling `poll()` within **`max.poll.interval.ms`** (default 5 minutes) gets a consumer declared dead: the group rebalances and records are reprocessed.

| Option | Gain | Cost |
| --- | --- | --- |
| Async, commit at once | Low latency | Crash loses work, order lost |
| Tune liveness | No code change | Fragile |
| Multi-stage pipeline | At-least-once, per-stage tracking | More topics |

### Poison pills and DLT
A record that always fails, retried forever, **blocks the whole partition**. Retry with a cap and backoff, then send it to a **dead letter topic**.

```java
var dlt = new DeadLetterPublishingRecoverer(tpl);
var bo = new ExponentialBackOffWithMaxRetries(3);
bo.setInitialInterval(1_000);
var h = new DefaultErrorHandler(dlt, bo);
// permanent errors: straight to the DLT
h.addNotRetryableExceptions(
    ValidationException.class);
```

### Remember
- Size partitions for both writes and reads; take the larger.
- Partitions only grow; growing reshuffles keys and breaks order.
- Consumer scaling is capped by the partition count.
- Transient errors: retry. Permanent errors: DLT immediately.
### Interview points
- Can you reduce partitions? → No; new topic, copy, migrate gradually.
- Send a 50 MB file through Kafka? → Claim check: S3 holds it, Kafka carries the reference.
- Each record takes 6–10 minutes? → Multi-stage pipeline, or Kafka carries only commands.
### Common mistakes
- Adding consumers when the DB is the bottleneck: the DB gets slower.
- Raising `session.timeout.ms` for long tasks; the real limit is `max.poll.interval.ms`.
- New group on a new topic with no start point: `latest` skips copied data.
::::

## 1. The problem

The payments team sees lag growing, bumps the topic from 8 to 32 partitions and scales consumers to 32 pods. Lag **doesn't drop**: the bottleneck is the DB, and 32 pods just pile more connections onto an overloaded DB. Worse, `murmur2(key) % 32` remaps every key, so events for the same account lose order during the switch.

## 2. Key idea

`partitions = target throughput / throughput per partition`. On the write side, about 10 MB/s per partition; on the read side it depends on logic and the DB, so load test. Example: a 5,000 msg/s peak with one consumer handling 400 msg/s → 13 needed; choose **16** for headroom and an even split across 2, 4 or 8 instances.

Partitions **only grow**. To shrink, move to a new topic (MirrorMaker 2) and pick the new group's starting point deliberately: the default `latest` skips everything copied.

| Problem | Approach | Cost |
| --- | --- | --- |
| A 20 MB message | **claim check**: upload to S3 first, send the key, size and checksum | another storage system, orphaned files to clean up |
| Growing lag | measure per-record processing time before scaling | scaling is capped by the partition count |
| Multi-minute tasks | a multi-stage **pipeline**, one topic per stage | more topics |
| A record that always fails | bounded retries, then a dead letter topic (DLT) | breaks per-key order if non-blocking |

Lag beyond retention is **data loss**.

### 2.1 What about long-running tasks?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Lower `max.poll.records`, raise `max.poll.interval.ms` | processing time is stable | one unusually slow record triggers another rebalance |
| A multi-stage pipeline | several external calls, variable timing | a simple single-step flow |

Raising `session.timeout.ms` doesn't save long tasks: heartbeats run on a background thread, and the limit being hit is `max.poll.interval.ms`.

## 3. In Java

Spring Kafka: retry with backoff, then the DLT; permanent errors go straight there.

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template);   // sends to <topic>-dlt
    var backoff = new ExponentialBackOffWithMaxRetries(3);
    backoff.setInitialInterval(1_000);
    backoff.setMultiplier(2.0);                                    // 1 s, 2 s, 4 s
    var handler = new DefaultErrorHandler(recoverer, backoff);
    handler.addNotRetryableExceptions(                             // permanent: straight to the DLT
        DeserializationException.class, ValidationException.class);
    return handler;
}
// A record failing on the DB 3 times -> orders-dlt, the partition moves on; a deserialisation error -> DLT at once
```

In-place retries keep per-key order; `@RetryableTopic` (non-blocking) doesn't. Add `ErrorHandlingDeserializer` so deserialisation errors reach the handler instead of jamming `poll()`.

::::deep[Measuring lag, and claim check in detail]
- `kafka-consumer-groups.sh --describe --group payment` prints `CURRENT-OFFSET`, `LOG-END-OFFSET` and `LAG` per partition. The `records-lag-max` metric only sees partitions that consumer holds; Burrow or Kafka Lag Exporter monitor from outside and export time-based lag to Prometheus.
- Common causes of lag: producer spikes, a slow DB or external API, GC pauses, constant rebalancing.
- Claim check: upload the file **first**, confirm, then send the message. A bucket lifecycle rule (delete after N days) longer than the topic's retention. Send the object key, not a public URL. Key objects by content hash so retries don't create duplicates.
- Messages of 1–5 MB: try `compression.type=zstd` first; JSON usually compresses 5–10×.
- Raising the message limit to 10 MB means changing 5 settings across topic, broker, producer and consumer, slows replication, and lets big records block small ones behind them.
::::

## 4. Working with AI

**Hand to AI:** partition counts from load tests, error handler and DLT config.

**Check in AI-written code:**

- [ ] The partition count comes with a calculation from measured throughput, not "32 to be safe".
- [ ] No raised `max.message.bytes`; large payloads go through a claim check.
- [ ] Retries are bounded; permanent errors go straight to the DLT; someone reads the DLT.
- [ ] `max.poll.records × p99 processing` stays well below `max.poll.interval.ms`.

## 5. Exercises

### Exercise 1: Pick a partition count

Topic `orders`: a 6,000 msg/s peak, 800 bytes per message. Load test: one consumer handles 500 msg/s, the DB takes at most 20 write connections. Order by `customer_id` is required. The AI suggests 64 partitions "for comfort". Choose a number and explain.

::::deep[Solution to Exercise 1]
- Write side: 6,000 × 800 B ≈ 4.8 MB/s, one partition is enough.
- Read side: 6,000 / 500 = 12 consumers.
- The DB takes only 20 write connections: more than 20 consumers is pointless.

Choose **16** or **24**: about 1.5–2× peak headroom, under the DB limit, and an even split across several instance counts. 64 doesn't help because the DB is the ceiling, and it costs broker resources and slows rebalances. Since order by key matters, over-provision from the start to avoid growing later (which remaps keys).
::::

### Exercise 2: Read a stalled-partition incident

Lag on `orders-7` has grown steadily since 02:00; other partitions are fine. The consumer log repeats `Retrying record orders-7@88231` every second with `JsonParseException`. The error handler is `FixedBackOff(1000, FixedBackOff.UNLIMITED_ATTEMPTS)`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** a poison pill. The record at offset 88231 can't be parsed (a permanent error) but the handler retries forever, so partition 7 is stuck there.
- **15 minutes:** move that record to the DLT by hand (read it with `kafka-console-consumer --partition 7 --offset 88231`, write it to `orders-dlt`), then reset the group's offset to 88232 while consumers are stopped.
- **Root fix:** `ErrorHandlingDeserializer` + a `DefaultErrorHandler` with bounded retries, `addNotRetryableExceptions` for deserialisation errors, and a `DeadLetterPublishingRecoverer`. Find the producer that wrote broken JSON and add schema validation on the producer side.
::::

## Summary

- Partition counts come from measured throughput on both sides, with room to grow.
- Partitions only grow; growing remaps keys. To shrink, move to a new topic.
- Large messages go through a claim check, not a raised limit.
- Lag: find the cause first, scale second.
- Bounded retries, permanent errors to the DLT.

Read more: [Part 2: Dual writes, exactly-once and message ordering](/en/posts/kafka-dual-write-exactly-once-va-thu-tu).

## Useful phrases for interviews

- "Topic width is a one-way decision: you can grow it but never shrink it."
- "I size partitions for both directions and take the larger number."
- "We over-provision partitions for keyed topics to avoid re-hashing later."
- "Large files go to S3; the event only carries a claim check."
- "We alert on time lag, not just offset lag."
- "Find the root cause before scaling the consumer group."
- "Since KIP-62, heartbeats run on a background thread, so the limit you hit is the poll interval."
- "Long-running tasks belong in a pipeline, not in one poll loop."
- "A poison pill blocks the partition until we move it to the dead letter topic."
- "A skewed key created a hot partition, and more partitions won't fix that."
