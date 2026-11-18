---
title: "Tuning Kafka for your goal: throughput, latency, durability, availability"
description: "No configuration maxes out all four goals: rank throughput, latency, durability and availability first (a financial system differs from an ingestion pipeline), then pick producer, consumer, topic and broker values; plus Spring Boot 3, the auto-commit trap, CooperativeSticky, partition counts and a 3-broker KRaft docker compose lab."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [kafka, producer-config, consumer-config, offset-commit, spring-kafka, durability]
---

> **Kafka and message brokers** series: [1. Message brokers: four problems with request-response and how to choose a broker](/en/posts/message-broker-va-cach-chon) · [2. Why Kafka is fast and durable: the log, zero-copy, batching and replication](/en/posts/kafka-vi-sao-nhanh-va-ben) · **3. Tuning Kafka for your goal: throughput, latency, durability, availability** · [4. Case study: a synchronous fraud check over Kafka and Redis — good idea or not?](/en/posts/kafka-request-reply-case-study) · [5. CCDAK review: 40 Kafka questions worth remembering](/en/posts/on-thi-ccdak)

Kafka has hundreds of settings, and their defaults are a generic middle ground. To configure it well, the first question isn't "what should `linger.ms` be" but "what does this system prioritise": **throughput, latency, durability or availability**. The four pull in different directions; you can't max them all at once.

This post goes from ranking your goals, through tables of suggested producer, consumer, topic and broker values, to a Spring Boot 3 configuration and a 3-broker lab to check things yourself. Read [post 2](/en/posts/kafka-vi-sao-nhanh-va-ben) first for ISR, `acks` and batching.

## 1. Rank your goals before touching any setting

| Goal | Meaning | Settings that pull towards it |
| --- | --- | --- |
| **Throughput** | How many MB or messages per second | Large `linger.ms`, large `batch.size`, compression, `acks=1`, more partitions |
| **Latency** | How long one message takes from producer to consumer | `linger.ms=0`, no or light compression, `fetch.min.bytes=1` |
| **Durability** | An acknowledged record is never lost | `acks=all`, RF=3, `min.insync.replicas=2`, idempotence, unclean election off |
| **Availability** | The system keeps accepting reads/writes when nodes die | Low min ISR, unclean election on, fast failure detection (small `session.timeout.ms`) |

Two examples from the course material:

- **A financial system**: durability > availability > latency > throughput. Better to stop accepting transactions for a few seconds than to lose one that was reported as successful.
- **Loading data into a warehouse**: throughput > availability > durability > latency. Hundreds of thousands of events per second; losing a few is fine, being a few minutes late is fine.

Priorities can change over time: an ingestion pipeline that only fed reports may later be used to compute commissions, and then durability moves to the top.

:::tradeoff[Durability and availability pull against each other in `min.insync.replicas` and unclean election]{level=senior}
- Favour **durability**: `min.insync.replicas=2` (with RF=3) and `unclean.leader.election.enable=false`. When the ISR shrinks to 1, or only a lagging replica is left, the partition **stops accepting writes** or goes offline, but no acknowledged record is lost.
- Favour **availability**: `min.insync.replicas=1` and allow unclean election. The partition almost always accepts writes, but an acknowledged record may live on one machine only and can be lost when a lagging replica becomes leader.
- There's no universally right value. Decide with a business question: what does losing one record cost, and what does a minute without writes cost?
:::

Three general notes before the tables:

1. **Defaults differ by client version.** Since Kafka 3.0 the producer defaults to `acks=all` and `enable.idempotence=true`; since 4.0 `linger.ms` defaults to 5. A service on a 2.x client defaults to `acks=1`. Always set the important settings explicitly, and keep clients up to date.
2. **Throughput bands** used in the tables: low under 10K messages/s, moderate 10K–100K, high 100K–1M.
3. The values below are **starting points, not answers**: **benchmark, monitor, tune**.

## 2. Producer

| Setting | Throughput | Latency | Durability | Notes |
| --- | --- | --- | --- | --- |
| `acks` | `1` | `1` | `all` | Default `all` since 3.0 |
| `enable.idempotence` | `false` | `false` | `true` | Requires `acks=all`; left at default with `acks=1` the client disables it silently, explicitly `true` with `acks=1` is a config error |
| `retries` / `delivery.timeout.ms` | default | low | default or per SLA | Control it with `delivery.timeout.ms` (default 120 s) and leave `retries` at its default |
| `linger.ms` | 20 | 0 | 5–10 | The course doc suggests 0 / 8 / 20 for latency / moderate / throughput |
| `batch.size` | 32768–65536 | 16384 | 16384 | A full batch is sent immediately |
| `compression.type` | `zstd` | `none` or `lz4` | `lz4` | `lz4` is the balanced choice |
| `max.in.flight.requests.per.connection` | 5 | 5 | 5 | 5 is the maximum that keeps ordering with idempotence |
| `buffer.memory` | raise (64–128 MB) | default | default | When full, `send` blocks up to `max.block.ms` |
| Partitioner | default | default | default | No key: uniform sticky; with a key: murmur2 |

