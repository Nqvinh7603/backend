---
title: "Tuning Kafka for your goal: throughput, latency, durability, availability"
description: "No configuration maxes out all four goals: rank throughput, latency, durability and availability first (a financial system differs from an ingestion pipeline), then pick producer, consumer, topic and broker values against Kafka 4.x defaults; plus Spring Boot, the auto-commit trap, CooperativeSticky and KIP-848, partition counts, a 3-broker KRaft docker compose lab and how to review AI-written config."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka, producer-config, consumer-config, offset-commit, spring-kafka, durability]
---

> **Kafka and message brokers** series: [1. Message brokers: four problems with request-response and how to choose a broker](/en/posts/message-broker-va-cach-chon) · [2. Why Kafka is fast and durable: the log, zero-copy, batching and replication](/en/posts/kafka-vi-sao-nhanh-va-ben) · **3. Tuning Kafka for your goal: throughput, latency, durability, availability**

:::summary
```mermaid
flowchart TD
  G{What comes first?} -->|Durability| D["acks=all, RF=3, min ISR=2"]
  G -->|Throughput| T["big linger.ms, batch.size, zstd"]
  G -->|Latency| L["linger.ms=0, fetch.min.bytes=1"]
  D -.->|trade-off| X["Broker down: partition stops writes"]
  C[Consumer] --> CM[Commit after processing]
  CM --> ID[Idempotent writes]
  B["Safe defaults on broker"] --> TP[Override per topic]
  TP --> BM["Benchmark, monitor, tune"]
```

- Ask "what do we prioritise?" before "what should `linger.ms` be?". Finance: durability first; ingestion: throughput first.
- Durability: `acks=all`, idempotence, RF=3, `min.insync.replicas=2`, unclean election off; the price is a partition that stops writes when brokers die.
- Throughput: large `linger.ms` and `batch.size`, `zstd` compression, more partitions. Latency: `linger.ms=0`, `fetch.min.bytes=1`.
- #1 trap: auto-commit with asynchronous processing commits before the work is done, so a crash loses records. Commit after an idempotent write.
- Defaults change by version (3.0: `acks=all`; 4.0: `linger.ms=5`, KRaft only): set them explicitly, override per topic, benchmark, then tune.

**Read on if:** you're about to create topics for a money flow and a log flow on the same cluster, or you have to review a Kafka `application.yml` an AI wrote.
:::

::::sheet
### Rank the four goals
No parameter set maximises **throughput**, **latency**, **durability** and availability at once. Ask "what comes first" per data flow, from the business.

- **Finance**: durability > availability > latency > throughput
- **Data warehouse ingestion**: throughput > availability > durability > latency
- The order changes when the data gets a new use

### Producer settings per goal
The producer decides most trade-offs. **`linger.ms`** is how long it waits to add more records to a batch before sending.

| Setting | Throughput | Durability |
| --- | --- | --- |
| `acks` | `1` | `all` |
| `linger.ms` | 20 | 5–10 |
| `compression.type` | `zstd` | `lz4` |
| idempotence | `false` | `true` |

### Durability versus availability
RF=3 with **`min.insync.replicas=2`** and unclean election off never loses an acked record, but the partition stops accepting writes when too many brokers die.

```mermaid
flowchart TD
  A["Producer acks=all"] --> B{"ISR still ≥ 2?"}
  B -->|yes| C["Write succeeds, nothing lost"]
  B -->|no| D["NotEnoughReplicas: writes stop"]
```

### Committing offsets in the consumer
The key decision is **when to commit**. Give each service its own `group.id` and use a cooperative assignor so a rebalance doesn't stop the whole group.

```mermaid
flowchart TD
  P["poll"] --> X["Process, idempotent DB write"]
  X --> C["Commit offset"]
  C --> P
  X -.->|crash before commit| R["Reread: duplicate, not lost"]
```

### Two flows, two configs
Two flows on one cluster may need nearly opposite settings. Put **safe defaults on the broker** and override per topic.

| | Wallet transactions | Clickstream |
| --- | --- | --- |
| min ISR | 2 | 1 |
| Unclean election | `false` | `true` |
| Partitions | 12, key `account_id` | 48, no key |

### Remember
- Set values explicitly: clients 3.0 and 4.0 changed defaults.
- Ordering holds per key, not globally.
- Spring Kafka needs an error handler with a DLT.
- Benchmark, monitor, change one parameter at a time.
### Interview points
- Config that never loses messages? → `acks=all`, idempotence, RF=3, min ISR 2.
- When is auto-commit dangerous? → Async processing: commits before work finishes, loses records.
- Eager vs cooperative rebalance? → Eager stops the group, cooperative moves only needed partitions.
### Common mistakes
- One config for every topic is wrong for at least one.
- `try/catch` around `send()`: the error lives in the `CompletableFuture`.
- No DLT: `DefaultErrorHandler` retries 9 times, then drops the record.
::::

## 1. The real problem

