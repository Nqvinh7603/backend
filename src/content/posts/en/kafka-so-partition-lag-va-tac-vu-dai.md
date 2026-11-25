---
title: "Kafka in practice (1): partition count, large messages, lag and long-running tasks"
description: "Common Kafka operating problems and the patterns that solve them: sizing partitions from write and read throughput, shrinking a topic, large messages with a claim check, consumer lag, long-running tasks, poison pills with retry topics and a DLT, and hot partitions."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka, partitioning, consumer-lag, claim-check, dead-letter-topic, long-running-task]
---

> **Kafka problems and patterns** series: **1. Partition count, large messages, lag and long-running tasks** · [2. Dual writes, exactly-once and message ordering](/en/posts/kafka-dual-write-exactly-once-va-thu-tu)

A topic too narrow, a message too big, a consumer falling behind, one record jamming a partition: each problem gets a pattern and its trade-offs. Read [Why Kafka is fast and durable](/en/posts/kafka-vi-sao-nhanh-va-ben) and [Tuning Kafka for your goal](/en/posts/cau-hinh-kafka-theo-muc-tieu) first.

:::summary
- Partitions = target throughput / per-partition throughput, for **both** writes and reads; take the larger.
- Partitions only grow, and growing them moves keys; to shrink, migrate to a new topic.
- Large messages: don't raise the 1 MB limit to 10 MB; store the file in object storage, send its URL (claim check).
- Lag is the number-one consumer KPI: find the cause first, scale second (scaling is capped by partitions).
- Long tasks: async loses at-least-once, liveness tuning is fragile, a multi-stage pipeline is the most robust.
- Trap #1: a poison pill retried forever jams the partition; cap retries, then send it to a dead letter topic.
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

## 1. Choosing the partition count

**Key idea:** compute separately for writes and reads, take the larger, add headroom for growth.

It's hard because partitions are **grow-only**, and the partitioner uses `murmur2(key) % partition_count`: change the divisor and keys move, breaking per-key order.

Formula: `partitions = target throughput / per-partition throughput`. Writes give ~10 MB/s per partition; reads depend on logic and DB, so load test.

Example: payments peak at 5,000 msg/s × 500 B = 2.5 MB/s, one partition is enough for writes. One consumer handles 400 msg/s, so 5,000 / 400 = 12.5, i.e. 13. Pick **16**: headroom, and it divides evenly across 2, 4 or 8 instances.

:::tradeoff[Over-provision partitions up front or size them just right]{level=senior}
- **Over-provision**: no key reshuffle later, but costs broker and client resources and slows rebalances.
- **Just right**: cheaper, but the first increase reshuffles keys.

I over-provision ~2× peak for keyed topics that need ordering, and size unkeyed topics just right.
:::