:::pitfall[`delivery.timeout.ms` must be at least `linger.ms` + `request.timeout.ms`]{level=mid}
To fail fast, people set `delivery.timeout.ms=30000`. With the default `request.timeout.ms` of 30,000 and `linger.ms=10`, the producer **won't even start**: `ConfigException: delivery.timeout.ms should be equal to or larger than linger.ms + request.timeout.ms` (I hit this running the lab with client 4.1). For a short timeout, lower both, e.g. `request.timeout.ms=10000` and `delivery.timeout.ms=15000`, and remember `delivery.timeout.ms` bounds the send plus all of its retries.
:::

Tuning the producer for durability only helps if the code actually sees send failures. `KafkaTemplate.send()` is asynchronous: errors such as an expired `delivery.timeout.ms` or `NotEnoughReplicasException` live in the returned `CompletableFuture`, so a `try/catch` around `send()` never catches them; handle them in `whenComplete`. And when the event goes with a database write, `acks=all` doesn't save you from a dual write: you need a transactional outbox. Both are analysed on real code in [Case study: a synchronous fraud check over Kafka](/en/posts/kafka-request-reply-case-study) (the asynchronous `send()` section and the transactional outbox section).

## 3. Consumer

| Setting | Suggestion | Notes |
| --- | --- | --- |
| `group.id` | A specific per-service name, e.g. `wallet-balance` | Two services sharing a group **split** messages instead of each getting all of them |
| `enable.auto.commit` | The doc suggests `true`; for important data use `false` and commit after processing | See the pitfall below |
| `auto.offset.reset` | `latest` or `earliest` | Only applies when the group **has no committed offset** or the offset has expired |
| `partition.assignment.strategy` | `CooperativeStickyAssignor` | Incremental rebalancing, the whole group doesn't stop |
| `fetch.min.bytes` | 1 (latency) / 50,000 (throughput) | Works with `fetch.max.wait.ms` (500 ms default) |
| `receive.buffer.bytes` | 1 MB, or 4 MB if memory allows | Helps on high-latency links between consumer and broker |
| `session.timeout.ms` | 45,000 (default since 3.0) | Lower detects dead consumers faster (availability) but risks false rebalances on long GC pauses |
| `max.poll.interval.ms` / `max.poll.records` | 300,000 / 500 (defaults) | Processing one batch for longer than this gets the consumer kicked out of the group |

Checking `auto.offset.reset` on the lab: topic `payments` already held 12 records; a new group with `latest` read 0 of them, a new group with `earliest` read all 12. The consumer in section 5, run a second time with `earliest`, processed 0 records, because the group had committed offsets and `auto.offset.reset` no longer applied.

:::pitfall[Auto-commit can both lose and duplicate messages]{level=senior}
With `enable.auto.commit=true`, the client commits the offsets **of records already returned by `poll`** every `auto.commit.interval.ms` (5 s), during a later `poll` or on close. If you process synchronously inside the poll loop, you get at-least-once (a crash reprocesses up to 5 s of data). But if you hand records to a thread pool or an internal queue and keep polling, offsets get committed before processing finishes, and a crash **loses** those records. For payments: disable auto-commit and commit after processing (with idempotent writes), or let the Spring Kafka container commit.
:::

:::tradeoff[Eager vs cooperative rebalancing]{level=senior}
- **Eager** (`RangeAssignor`, `RoundRobinAssignor`, the old default): every rebalance makes every consumer **revoke all** its partitions and get them back. The whole group stops processing meanwhile ("stop-the-world"), even consumers that weren't affected.
- **Cooperative** (`CooperativeStickyAssignor`): only partitions that really change owner are revoked, over two rebalance rounds; the rest keep processing. Far less disruption during rolling deploys and autoscaling, at the cost of two rounds per rebalance.
- Switching a live group from eager to cooperative takes two rolling deploys (first list both assignors, then drop the old one).
:::