A wallet (~2,000 transactions/s) and a clickstream (150,000 events/s) share one cluster and one configuration. A rolling restart of one broker stops clickstream writes; the next week a wallet pod crashes with auto-commit and thread-pool processing, losing up to 5 seconds, about 10,000 transactions.

## 2. Why there's no best configuration

**Key idea:** the four goals pull settings in different directions; pushing one up costs you another.

```mermaid
flowchart LR
  T["Throughput"] -->|"big linger.ms"| L["Latency goes up"]
  D["Durability"] -->|"min ISR 2, unclean off"| A["Availability goes down"]
  A2["Availability"] -->|"min ISR 1, unclean on"| D2["Acked records can be lost"]
```

| Goal | Meaning | Settings that pull towards it |
| --- | --- | --- |
| **Throughput** | How many MB or messages per second | Large `linger.ms`, large `batch.size`, compression, `acks=1`, more partitions |
| **Latency** | How long one message takes from producer to consumer | `linger.ms=0`, no or light compression, `fetch.min.bytes=1` |
| **Durability** | An acknowledged record is never lost | `acks=all`, RF=3, `min.insync.replicas=2`, idempotence, unclean election off |
| **Availability** | Still accepts reads/writes when nodes die | Low min ISR, unclean election on, small `session.timeout.ms` |

**ISR**: the replicas keeping up with the leader. **Unclean election**: letting a lagging replica become leader. **Idempotence**: the producer numbers its batches so the broker drops duplicates on retry. The mechanics are in [post 2](/en/posts/kafka-vi-sao-nhanh-va-ben). The trade-off isn't Kafka-specific: RabbitMQ quorum queues or PostgreSQL with synchronous replicas also choose between "wait for enough copies" and "always accept writes".

::::deep[Durability versus availability, defaults by version]
:::tradeoff[Durability and availability pull against each other in `min.insync.replicas` and unclean election]{level=senior}
- **Durability**: `min.insync.replicas=2` (RF=3) and `unclean.leader.election.enable=false`. When the ISR shrinks to 1, or only a lagging replica is left, the partition **stops accepting writes** or goes offline, but no acknowledged record is lost.
- **Availability**: `min.insync.replicas=1` and unclean election allowed. Writes almost always succeed, but an acknowledged record may live on one machine only and is lost when a lagging replica becomes leader.
- There's no universally right value. Ask the business: what does losing one record cost, and what does a minute without writes cost?
:::

| System | Priority order | Why |
| --- | --- | --- |
| Finance | durability > availability > latency > throughput | Better to stop for a few seconds than lose a transaction reported as successful |
| Loading a data warehouse | throughput > availability > durability > latency | Hundreds of thousands of events per second; losing a few or being minutes late is fine |

- Priorities can change: an ingestion flow that only fed reports may later compute commissions, and then durability moves to the top.
- **Defaults change by client version**: since 3.0 the producer defaults to `acks=all` and `enable.idempotence=true`; since 4.0 `linger.ms=5`; 2.x clients still default to `acks=1`. Set them explicitly and keep clients up to date.
- Java client 4.x defaults (Kafka 4.4 docs): producer `acks=all`, `enable.idempotence=true`, `linger.ms=5`, `batch.size=16384`, `compression.type=none`, `delivery.timeout.ms=120000`, `request.timeout.ms=30000`, `buffer.memory=33554432` (32 MB), `max.block.ms=60000`; consumer `enable.auto.commit=true`, `auto.commit.interval.ms=5000`, `group.protocol=classic`, `partition.assignment.strategy` = `RangeAssignor`, `CooperativeStickyAssignor`.
- Kafka 4.0 runs **KRaft only**; ZooKeeper is gone. Brokers need Java 17, clients Java 11; clients and brokers older than 2.1 are no longer supported (KIP-896), so upgrade clients before the cluster.
- **Throughput bands**: low under 10K messages/s, moderate 10K–100K, high 100K–1M.
- The values in the tables are **starting points**: benchmark, monitor, tune.
- Availability also relies on fast failure detection (small `session.timeout.ms`).
- Picture it like choosing how to ship a parcel: signed-for delivery (durability), a truck that leaves only when full (throughput), or a motorbike courier right now (latency). No service is cheapest, fastest and safest at once.
::::

## 3. Mental model

**Key idea:** rank the four goals per flow, pick one configuration "profile", keep safe defaults on the broker and override per topic.

| Profile | Use when | Don't use when |
| --- | --- | --- |
| Durability: `acks=all`, idempotence, RF 3, min ISR 2, unclean off | money, orders, ledgers | you'd rather lose data than ever stop writes |
| Throughput: `linger.ms` 20–50, large `batch.size`, `zstd`, many partitions | logs, clickstream, warehouse loading | each message must arrive within a few ms |
| Latency: `linger.ms=0`, `fetch.min.bytes=1` | notifications, interactive flows | heavy load where requests are the cost |
| Availability: min ISR 1, unclean on | metrics, logs that tolerate loss | anything you already told a user "succeeded" |
| 1 partition | total ordering, small load | chosen "to be safe": only one consumer works |