:::pitfall[More partitions don't speed up consumers when the database is the bottleneck]{level=mid}
More consumers just pile more connections onto an overloaded DB. Measure where a record's processing time goes first.
:::

::::deep[Partition sizing table and limits]
| Topic type | Examples | Per-partition throughput | Suggestion |
| --- | --- | --- | --- |
| Write-heavy | IoT, clickstream | ~10 MB/s writes; ~700 B messages, ~500 B compressed | < 10k msg/s: < 4; 10k–100k: 8–16; 100k–1M: 20–32 |
| Read-heavy | payments, orders | depends on logic and DB, must load test | < 1k msg/s: ≤ 8; 1k–10k: 8–16 |

- Adding partitions doesn't interrupt clients, but there's no command to remove them.
- Over-provisioning costs file handles and memory on brokers and clients; rebalances and leader elections get slower; end-to-end latency rises slightly with `acks=all`. Gain: room to scale consumers.
- Adding partitions and consumers when the DB is the bottleneck: lag doesn't drop and the DB gets slower.
- Payment example: the consumer writes to the DB and calls the ledger; 400 msg/s comes from a load test.
- Confluent's guidance: up to about 4,000 partitions per broker and 200,000 per cluster (ZooKeeper-era numbers; KRaft raises the cluster ceiling).
- Read-heavy topics usually bottleneck on the DB or API behind them, not on Kafka.
::::

## 2. Shrinking a topic: migrate to a new one

**Key idea:** create a correctly sized topic, copy the data, then move producers and consumers over in order.

1. Create the new topic, copy with MirrorMaker 2.
2. When the copy catches up, pause producers briefly so both sides match.
3. Switch producers (consider double-publishing for a while), then consumers.
4. Choose the start: `auto.offset.reset=latest` (consumers must be idempotent) or reset to the cutover timestamp (`kafka-consumer-groups --reset-offsets --to-datetime`, a stretch is definitely read twice).

:::pitfall[A group on a new topic has no old offsets]{level=mid}
Offsets belong to a (group, topic, partition) triple. Without a deliberate starting point, the default `auto.offset.reset=latest` skips everything that was copied; write it into the runbook.
:::

::::deep[Migration step details]
- Copy with MirrorMaker 2 or a hand-written consumer/producer.
- Double-publish to both topics so consumers that haven't moved don't stall.
- `latest`: start from the cutover; the overlap may be read twice.
- `earliest`, or reset offsets to the cutover timestamp: nothing missed, but a stretch is definitely read twice.
::::

## 3. Large messages: claim check

**Key idea:** a record's default limit is about 1 MB; don't raise it, put the payload in object storage and send only a reference.

| Option | What | Cost |
| --- | --- | --- |
| Raise the limit (anti-pattern, practical ceiling ~10 MB) | `max.message.bytes` (topic), `message.max.bytes` (broker), `max.request.size` (producer), `max.partition.fetch.bytes`, `fetch.max.bytes` (consumer) | Slower replication, lower throughput, consumer memory, one big record blocks small ones behind it |
| **Claim check** (e.g. a 20 MB report file) | Upload the file to S3 (MinIO, GCS), send URL, size, checksum | One more storage system |

::::deep[Claim check details: write order, cleanup, security]
- **Order**: upload **first**, confirm, then send the message. The other way round, a consumer can receive a URL pointing to a file that doesn't exist yet.
- **Cleanup**: a file uploaded whose message never got sent is orphaned. Put a lifecycle rule on the bucket (delete after N days), longer than the topic's retention.
- **Security**: send an object key rather than a public URL; the consumer reads with its own credentials, or generates a short-lived presigned URL.
- **Idempotency**: derive the object key from the content (a hash) or a business ID, so producer retries don't create copies.
- **Medium messages (1–5 MB)**: try compression (`compression.type=zstd`) first; JSON often compresses 5–10×.
::::

## 4. Message lag: measure first, scale second

**Key idea:** lag = the partition's end offset minus the committed offset; find the cause first, scaling only helps when consumers are slow.

| Measure | Formula |
| --- | --- |
| Offset lag | `log-end-offset − committed-offset`, per partition |
| Time lag (easier for an SLO, "at most 30 seconds behind") | `(last_produced − last_consumed) / produce rate` |

Lag beyond retention means **data loss**. Causes: producer spikes, a slow DB or external API, long tasks, network, GC pauses, constant rebalances.

```mermaid
flowchart LR
  A[Lag grows] --> B{Produce rate up?}
  B -- yes, temporary --> C[Wait it out, check retention]
  B -- no --> D{Per-record processing time up?}
  D -- yes --> E[Fix the slow dependency: DB, API, GC]
  D -- no --> F{Constant rebalances?}
  F -- yes --> G[See section 5: liveness]
  F -- no --> H[Scale consumers, add partitions if needed]
```

::::deep[Effects of sustained lag]
- Unacceptable latency for users.
- Records deleted before anyone reads them if lag exceeds retention.
- Consumers judged dead and rebalanced, if the cause is slow processing (section 5).
::::

::::deep[Measuring lag: tools, metrics and Java code]
- **CLI**: `kafka-consumer-groups.sh --bootstrap-server ... --describe --group payment` prints `CURRENT-OFFSET`, `LOG-END-OFFSET`, `LAG` per partition.
- **Consumer-side metric**: `records-lag-max` (JMX, Java client) shows the worst partition that consumer owns. It can't see partitions nobody owns.
- **External monitoring**: Burrow (evaluates status over a sliding window rather than a fixed threshold), Kafka Lag Exporter (time lag, exported to Prometheus), Confluent Control Center.
- **DIY with AdminClient**:

```java
try (Admin admin = Admin.create(props)) {
  Map<TopicPartition, OffsetAndMetadata> committed =
      admin.listConsumerGroupOffsets("payment").partitionsToOffsetAndMetadata().get();
  Map<TopicPartition, OffsetSpec> latest = committed.keySet().stream()
      .collect(Collectors.toMap(tp -> tp, tp -> OffsetSpec.latest()));
  var ends = admin.listOffsets(latest).all().get();
  committed.forEach((tp, om) ->
      System.out.printf("%s lag=%d%n", tp, ends.get(tp).offset() - om.offset()));
}
```

- **Good alerts**: time lag above the SLO for 5 consecutive minutes, and lag above 50% of retention (data loss is coming).
::::

## 5. Long-running tasks: async, liveness tuning, pipeline

**Key idea:** when one record needs minutes (reports, ML jobs, loan applications): process asynchronously, loosen liveness, or split into a pipeline.

No `poll()` within `max.poll.interval.ms` (default 5 minutes) or no heartbeat within `session.timeout.ms` (default 45 seconds) means dead: rebalance, the in-flight record is reprocessed, and the loop repeats ([details](/en/posts/kafka-consumer-group-rebalance-va-liveness)).

| Option | What it does | Gains | Costs |
| --- | --- | --- | --- |
| Async | commit immediately, hand to a thread pool | low latency | at-most-once, out of order |
| Liveness tuning | lower `max.poll.records`, raise `max.poll.interval.ms` | no code change | fragile |
| Pipeline | each stage a consumer of the previous stage's topic | at-least-once, traceable per stage | more topics |

```mermaid
flowchart LR
  C[(command topic)] --> S0[Stage 0: validate application]
  S0 --> T1[(stage-1 topic)]
  T1 --> S1[Stage 1: scoring]
  S1 --> T2[(stage-2 topic)]
  T2 --> S2[Stage 2: create contract]
```

:::pitfall[Raising `session.timeout.ms` doesn't save a long task]{level=senior}
Since Kafka 0.10.1 (KIP-62), heartbeats run on a background thread; the limit you hit is `max.poll.interval.ms`. A larger `session.timeout.ms` only makes the group slower to notice a consumer that really died.
:::

:::tradeoff[Tune liveness or split into a pipeline for long tasks]{level=senior}
- **Liveness tuning**: stable processing time; keep `records × worst-case time per record` well below `max.poll.interval.ms`.
- **Pipeline**: time varies a lot or several external calls; a failure is retried at its own stage.
- **Commit-first async**: only for data you can afford to lose (logs, metrics).
:::

::::deep[Full comparison and a leaner pipeline variant]
| Option | What it does | Gains | Costs |
| --- | --- | --- | --- |
| Async | poll, commit immediately, hand records to a thread pool | low latency, simple poll loop | at-most-once (crash = loss), hard error handling, out of order |
| Liveness tuning | lower `max.poll.records` (500), raise `max.poll.interval.ms` | no code change | fragile: one unusually slow record and you rebalance again; hung consumers detected later |
| Pipeline | split into stages, each a consumer of the previous stage's topic | at-least-once, traceable per stage, decoupled stages, ordered within one process | more topics, different processes interleave |

An **Initializer** reads the command topic and writes the first stage to **one** shared stage topic; a **Stage Processor** reads the stage topic, performs one step, and writes the next stage back to that same topic until done. A multi-stage pipeline keeps each stage short. A common suggestion is to raise `session.timeout.ms` along with `max.poll.interval.ms`; it's wrong, as the pitfall above explains.
::::

::::deep[A fourth option: pause partitions and process outside the poll loop]
To keep at-least-once without building a pipeline: poll a batch, call `consumer.pause(assignment)`, hand the batch to a worker thread, and **keep calling `poll()` regularly** (it returns nothing while paused) so you never exceed `max.poll.interval.ms`. When the worker finishes, commit that batch's offsets from the polling thread (KafkaConsumer isn't thread-safe), then `resume()`.

You must handle `onPartitionsRevoked`: wait for or cancel the worker and commit what's done before giving up the partition. Spring Kafka has similar support built in; if you write it yourself, this is where it usually goes wrong.

Another option for really long jobs (tens of minutes): Kafka only carries the **command**, the job records its state in a DB (a jobs table with `status`, `attempt`, `heartbeat_at`), and a separate scheduler reaps stuck jobs. Kafka then no longer has to keep a consumer alive for the whole job.
::::

## 6. Poison pills, retry topics and dead letter topics

**Key idea:** retry a few times with backoff, then move an always-failing record to a dead letter topic (DLT) so the partition moves on.

Transient failures (DB timeout, API 503) get retried; permanent ones (can't deserialize, invalid business data) go straight to the DLT. The plain client is stuck at the bad offset until you `seek` past it ([the consumer group post](/en/posts/kafka-consumer-group-rebalance-va-liveness)).

| Retry style | How | Per-key order | When |
| --- | --- | --- | --- |
| Blocking | retry in place with capped backoff, then DLT | kept | order matters (balance events) |
| Non-blocking | move the record to `orders-retry-1m`, `orders-retry-10m`, then `orders-dlt` | lost | independent records (sending emails) |

::::deep[Poison pills with the plain client]
With the plain client (no Spring), an undeserializable record makes `poll()` throw at the same offset until you `seek` past it. Transient failures: retrying helps; permanent ones: retrying is pointless.
::::

::::deep[Spring Kafka: DefaultErrorHandler, @RetryableTopic and deserialization errors]
**Blocking retries, then DLT**:

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
  var recoverer = new DeadLetterPublishingRecoverer(template); // publishes to <topic>-dlt
  var backoff = new ExponentialBackOffWithMaxRetries(3);
  backoff.setInitialInterval(1_000);
  backoff.setMultiplier(2.0);
  var handler = new DefaultErrorHandler(recoverer, backoff);
  handler.addNotRetryableExceptions(ValidationException.class); // permanent: DLT right away
  return handler;
}
```

**Non-blocking retries**: `@RetryableTopic(attempts = "4", backoff = @Backoff(delay = 60_000, multiplier = 10))` on the listener; Spring creates the retry topics and the DLT.

**Deserialization poison pills**: the failure happens inside `poll()`, before your listener, so the consumer gets stuck at that offset. Wrap the real deserializer in `ErrorHandlingDeserializer` so the failure becomes a record carrying the exception, which the error handler can send to the DLT.

**A DLT needs an owner**: alert when the DLT receives records, a dashboard over the error headers (Spring adds `kafka_dlt-exception-message`, the original topic and offset), and a tool to replay records from the DLT to the main topic once the bug is fixed.
::::

## 7. Hot partitions

**Key idea:** a skewed key (a big merchant, a bot account) piles load onto one partition; more partitions don't help.

| Task | How |
| --- | --- |
| Detect | Bytes-in per partition heavily skewed, lag growing on one partition, one consumer at high CPU while others idle |
| Split the hot key | Suffix (`merchant-42#0..7`) spreads it over 8 partitions; that key loses ordering, or re-merge later |
| Separate lane | Hot key to its own topic with its own consumers |
| Faster consumer | Batch many same-key records into one DB write |

## Exercises

### Exercise 1: Size the partitions

Topic `user-click`: peak 200,000 events/s, 600 B each after compression; the consumer only bulk-writes to ClickHouse and one consumer handles 30,000 events/s. Topic `loan-application`: peak 50 applications/s, each needing 2 seconds of processing. Size each topic and name the main risk.

::::deep[Solution to Exercise 1]
**`user-click`**: writes 200,000 × 600 B = 120 MB/s; at ~10 MB/s per partition that's 12. Reads 200,000 / 30,000 ≈ 6.7, so 7. The larger is 12; with growth headroom, **24** (divisible by 2, 3, 4, 6, 8, 12). Risk: brokers and disks (120 MB/s × RF 3 = 360 MB/s of writes across the cluster), not the partition count.

**`loan-application`**: one sequential consumer handles 0.5 applications/s, so you'd need 50 / 0.5 = 100 parallel consumers, i.e. 100 partitions: absurd for 50 msg/s. This is a long-running task: build a pipeline, or let Kafka carry commands while a separate worker pool runs jobs with state in a DB. Then 8–12 partitions are enough.
::::

### Exercise 2: Lag spikes at 2 a.m.

Every night at 2:00, lag on `payment-events` climbs from 0 to 400,000 in 20 minutes, then drains by 4:00. The produce rate doesn't change. List your hypotheses in the order you'd check them, and the metric that confirms each.

::::deep[Solution to Exercise 2]
The produce rate is flat, so suspect the consumer side and its dependencies:

1. **A nightly batch job competing for the DB** (backup, reports, `VACUUM`): check the consumer's query latency and DB load at 2:00.
2. **Constant rebalances**: look for `Revoke`/`Assign` log lines and the `rebalance-rate-per-hour` metric; automated deploys or long tasks exceeding `max.poll.interval.ms` can cause them.
3. **Long GC pauses**: GC logs, `jvm_gc_pause_seconds` at 2:00 (for example a cache reload).
4. **A slow external dependency** (a partner bank's nightly maintenance): API call latency by hour.

Only if all four are clean do you consider more consumers. Also confirm 400,000 records is far from retention, so nothing gets lost.
::::

## Remember

- [ ] Size partitions from write and load-tested read throughput; pick a number with many divisors (12, 24).
- [ ] Shrink via a new topic; know where consumers read duplicates.
- [ ] A claim check beats raising `max.message.bytes`.
- [ ] Measure lag in offsets and in time; find the root cause before scaling.
- [ ] Compare async, liveness tuning and pipelines for long tasks.
- [ ] Poison pill: capped retries, then the DLT.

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