:::til[Kafka 4.0 ships a new consumer group protocol (KIP-848)]{level=senior}
Since Kafka 4.0 the new rebalance protocol is GA: set `group.protocol=consumer` on the client (the brokers must be 4.0+ too). Partition assignment moves to the broker side, rebalances are incremental by default and there's no group-wide synchronisation barrier; the assignor is picked with `group.remote.assignor`, and `partition.assignment.strategy` is no longer used. With both cluster and clients on 4.x, try it before fine-tuning the old assignors.
:::

## 4. Topics and brokers

| Scope | Setting | Suggestion | Why |
| --- | --- | --- | --- |
| Topic | `partitions` | 1 if you need total ordering; more for throughput | See the formula in post 2 |
| Topic | `replication.factor` | 3 | Survives one broker failure |
| Topic | `min.insync.replicas` | 2 | Goes with `acks=all` |
| Topic | `compression.type` | `producer` | The broker keeps batches as-is, no recompression |
| Broker | `auto.create.topics.enable` | `false` | A typo in a topic name doesn't create a 1-partition, RF-1 topic |
| Broker | `num.replica.fetchers` | 1 (default), 2–4 for latency | More replica fetcher threads, faster commits when many partitions sit between a pair of brokers |
| Broker | `num.io.threads` / `num.network.threads` | 16 / 8 | Depends on cores and disks |
| Broker | `unclean.leader.election.enable` | `false` (durability) / `true` (availability) | Can be overridden per topic |
| Broker | `broker.rack` | Per rack/AZ | Replicas get spread across racks |
| Broker | `offsets.retention.minutes` | 43,800 (about a month) | Default 10,080 (7 days); a group idle longer loses its offsets and falls back to `auto.offset.reset` |
| Broker | `log.flush.interval.messages` | Default (no forced flush) | Lower is more durable at a huge throughput cost |

:::pitfall[A group idle longer than `offsets.retention.minutes` loses its offsets and rereads or skips data]{level=mid}
The committed offsets of a group with no active consumers are deleted after `offsets.retention.minutes` (7 days by default). A monthly batch job, or a service switched off for two weeks, comes back without offsets and applies `auto.offset.reset`: `earliest` reprocesses the whole retention window, `latest` silently skips everything produced while it was away. Raise `offsets.retention.minutes` (the doc suggests about a month) and monitor inactive groups.
:::

:::tradeoff[One partition for total ordering, or many partitions for throughput]{level=senior}
- **1 partition**: every record has a single order, but only one consumer in the group does any work and throughput is capped by one broker.
- **Many partitions**: parallelism and high throughput, with ordering only **per key**. Most business flows only need per-entity order (per account, per order), so picking the right key is enough.
- Only choose 1 partition when you truly need total ordering and the load is small (say, a stream of configuration commands). Don't choose it "just to be safe".
:::

## 5. Spring Boot 3: configuration in `application.yml`

Spring Boot maps `spring.kafka.*` onto the client. An example for a wallet service that prioritises durability:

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

The Spring code above wasn't run (the lab only used the plain Java client; malformed messages also need an `ErrorHandlingDeserializer` configured to reach the DLT); the same idea with a plain consumer, which did run, is below: auto-commit off, `commitSync` only after processing, shut down with `wakeup()`:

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
Generic config guides recommend `enable.auto.commit=true`, but Spring Kafka (since 2.3) sets it to `false` unless you declare it, and lets the container commit according to `AckMode` (default `BATCH`: commit after the listener has processed the whole batch from one `poll`). Turning auto-commit on in Spring takes you back to time-based commits and loses that control. A second trap: `DefaultErrorHandler` by default retries 9 times with no delay and then **logs and skips** the record; without a `DeadLetterPublishingRecoverer`, failed messages silently disappear from the flow.
:::

## 6. Case study: two configurations for two systems

**Context.** One company runs two flows on the same cluster: (A) wallet transaction events, about 2,000 messages/s, where a transaction reported as successful must never be lost; (B) app clickstream, 150,000 events/s at peak, used for analytics, where losing a few events and being a few minutes late is fine.

**Ranking.** (A) durability > availability > latency > throughput. (B) throughput > availability > durability > latency.

| | (A) Wallet transactions | (B) Clickstream |
| --- | --- | --- |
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

**Risks and monitoring.** (A) stops accepting writes if two brokers die at once; that's deliberate, so alert on `UnderMinIsrPartitionCount > 0` and have a runbook. (B) can lose records on an unclean leader election; people reading the analytics should know numbers may be slightly off. Both need **consumer lag** monitoring: (A) with a threshold of seconds, (B) of minutes.