Rules that keep you safe: one profile per flow; broker defaults follow the strictest flow; change one setting at a time and measure.

::::deep[Topics and brokers: RF, min ISR, expired offsets, ELR, partition count]
- `replication.factor=3`: survives one broker failure. `min.insync.replicas=2`: goes with `acks=all`.
- `unclean.leader.election.enable`: `false` for durability, `true` for availability; can be overridden per topic.
- `auto.create.topics.enable=false`: a typo in a topic name doesn't create a 1-partition, RF-1 topic.
- `offsets.retention.minutes` around a month (default 7 days): a group idle for longer loses its offsets.
- Partitions: 1 partition gives total ordering but only one consumer works; with many, ordering holds only **per key**, which is usually enough.

| Scope | Setting | Suggestion | Why |
| --- | --- | --- | --- |
| Topic | `partitions` | 1 if you need total ordering; more for throughput | See the formula in post 2 |
| Topic | `replication.factor` | 3 | Survives one broker failure |
| Topic | `min.insync.replicas` | 2 | Goes with `acks=all` |
| Topic | `compression.type` | `producer` | The broker keeps batches as-is, no recompression |
| Broker | `auto.create.topics.enable` | `false` | A typo in a topic name doesn't create a 1-partition, RF-1 topic |
| Broker | `num.replica.fetchers` | 1 (default), 2–4 for latency | More replica fetcher threads, faster commits when many partitions sit between a pair of brokers |
| Broker | `num.io.threads` / `num.network.threads` | 16 / 8 | Depends on cores and disks (defaults 8 / 3) |
| Broker | `unclean.leader.election.enable` | `false` (durability) / `true` (availability) | Can be overridden per topic |
| Broker | `broker.rack` | Per rack/AZ | Replicas get spread across racks |
| Broker | `offsets.retention.minutes` | 43,800 (about a month) | Default 10,080 (7 days); a group idle longer loses its offsets and falls back to `auto.offset.reset` |
| Broker | `log.flush.interval.messages` | Default (no forced flush) | Lower is more durable at a huge throughput cost |

**Eligible Leader Replicas (ELR, KIP-966)**: available since Kafka 4.0, on by default for new clusters since 4.1. The controller tracks replicas outside the ISR that are still safe to elect, and picks leaders in the order ISR → ELR → last known leader. With ELR on, the broker-level `min.insync.replicas` is dropped: set it at cluster level or per topic.

:::pitfall[A group idle longer than `offsets.retention.minutes` loses its offsets and rereads or skips data]{level=mid}
The committed offsets of a group with no active consumers are deleted after `offsets.retention.minutes` (7 days by default). A monthly batch job, or a service switched off for two weeks, comes back and applies `auto.offset.reset`: `earliest` reprocesses the whole retention window, `latest` silently skips everything produced while it was away. Raise `offsets.retention.minutes` (a common suggestion is about a month) and monitor inactive groups.
:::

:::tradeoff[One partition for total ordering, or many partitions for throughput]{level=senior}
- **1 partition**: every record has a single order, but only one consumer in the group does any work and throughput is capped by one broker.
- **Many partitions**: parallelism and high throughput, with ordering only **per key**. Most business flows only need per-entity order (per account, per order), so picking the right key is enough.
- Only choose 1 partition when you truly need total ordering and the load is small (say, a stream of configuration commands); don't choose it "just to be safe".
:::
::::

::::deep[Case study: two configurations for two systems]
Two flows on one cluster can need almost opposite configurations. (A) wallet transactions, ~2,000 messages/s, must never be lost. (B) app clickstream, 150,000 events/s at peak; losing a few events and being minutes late is fine.

| | (A) Wallet transactions | (B) Clickstream |
| --- | --- | --- |
| Ranking | durability > availability > latency > throughput | throughput > availability > durability > latency |
| Producer `acks` | `all` | `1` |
| `enable.idempotence` | `true` | `false` (goes with `acks=1`; rare duplicates accepted) |
| `linger.ms` / `batch.size` | 5 / 16 KB | 50 / 128 KB |
| `compression.type` | `lz4` | `zstd` |
| Topic partitions | 12, key = `account_id` | 48, no key (sticky) |
| RF / `min.insync.replicas` | 3 / 2 | 3 / 1 |
| `unclean.leader.election.enable` | `false` | `true` |
| Consumer commit | Auto-commit off, commit after an idempotent DB write | Auto-commit or per-batch commit |
| `fetch.min.bytes` | 1 | 100,000 |
| Retention | 30 days (reconciliation, replay) | 3 days |
| Risk | Two brokers down stops writes: alert on `UnderMinIsrPartitionCount > 0` | Unclean leader election can lose records |
| **Consumer lag** threshold | Seconds | Minutes |

