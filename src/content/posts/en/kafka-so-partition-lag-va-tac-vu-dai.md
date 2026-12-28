---
title: "Kafka in practice (1): partition count, large messages, lag and long-running tasks"
description: "Lag is growing, so a team goes from 8 to 32 partitions and runs 32 pods, and the lag stays exactly where it was. How to find the bottleneck before adding machines, work out the partition count from measurements, and handle three things that jam consumers: large files, long jobs and broken records."
date: 2026-11-18
area: messaging
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [kafka, partitioning, consumer-lag, claim-check, dead-letter-topic, long-running-task]
---

> **Kafka problems and patterns** series: **1. Partition count, large messages, lag and long-running tasks** · [2. Dual writes, exactly-once and message ordering](/en/posts/kafka-dual-write-exactly-once-va-thu-tu)

:::summary
When lag grows, first measure how long one record takes, because more consumers only help if whatever is behind them can keep up. Work out the partition count from measured throughput on both the write and the read side, with room to spare from day one, since adding partitions can't be undone and moves keys around. Keep large files in object storage, split long jobs into steps, and send broken records to their own topic after a few retries.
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

The payments team sees lag growing. They raise the topic from 8 to 32 partitions, run a full 32 pods, and wait. The lag doesn't drop at all. The database behind it was already overloaded, and now it has to take connections from all 32 pods.

It gets worse. A key's partition is its hash modulo the number of partitions, so going from 8 to 32 moves most accounts somewhere else. During the switch, new events for an account are processed before old ones still waiting in the previous partition.

## Measure one record before adding pods

Lag is the number of records in the partition that the group hasn't read yet. It tells you that you are behind, not why.

```mermaid
flowchart TB
  A["Lag grows"] --> B{"Produce rate up?"}
  B -- "yes, temporarily" --> C["Ride it out, check retention"]
  B -- "no" --> D{"Per-record processing slower?"}
  D -- "yes" --> E["Fix the slow dependency: DB, API, GC"]
  D -- "no" --> F["Scale consumers, add partitions if needed"]
```

Both questions in the picture can be answered with numbers. Look at the write rate first. If it jumped because of a promotion, wait it out and only make sure the lag stays within the retention time, because past that point records are deleted before you read them. If the write rate hasn't changed, measure how long one record takes. If it is clearly slower than before, go and find the query or API behind it. Only when both look normal and you still can't keep up is it time for more consumers.

## Where the number 16 comes from

Say the peak is 5,000 messages a second at 500 bytes each. The write side is 2.5 MB a second, and one partition usually handles about 10 MB, so one is enough. On the read side, a load test shows that one consumer handles 400 messages a second, so you need 13. Take the larger number, add some room and choose 16, which divides evenly over 2, 4 or 8 pods.

Partitions can only be added. For topics with keys I create spare ones at the start so I never have to. If you end up with far too many, you create a new topic, copy the data over with MirrorMaker 2 and move each side across. Remember to choose the starting point for the group on the new topic, because the default `latest` skips everything you just copied.

## A 20 MB message

Kafka limits a record to about 1 MB. Raising that means changing the topic, the brokers, the producer and the consumer, and one big record makes the small ones behind it wait. For a 20 MB file, upload it to S3 first and only then send a message with the object key, size and checksum. This is called a claim check. Give the bucket a deletion rule longer than the topic's retention.

## A job that takes ten minutes

Long jobs run into a different limit. If a consumer hasn't called `poll()` again within `max.poll.interval.ms`, 5 minutes by default, it is removed from the group and the record is delivered again from the start. When processing time is steady, lowering `max.poll.records` and raising that limit is enough. When it varies a lot, or the job calls several outside systems, split it into steps, each reading one topic and writing to the next. A slow step then shows up in its own lag. Don't bother raising `session.timeout.ms`; the background thread keeps sending heartbeats while you work.

## One broken record holds up the line

If every record fails, you have an outage. One record that always fails, known as a poison pill, is harder to spot: the consumer keeps retrying it and the whole partition stands behind it. With Spring Kafka:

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
// The DB fails all 4 times (first try + 3 retries) -> orders-dlt, the partition moves on; a deserialisation error -> DLT at once
```

A database that is down for a few seconds is worth retrying. Bad JSON stays bad however often you try, so it goes straight to the dead letter topic. While retries are running the partition waits, and in exchange the order per key is kept. `@RetryableTopic` doesn't block the partition but gives up that order. And someone has to read `orders-dlt`, otherwise you have only moved the place where data gets lost.

## Exercises

### Exercise 1: 64 partitions "for comfort"

Topic `orders` peaks at 6,000 messages a second, 800 bytes each. A load test shows one consumer handles 500 messages a second, and the database takes at most 20 write connections. Order by `customer_id` must be kept. An AI suggests 64 partitions. How many do you choose, and why?

::::deep[Solution to Exercise 1]
Write side: 6,000 × 800 bytes is about 4.8 MB a second, so one partition is enough. Read side: 6,000 / 500 = 12 consumers. The database allows only 20 write connections, so running more than 20 consumers is pointless.

Choose 16. That is about a third above the peak, still under the database's ceiling, and it divides evenly over several pod counts. If you know the load will double and the database will be upgraded, take 24, but until the upgrade still run at most 20 consumers.

64 partitions won't make the database faster. They give the brokers more work and make every rebalance longer.
::::

### Exercise 2: Partition 7 has been stuck since 02:00

Lag on `orders-7` has grown steadily since 02:00 while other partitions are fine. The log repeats `Retrying record orders-7@88231` every second with a `JsonParseException`. The error handler is `FixedBackOff(1000, FixedBackOff.UNLIMITED_ATTEMPTS)`. What do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution to Exercise 2]
The record at offset 88231 can't be read and never will be, while the handler retries forever. All of partition 7 is waiting for it.

In the first 15 minutes, read that record with `kafka-console-consumer --partition 7 --offset 88231`, write it to `orders-dlt`, stop the consumers, set the group's offset to 88232 and start them again.

The real fix is the configuration from this post: limited retries, unreadable data straight to the DLT, plus an `ErrorHandlingDeserializer`. Then find the producer that wrote broken JSON and check the schema on its side.
::::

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