:::pitfall[One configuration for every topic is the wrong configuration for at least one of them]{level=mid}
Setting broker defaults for the transaction flow (min ISR 2, unclean off) makes clickstream stop ingesting during an incident; setting them for clickstream puts transactions at risk. Keep safe (durable) defaults on the broker and override per topic (`kafka-configs --alter --entity-type topics`) for throughput-first flows, with separate producer configs per flow. Write down why each value was chosen in the design doc so nobody "optimises" it by mistake later.
:::

## 7. Benchmark, monitor, tune

Nobody picks optimal values by reading a table. The loop:

1. **Benchmark** with real message sizes: `kafka-producer-perf-test --topic t --num-records 1000000 --record-size 1024 --throughput -1 --producer-props acks=all linger.ms=10` and `kafka-consumer-perf-test`. Measure p99 latency, not just average throughput.
2. **Monitor** the key metrics: consumer lag per group/partition; `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`, `OfflinePartitionsCount`; request latency (`RequestMetrics` for produce/fetch); producer `record-error-rate`, `request-latency-avg`, `batch-size-avg`, `compression-rate-avg`; consumer group rebalance counts.
3. **Tune** one setting at a time and record the results.

## 8. Lab: a 3-broker KRaft cluster with docker compose

The course doc uses docker compose because clusters are quick to create and tear down, resources are isolated and it runs anywhere. The file below is my own version, and it ran (image `confluentinc/cp-kafka:7.5.3`, KRaft, every node is both broker and controller; production should run dedicated controllers). Repeat the `kafka1` block for `kafka2` and `kafka3`, changing `KAFKA_NODE_ID`, `container_name`, hostname and the ports 19093 and 19094:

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

## Exercises

### Exercise 1: Rank and configure

Three systems: (a) marketing push notifications; (b) syncing orders to the warehouse system; (c) shipping application logs to a log search system. Rank the four goals for each and pick `acks`, `min.insync.replicas`, `linger.ms`, `compression.type` and unclean election.

**Solution.**

- (a) Marketing notifications: latency > availability > throughput > durability (losing one notification is fine; arriving 10 minutes late kills the promotion). `acks=1`, min ISR 1, `linger.ms` 0–5, `lz4`, unclean `true`.
- (b) Orders to the warehouse: durability > availability > latency > throughput. `acks=all`, idempotence, min ISR 2, `linger.ms` 5, `lz4`, unclean `false`, key `order_id`, consumers commit after processing.
- (c) Application logs: throughput > availability > latency > durability. `acks=1`, min ISR 1, `linger.ms` 20–50, a large `batch.size`, `zstd`, unclean `true`.

### Exercise 2: The broker-loss lab

Bring up the lab from section 8. Create two RF=3 topics, one with `min.insync.replicas=2` and one with `min.insync.replicas=3`. Stop one broker. Predict and verify: can `acks=all` and `acks=1` producers write to each topic, and what error does the application see?

**Solution.** (My actual results.) The min ISR 2 topic: both `acks=all` and `acks=1` write fine. The min ISR 3 topic: `acks=1` writes, `acks=all` fails; the application gets `TimeoutException: Expiring 1 record(s)` after `delivery.timeout.ms`, because `NotEnoughReplicasException` is retried automatically. `--describe` shows `Isr: 1,2`. After restarting the broker the ISR returns to `1,2,3` within seconds.

### Exercise 3: A consumer that neither loses nor double-counts

Write a consumer that updates wallet balances from `wallet-transactions` so that a crash at any point neither loses a transaction nor applies it twice.

**Solution.** No loss: disable auto-commit and commit offsets only after the DB write succeeds (the plain consumer in section 5, or Spring with `ack-mode: record`). No double-counting: a crash after the DB write but before the offset commit means the record is redelivered, so the DB write must be idempotent. In **one DB transaction**: `INSERT INTO processed_event(event_id) VALUES (?) ON CONFLICT DO NOTHING`; if no row was inserted, the record was already applied, so skip it; otherwise update the balance. That's at-least-once delivery plus an idempotent consumer, i.e. an exactly-once effect. (Alternative: store the offset in the same DB transaction and `seek` to it when partitions are assigned.)

## Interview questions

### Junior

:::interview[When does `auto.offset.reset` apply?]{level=junior}
Only when the consumer group has no committed offset for a partition, or the committed offset is no longer valid (expired per `offsets.retention.minutes`, or outside the retained range). `earliest` reads from the oldest retained record, `latest` reads only new records, `none` throws an exception. A group with committed offsets always resumes from them.
:::