- (A) stopping writes when two brokers die at once is deliberate, so you need the alert and a runbook.
- (B) can lose records on an unclean leader election, so analytics numbers may be slightly off.
- **Consumer lag**: how many messages the consumer hasn't caught up on.

:::pitfall[One configuration for every topic is the wrong configuration for at least one of them]{level=mid}
Broker defaults set for the transaction flow (min ISR 2, unclean off) make clickstream stop ingesting during an incident; defaults set for clickstream put transactions at risk. Keep safe defaults on the broker, override per topic (`kafka-configs --alter --entity-type topics`) for throughput-first flows, and give each flow its own producer config. Write down why each value was chosen in the design doc so nobody "optimises" it by mistake later.
:::
::::

::::deep[Benchmark, monitor, tune: commands and metric list]
Measure with real data, watch the right metrics, change one setting at a time.

| Step | What to do |
| --- | --- |
| 1. Benchmark | `kafka-producer-perf-test`, `kafka-consumer-perf-test` with real message sizes; measure p99 latency |
| 2. Monitor | Consumer lag, `UnderMinIsrPartitionCount`, `OfflinePartitionsCount`, `record-error-rate`, rebalance counts |
| 3. Tune | One setting at a time, record the results |

- Command: `kafka-producer-perf-test --topic t --num-records 1000000 --record-size 1024 --throughput -1 --producer-props acks=all linger.ms=10`. Measure p99 latency, not just average throughput.
- Broker: `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`, `OfflinePartitionsCount`; request latency (`RequestMetrics` for produce/fetch).
- Producer: `record-error-rate`, `request-latency-avg`, `batch-size-avg`, `compression-rate-avg`.
- Consumer lag per group/partition.
::::

## 4. In Java and Spring Boot

**Key idea:** set the few keys that decide the trade-off explicitly; let the Spring Kafka container commit offsets and wire a DLT for failed messages.

A wallet service that prioritises durability (Spring Boot maps `spring.kafka.*` onto the client; Spring Boot 3 and 4 use the same keys):

```yaml
spring:
  kafka:
    bootstrap-servers: kafka1:9092,kafka2:9092,kafka3:9092
    producer:
      acks: all
      compression-type: lz4
      batch-size: 32768
      properties:
        enable.idempotence: true
        linger.ms: 10
        max.in.flight.requests.per.connection: 5
        delivery.timeout.ms: 60000
    consumer:
      group-id: wallet-balance
      auto-offset-reset: earliest
      enable-auto-commit: false
      max-poll-records: 200
      properties:
        partition.assignment.strategy: org.apache.kafka.clients.consumer.CooperativeStickyAssignor
    listener:
      ack-mode: record        # commit after each successfully processed record
      concurrency: 3          # 3 consumers per instance; total consumers shouldn't exceed partitions
```

**DLT** (dead letter topic): holds messages that still fail after all retries. Without one, `DefaultErrorHandler` retries 9 times and then **drops** the record. `KafkaTemplate.send()` is asynchronous: catch errors in `whenComplete`, not with `try/catch`.

Other stacks: librdkafka-based clients (Go `confluent-kafka-go`, .NET `Confluent.Kafka`, Python) use nearly the same key names, but their defaults can differ from the Java client's; read the defaults of the exact library you use.

::::deep[Producer: the full table and the `delivery.timeout.ms` trap]
`acks` and idempotence decide durability; `linger.ms`, `batch.size` and compression decide throughput versus latency. `linger.ms` is how long the producer waits to fill a batch; a full batch is sent immediately.

| Setting | Throughput | Latency | Durability | Notes |
| --- | --- | --- | --- | --- |
| `acks` | `1` | `1` | `all` | Default `all` since 3.0 |
| `enable.idempotence` | `false` | `false` | `true` | Requires `acks=all`; left at default with `acks=1` the client disables it silently, explicitly `true` with `acks=1` is a config error |
| `retries` / `delivery.timeout.ms` | default | low | default or per SLA | Control it with `delivery.timeout.ms` (default 120 s) and leave `retries` at its default |
| `linger.ms` | 20 | 0 | 5–10 | A common suggestion: 0 / 8 / 20 for latency / moderate / throughput |
| `batch.size` | 32768–65536 | 16384 | 16384 | A full batch is sent immediately |
| `compression.type` | `zstd` | `none` or `lz4` | `lz4` | `lz4` is the balanced choice |
| `max.in.flight.requests.per.connection` | 5 | 5 | 5 | 5 is the maximum that keeps ordering with idempotence |
| `buffer.memory` | raise (64–128 MB) | default | default | When full, `send` blocks up to `max.block.ms` |
| Partitioner | default | default | default | No key: uniform sticky; with a key: murmur2 |

:::pitfall[`delivery.timeout.ms` must be at least `linger.ms` + `request.timeout.ms`]{level=mid}
To fail fast, people set `delivery.timeout.ms=30000`. With the default `request.timeout.ms` of 30,000 and `linger.ms=10`, the producer **won't even start**: `ConfigException: delivery.timeout.ms should be equal to or larger than linger.ms + request.timeout.ms` (I hit this running the lab with client 4.1).

For a short timeout, lower both, e.g. `request.timeout.ms=10000` and `delivery.timeout.ms=15000`. `delivery.timeout.ms` bounds the send plus all of its retries.
:::

Durability settings only help if the code actually sees send failures:

- `KafkaTemplate.send()` is asynchronous: errors (expired `delivery.timeout.ms`, `NotEnoughReplicasException`) live in the returned `CompletableFuture`, so a `try/catch` around `send()` never catches them; handle them in `whenComplete`.
- When the event goes with a DB write, `acks=all` doesn't save you from a dual write (writing to two places where one can fail): you need a transactional outbox.
::::

::::deep[Consumer: offset commits, auto-commit, rebalancing, KIP-848 and share groups]
The most important decision is when to commit offsets; then a per-service `group.id` and a cooperative assignor. **Offset**: how far a group has read in a partition. **Rebalance**: the group redistributing partitions when a consumer joins, leaves or dies.

- A per-service `group.id` (e.g. `wallet-balance`): two services sharing a group **split** the messages.
- `enable.auto.commit=false` for important data (a common suggestion is `true`).
- `auto.offset.reset` only applies when the group **has no committed offset** or it has expired.
- `max.poll.interval.ms` (5 minutes by default): processing one batch for longer gets the consumer kicked out of the group.

:::pitfall[Auto-commit can both lose and duplicate messages]{level=senior}
Auto-commit commits the offsets **of records already returned by `poll`** every `auto.commit.interval.ms` (5 s).

| Processing | On crash |
| --- | --- |
| Synchronously inside the poll loop | Reprocesses up to 5 s of data (**duplicates**) |
| Handed to a thread pool, then `poll` again | Offsets committed before work finished: **lost** |

For payments: disable auto-commit and commit after an idempotent write.
:::

| Rebalance | How it runs | Effect |
| --- | --- | --- |
| **Eager** (`RangeAssignor`, `RoundRobinAssignor`) | Every consumer revokes all its partitions | The whole group stops |
| **Cooperative** (`CooperativeStickyAssignor`) | Only partitions changing owner are revoked, over two rounds | The rest keep running |

| Setting | Suggestion | Notes |
| --- | --- | --- |
| `group.id` | A specific per-service name, e.g. `wallet-balance` | Two services sharing a group **split** messages instead of each getting all of them |
| `enable.auto.commit` | Often suggested as `true`; for important data use `false` and commit after processing | See the pitfall above |
| `auto.offset.reset` | `latest` or `earliest` | Only applies when the group **has no committed offset** or the offset has expired; 4.x clients also accept `none` and `by_duration:PnDTnHnMn.nS` |
| `partition.assignment.strategy` | `CooperativeStickyAssignor` | Incremental rebalancing, the whole group doesn't stop |
| `fetch.min.bytes` | 1 (latency) / 50,000 (throughput) | Works with `fetch.max.wait.ms` (500 ms default) |
| `receive.buffer.bytes` | 1 MB, or 4 MB if memory allows | Helps on high-latency links between consumer and broker |
| `session.timeout.ms` | 45,000 (default since 3.0) | Lower detects dead consumers faster (availability) but risks false rebalances on long GC pauses |
| `max.poll.interval.ms` / `max.poll.records` | 300,000 / 500 (defaults) | Processing one batch for longer than this gets the consumer kicked out of the group |

Checking `auto.offset.reset` on the lab: topic `payments` already held 12 records. A new group with `latest` read 0 of them, a new group with `earliest` read all 12. The plain consumer below, run a second time with `earliest`, processed 0 records, because the group had committed offsets so `auto.offset.reset` no longer applied.

Auto-commit (`enable.auto.commit=true`) commits during a later `poll` or on close. Instead of committing yourself, you can let the Spring Kafka container commit.

Eager is "stop-the-world": even unaffected consumers stop. The client default still lists `RangeAssignor` (eager) before `CooperativeStickyAssignor`, so you have to declare cooperative yourself. Cooperative means far less disruption during rolling deploys or autoscaling, at the cost of two rounds. Switching a live group from eager to cooperative takes two rolling deploys (first list both assignors, then drop the old one).

:::til[Kafka 4.0 ships a new consumer group protocol (KIP-848)]{level=senior}
Since Kafka 4.0 the new rebalance protocol is GA: set `group.protocol=consumer` on the client (the brokers must be 4.0+ too). 4.x clients still default to `classic`, so you have to opt in.

Partition assignment moves to the broker, rebalances are incremental by default and there's no group-wide synchronisation barrier. The assignor is picked with `group.remote.assignor`, and `partition.assignment.strategy` is no longer used. With client 4.1, setting `session.timeout.ms`, `heartbeat.interval.ms` or `partition.assignment.strategy` together with `group.protocol=consumer` makes the consumer throw `ConfigException` at startup ([verified in the consumer group post](/en/posts/kafka-consumer-group-rebalance-va-liveness)). With both cluster and clients on 4.x, try it before fine-tuning the old assignors.
:::