:::interview[What are the three mandatory settings of a Kafka producer?]{level=junior}
`bootstrap.servers`, `key.serializer` and `value.serializer`. Everything else has a default, but set `acks`, `enable.idempotence`, `linger.ms` and `compression.type` explicitly, because defaults change between versions.
:::

:::interview[What happens if two different services share a `group.id`?]{level=junior}
They become one consumer group and **split** the partitions: each message goes to only one of the two services. If each service must receive every message, each needs its own `group.id`.
:::

### Mid

:::interview[How would you configure a producer for financial data?]{level=mid}
`acks=all`, `enable.idempotence=true`, `max.in.flight.requests.per.connection` ≤ 5, `delivery.timeout.ms` from the SLA (and ≥ `linger.ms` + `request.timeout.ms`), a small `linger.ms`, `lz4`, and a key on the entity that needs ordering. Topic RF=3, `min.insync.replicas=2`, unclean election off. Handle send failures in the callback, and use an outbox if the event accompanies a DB write.
:::

:::interview[Is `enable.auto.commit=true` safe?]{level=mid}
It periodically commits the offsets of records already returned by `poll`, during a later `poll`. Processing synchronously in the poll loop gives at-least-once. Processing asynchronously (a thread pool) can commit offsets before processing finishes, and a crash loses those records. For important data, disable it and commit after processing, or let the Spring Kafka container commit per `AckMode`.
:::

:::interview[Processing one batch takes 6 minutes. What happens and how do you fix it?]{level=mid}
It exceeds `max.poll.interval.ms` (5 minutes by default), so the consumer is considered dead and removed from the group, its partitions go to another consumer, the batch is reprocessed and the old consumer's commit fails. Fix it by lowering `max.poll.records`, raising `max.poll.interval.ms` to fit, or offloading the heavy work and using `pause`/`resume` on the partitions meanwhile.
:::

### Senior

:::interview[How does cooperative rebalancing differ from eager?]{level=senior}
Eager revokes every partition from every consumer and redistributes them, so the whole group stops. Cooperative (`CooperativeStickyAssignor`) only revokes the partitions that must move, over two rounds, while the rest keep running, so rolling deploys and autoscaling cause much less disruption. Kafka 4.0 adds the KIP-848 protocol (`group.protocol=consumer`), which moves assignment to the broker and makes rebalances incremental by default.
:::

:::interview[How do you choose the partition count for a new topic?]{level=senior}
Take the target throughput divided by one consumer's throughput (usually the limit) and by one producer's per-partition throughput, take the max, and add headroom for 1–2 years of growth, since you can't shrink and growing remaps keys. Weigh the cost of many partitions: open files, replication work, producer memory, leader election time. If you need total ordering and the load is small, use one partition.
:::

:::interview[Where do durability and availability conflict in Kafka's configuration?]{level=senior}
In `min.insync.replicas` (higher is more durable but stops writes sooner when nodes die), `unclean.leader.election.enable` (on recovers faster but loses records), `acks` (`all` is slower and can be refused), and `session.timeout.ms` (lower detects failures faster but triggers false rebalances). Choose per flow from its goal ranking, with safe broker defaults and per-topic overrides.
:::

:::interview[Which metrics do you monitor on a Kafka cluster?]{level=senior}
Consumer lag per group and partition (the metric that matters most to the services using it), `UnderReplicatedPartitions`, `UnderMinIsrPartitionCount`, `OfflinePartitionsCount`, active controller count, produce/fetch request latency, broker disk and network, producer error and retry rates, average batch size, and rebalance counts. Alert against each flow's SLA, not a single global threshold.
:::

## Useful phrases for interviews

- "Before touching any setting, I rank throughput, latency, durability and availability for that specific flow."
- "For the ledger we accept that the topic stops taking writes if two brokers die — durability ranks above availability."
- "Defaults changed in Kafka 3.0 and 4.0, so we set `acks`, idempotence and `linger.ms` explicitly."
- "We commit offsets only after the database write, and the write itself is idempotent."
- "Auto-commit is only at-least-once if processing finishes inside the poll loop."
- "Cooperative rebalancing means a rolling deploy doesn't stop the whole consumer group."
- "We keep safe defaults on the brokers and override them per topic for the throughput-first pipelines."
- "These numbers are a starting point — we benchmark with real payloads, monitor lag and tune one setting at a time."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