**Share groups** (KIP-932, "Queues for Kafka"): preview in 4.1, production-ready since 4.2. Several consumers (`KafkaShareConsumer`) read the same partition and acknowledge record by record, so the consumer count is no longer capped by the partition count, but per-partition ordering is gone. They suit work queues where "each job runs once, order doesn't matter"; a wallet balance flow still needs a regular consumer group.
::::

::::deep[Listener, error handler with a DLT, and the plain Java consumer that ran]
```java
@Component
class BalanceListener {
    private final BalanceService balances;
    BalanceListener(BalanceService balances) { this.balances = balances; }

    @KafkaListener(topics = "wallet-transactions")
    void on(ConsumerRecord<String, TransactionEvent> record) {
        balances.apply(record.value());   // idempotent: unique on event id in the DB
    }
}

@Configuration
class KafkaErrorConfig {
    @Bean
    DefaultErrorHandler errorHandler(KafkaTemplate<Object, Object> template) {
        var recoverer = new DeadLetterPublishingRecoverer(template);   // publishes to <topic>.DLT by default
        var backOff = new ExponentialBackOffWithMaxRetries(5);          // bounded, never retry forever
        backOff.setInitialInterval(500);
        backOff.setMultiplier(2.0);
        var handler = new DefaultErrorHandler(recoverer, backOff);
        handler.addNotRetryableExceptions(InvalidTransactionException.class); // business error: straight to DLT
        return handler;
    }
}
```

The Spring code above wasn't run: the lab only used the plain Java client, and malformed messages also need an `ErrorHandlingDeserializer` configured to reach the DLT. The same idea with a plain consumer, which did run, is below: auto-commit off, `commitSync` only after processing, shut down with `wakeup()`.

```java
props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);
props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
props.put(ConsumerConfig.PARTITION_ASSIGNMENT_STRATEGY_CONFIG, CooperativeStickyAssignor.class.getName());

var consumer = new KafkaConsumer<String, String>(props);
Runtime.getRuntime().addShutdownHook(new Thread(consumer::wakeup)); // poll() throws WakeupException
try {
    consumer.subscribe(List.of("payments"));
    while (true) {
        var records = consumer.poll(Duration.ofMillis(500));
        for (var r : records) applyToBalance(r);   // idempotent
        if (!records.isEmpty()) consumer.commitSync();   // at-least-once
    }
} catch (WakeupException e) {
    // shutting down
} finally {
    consumer.close();
}
```

:::pitfall[In Spring Kafka, `enable.auto.commit` defaults to false and the container commits]{level=mid}
Generic guides recommend `enable.auto.commit=true`, but Spring Kafka (since 2.3) sets it to `false` unless you declare it. The container commits according to `AckMode` (default `BATCH`: commit once the listener has processed the whole batch from one `poll`). Turning auto-commit on takes you back to time-based commits and loses that control.

A second trap: `DefaultErrorHandler` by default retries 9 times with no delay and then **logs and skips** the record. Without a `DeadLetterPublishingRecoverer`, failed messages silently disappear.
:::

**A consumer that neither loses nor double-counts** (at-least-once plus an idempotent consumer):

- **No loss**: disable auto-commit and commit offsets only after the DB write succeeds (the plain consumer above, or Spring with `ack-mode: record`).
- **No double-counting**: a crash after the DB write but before the offset commit means the record is redelivered, so the DB write must be idempotent. In **one DB transaction**: `INSERT INTO processed_event(event_id) VALUES (?) ON CONFLICT DO NOTHING`. If no row was inserted, the record was already applied, so skip it; otherwise update the balance.

That's at-least-once delivery plus an idempotent consumer, i.e. an exactly-once effect. Alternative: store the offset in the same DB transaction and `seek` to it when partitions are assigned.
::::

::::deep[Lab: a 3-broker KRaft cluster with docker compose]
Bring up 3 KRaft brokers (no ZooKeeper), stop one, and watch the ISR shrink while `acks` and min ISR decide whether writes succeed. Image `confluentinc/cp-kafka:7.5.3` (Kafka 3.5), every node both broker and controller (production should run dedicated controllers).

KRaft: Kafka manages its own metadata. Docker compose creates and tears down clusters quickly, isolates resources and runs anywhere.

Repeat the `kafka1` block for `kafka2` and `kafka3`, changing `KAFKA_NODE_ID`, `container_name`, hostname and the ports 19093 and 19094:

```yaml
services:
  kafka1:
    image: confluentinc/cp-kafka:7.5.3
    container_name: kafka1
    hostname: kafka1
    ports: ["19092:19092"]
    environment:
      CLUSTER_ID: "MkU3OEVBNTcwNTJENDM2Qk"
      KAFKA_NODE_ID: 1
      KAFKA_PROCESS_ROLES: "broker,controller"
      KAFKA_CONTROLLER_QUORUM_VOTERS: "1@kafka1:29093,2@kafka2:29093,3@kafka3:29093"
      KAFKA_LISTENERS: "INTERNAL://:29092,CONTROLLER://:29093,EXTERNAL://:19092"
      KAFKA_ADVERTISED_LISTENERS: "INTERNAL://kafka1:29092,EXTERNAL://localhost:19092"
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: "INTERNAL:PLAINTEXT,CONTROLLER:PLAINTEXT,EXTERNAL:PLAINTEXT"
      KAFKA_INTER_BROKER_LISTENER_NAME: "INTERNAL"
      KAFKA_CONTROLLER_LISTENER_NAMES: "CONTROLLER"
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: "false"
      KAFKA_DEFAULT_REPLICATION_FACTOR: 3
      KAFKA_MIN_INSYNC_REPLICAS: 2
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 3
      KAFKA_UNCLEAN_LEADER_ELECTION_ENABLE: "false"
```

```bash
docker compose up -d
docker exec kafka1 kafka-topics --bootstrap-server kafka1:29092 \
  --create --topic payments --partitions 6 --replication-factor 3 --config min.insync.replicas=2
docker exec kafka1 kafka-topics --bootstrap-server kafka1:29092 --describe --topic payments
docker stop kafka3        # watch the ISR shrink, then try sending with acks=all and acks=1
docker exec kafka1 kafka-consumer-groups --bootstrap-server kafka1:29092 --describe --group wallet-balance
```

Running on Kafka 4.x: `controller.quorum.voters` (`KAFKA_CONTROLLER_QUORUM_VOTERS`) still works, but the docs call it the old way, a static quorum. New clusters should use `controller.quorum.bootstrap.servers` with a dynamic quorum (KIP-853, since 3.9), with the voter set fixed at format time by `--standalone` or `--initial-controllers`. The `apache/kafka` image takes similar `KAFKA_*` environment variables, but its CLI lives under `/opt/kafka/bin/*.sh`. I haven't rerun this lab on 4.x; measurements on Kafka 4.3 are in [the producer internals post](/en/posts/kafka-producer-ben-trong) and [the consumer group post](/en/posts/kafka-consumer-group-rebalance-va-liveness).
::::

## 5. Working with AI

**Key idea:** AI writes Kafka config that looks reasonable and runs on a dev laptop; you check the version-specific defaults, where errors go, and when offsets are committed.

**Hand to the AI:** bringing up a 3-broker docker compose, scripting `kafka-producer-perf-test` across several configs, boiling `kafka-configs --describe` for every topic down to a table.

**Check yourself in AI-written code:**

- [ ] Every producer writing to an important topic has `acks=all` and idempotence; no service is left on `acks=1`.
- [ ] `delivery.timeout.ms` ≥ `linger.ms` + `request.timeout.ms`.
- [ ] No auto-commit combined with `@Async`, a thread pool or a `CompletableFuture` in the listener.
- [ ] There's a `DeadLetterPublishingRecoverer` and bounded retries.
- [ ] Important topics: RF 3, `min.insync.replicas=2`, unclean `false` (check with `kafka-configs --describe`, don't trust the description).
- [ ] With `group.protocol=consumer`, the client no longer sets `session.timeout.ms`, `heartbeat.interval.ms` or `partition.assignment.strategy`.
- [ ] Any default the AI mentions matches the `kafka-clients` version in `pom.xml` (e.g. `linger.ms` 0 or 5).

**Sample prompt:**

```text
Here are the Kafka application.yml and listener of a wallet service, kafka-clients 4.1, a Kafka 4.3 cluster, 3 brokers.
1. Rank throughput, latency, durability and availability for this flow and say why.
2. For each key, give the value set, the default for this exact client version, and what happens if left at default.
3. Point out every path that loses an acked record or commits an offset before processing finishes.
4. List the kafka-configs commands to check RF, min.insync.replicas and unclean election for the topic.
Don't change anything until I agree with that list.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: review AI-written config, choose between suggestions, read an incident.

### Exercise 1: Review a "never lose a message" config

An AI generated the config below for a wallet service, described as "durable, never loses a message, fails fast". The listener calls `executor.submit(() -> balances.apply(event))` and returns immediately. Find the bugs and fix them.

```yaml
producer:
  acks: all
  properties:
    enable.idempotence: true
    linger.ms: 10
    delivery.timeout.ms: 30000
consumer:
  enable-auto-commit: true
```

::::deep[Solution to Exercise 1]
- `delivery.timeout.ms=30000` is less than `linger.ms` + `request.timeout.ms` (10 + 30,000): the producer throws `ConfigException` at startup. To fail fast, lower both, e.g. `request.timeout.ms=10000`, `delivery.timeout.ms=15000`.
- `enable-auto-commit: true` with processing on an executor: the offset is committed before `apply` finishes, so a pod crash loses records. Turn auto-commit off, process synchronously in the listener, `ack-mode: record`, idempotent DB write.
- No error handler with a DLT: `DefaultErrorHandler` retries 9 times and then drops the record.
- "Durable" also depends on the topic: check RF 3, `min.insync.replicas=2`, unclean `false`; the producer can't decide those.
::::

### Exercise 2: Choose among the AI's suggestions

Three systems: (a) marketing push notifications; (b) syncing orders to the warehouse system; (c) shipping application logs to a log search system. The AI suggests the same durability config for all three. How do you rank the four goals, and which `acks`, `min.insync.replicas`, `linger.ms`, `compression.type` and unclean election do you pick for each?

::::deep[Solution to Exercise 2]
- (a) Marketing notifications: latency > availability > throughput > durability (losing one notification is fine; arriving 10 minutes late kills the promotion). `acks=1`, min ISR 1, `linger.ms` 0–5, `lz4`, unclean `true`.
- (b) Orders to the warehouse: durability > availability > latency > throughput. `acks=all`, idempotence, min ISR 2, `linger.ms` 5, `lz4`, unclean `false`, key `order_id`, consumers commit after processing.
- (c) Application logs: throughput > availability > latency > durability. `acks=1`, min ISR 1, `linger.ms` 20–50, a large `batch.size`, `zstd`, unclean `true`.
::::

### Exercise 3: Read a broker-loss incident

A 3-broker cluster, two RF=3 topics: `payments` (`min.insync.replicas=2`) and `strict` (`min.insync.replicas=3`). One broker stops. Dashboard: `UnderMinIsrPartitionCount` > 0; service A (`acks=all`) reports timeouts after 2 minutes, service B (`acks=1`) keeps writing. Which topic is affected, what's the root error, and why does the app only see a timeout?

::::deep[Solution to Exercise 3: my actual lab results]
- The min ISR 2 topic: both `acks=all` and `acks=1` write fine.
- The min ISR 3 topic: `acks=1` writes, `acks=all` fails. The application gets `TimeoutException: Expiring 1 record(s)` after `delivery.timeout.ms`, because `NotEnoughReplicasException` is retried automatically.
- `--describe` shows `Isr: 1,2`. After restarting the broker the ISR returns to `1,2,3` within seconds.
- Right now: restart the broker. Long term: `min.insync.replicas=3` with RF 3 stops writes on every rolling restart, so lower it to 2. Service B "still writing" doesn't mean it's safe: `acks=1` ignores min ISR.
::::

::::deep[References]
- [Kafka 4.4: producer configs](https://kafka.apache.org/44/configuration/producer-configs/) (defaults for `acks`, `enable.idempotence`, `linger.ms` changed from 0 to 5 in 4.0, `batch.size`).
- [Kafka 4.4: consumer configs](https://kafka.apache.org/44/configuration/consumer-configs/) (`group.protocol` defaults to `classic`, `auto.offset.reset`, default assignors).
- [Kafka 4.4: broker configs](https://kafka.apache.org/44/configuration/broker-configs/) (`controller.quorum.voters` and `controller.quorum.bootstrap.servers`, `offsets.retention.minutes`).
- [Kafka: upgrade notes 4.0–4.4](https://kafka.apache.org/44/getting-started/upgrade/) (KRaft only, KIP-848 GA, KIP-896, ELR, share groups).
- [Kafka 4.4: Eligible Leader Replicas](https://kafka.apache.org/44/operations/eligible-leader-replicas/).
- [Apache Kafka 4.2.0 release announcement](https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/) (share groups production-ready).
::::

## Remember

- [ ] Rank the four goals per flow before picking `acks`, min ISR, `linger.ms`, compression and unclean election.
- [ ] Durability and availability pull against each other in `min.insync.replicas` and unclean election.
- [ ] Auto-commit duplicates with synchronous processing, loses with asynchronous; commit after an idempotent write.
- [ ] Eager stops the whole group, cooperative moves only what must move; KIP-848 in Kafka 4.0, opted into with `group.protocol=consumer`.
- [ ] Safe defaults on brokers, override per topic; set values explicitly since defaults change by version.
- [ ] Spring Kafka needs an error handler with a DLT; benchmark, monitor lag, change one setting at a time.
- [ ] Review AI-written Kafka config with the checklist in section 5, checking defaults against the exact client version.

## Useful phrases for interviews

- "Before touching any setting, I rank throughput, latency, durability and availability for that specific flow."
- "For the ledger we accept that the topic stops taking writes if two brokers die — durability ranks above availability."
- "Defaults changed in Kafka 3.0 and 4.0, so we set `acks`, idempotence and `linger.ms` explicitly."
- "We commit offsets only after the database write, and the write itself is idempotent."
- "Auto-commit is only at-least-once if processing finishes inside the poll loop."
- "Cooperative rebalancing means a rolling deploy doesn't stop the whole consumer group."
- "We keep safe defaults on the brokers and override them per topic for the throughput-first pipelines."
- "These numbers are a starting point — we benchmark with real payloads, monitor lag and tune one setting at a time."
