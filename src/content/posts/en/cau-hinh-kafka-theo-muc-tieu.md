---
title: "Tuning Kafka for your goal: throughput, latency, durability, availability"
description: "An e-wallet and a stream of click data share one Kafka cluster and one configuration, and both end up with an incident. How to decide what each flow can afford to lose, and only then choose acks, linger.ms and min.insync.replicas for it."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [kafka, producer-config, consumer-config, offset-commit, spring-kafka, durability]
---

> **Kafka and message brokers** series: [1. Message brokers: four problems with request-response and how to choose a broker](/en/posts/message-broker-va-cach-chon) · [2. Why Kafka is fast and durable: the log, zero-copy, batching and replication](/en/posts/kafka-vi-sao-nhanh-va-ben) · **3. Tuning Kafka for your goal: throughput, latency, durability, availability**

:::summary
No Kafka configuration is the most durable, the fastest and always accepting writes at the same time. For each flow, decide first whether you would rather stop writing or lose a few records, and pick the numbers after that. Money needs `acks=all`, three replicas, `min.insync.replicas=2` and offsets committed after the work is done. Click data can be loosened so it carries more.
:::

::::sheet
### Ranking throughput, latency, durability, availability
No Kafka configuration maximises all four goals at once, so rank them for each flow.

- Financial transactions: durability > availability > latency > throughput
- Data warehouse ingestion: throughput > availability > durability > latency
- When the data gets a new use, rank the goals again.

### Producer settings: acks, linger.ms, compression.type
Most trade-offs are in the producer. **`linger.ms`** is how long it waits to add more records to a batch before sending.

| Setting | Throughput | Durability |
| --- | --- | --- |
| `acks` | `1` | `all` |
| `linger.ms` | 20–50 | 5–10 |
| `compression.type` | `zstd` | `lz4` |
| idempotence | `false` | `true` |

### The trade-off of acks=all and min.insync.replicas=2
With three replicas, **`min.insync.replicas=2`** and unclean election off, losing one broker loses no acked record. In exchange, the partition stops accepting writes when two brokers are down.

```mermaid
flowchart TD
  A["Producer acks=all"] --> B{"ISR still ≥ 2?"}
  B -->|yes| C["Write succeeds, nothing lost"]
  B -->|no| D["NotEnoughReplicas: writes stop"]
```

### Committing offsets after the consumer finishes
If you commit after processing, a crashed consumer rereads the record. Give each service its own `group.id` and use a cooperative assignor so a rebalance doesn't stop the whole group.

```mermaid
flowchart TD
  P["poll"] --> X["Process, idempotent DB write"]
  X --> C["Commit offset"]
  C --> P
  X -.->|crash before commit| R["Reread: duplicate, not lost"]
```

### Topic settings for wallet transactions and clickstream
Two flows may need opposite settings. Put safe defaults on the brokers, then loosen individual topics.

| | Wallet transactions | Clickstream |
| --- | --- | --- |
| min ISR | 2 | 1 |
| Unclean election | `false` | `true` |
| Partitions | 12, key `account_id` | 48, no key |

### Remember
- Write values in the file, because Kafka 3.0 and 4.0 changed the defaults.
- Kafka only keeps the order of records with the same key.
- Spring Kafka needs a dead letter topic (DLT) to keep failed records.
- Change one parameter at a time, then measure again.
### Interview points
- Which settings avoid losing messages? → `acks=all`, idempotence, three replicas, min ISR 2.
- When is auto-commit dangerous? → When another thread does the work, offsets are committed before it finishes.
- How do eager and cooperative rebalances differ? → Eager stops the whole group, cooperative stops only partitions that move.
### Common mistakes
- Using one configuration for every topic.
- Relying on `try/catch` around `send()`, while broker errors arrive in the `CompletableFuture`.
- Having no DLT, so `DefaultErrorHandler` retries 9 times, then drops the record.
::::

One Kafka cluster used the same configuration for an e-wallet (about 2,000 transactions a second) and click data (150,000 events a second). One evening, during a rolling restart, another broker's disk failed. Two replicas were away at once, the click topic stopped accepting writes, and an evening of data was lost. The next week a wallet pod crashed and about 10,000 transactions were never processed.

## Choosing the priority for each Kafka flow

**For each flow, first ask the people who own the business: stop writing, or lose a few records?**

```mermaid
flowchart TD
  G{"What comes first?"} -->|Durability| D["acks=all, RF=3, min ISR=2"]
  G -->|Throughput| T["large linger.ms, batch.size, zstd"]
  G -->|Latency| L["linger.ms=0, fetch.min.bytes=1"]
  D -.->|trade-off| X["2 brokers down: partition stops accepting writes"]
```

| Flow | What the business wants when two brokers are gone |
| --- | --- |
| E-wallet | Stop taking transactions rather than lose ones already reported as successful |
| Click data | Keep writing, a few thousand missing clicks are fine |

No value in between satisfies both, so each flow gets its own configuration. Set broker defaults for the flow that needs the most safety, then loosen individual topics. A topic someone forgot to configure is still safe.

## Kafka settings for wallet transactions: no data loss

**A money flow acknowledges a record only once it is on at least two machines, and commits the offset only after processing.**

```yaml
spring.kafka:
  producer:
    acks: all
    compression-type: lz4
    properties:
      enable.idempotence: true
      linger.ms: 10
      delivery.timeout.ms: 60000       # must be ≥ linger.ms + request.timeout.ms
  consumer:
    group-id: wallet-balance
    enable-auto-commit: false
    properties:
      partition.assignment.strategy: org.apache.kafka.clients.consumer.CooperativeStickyAssignor
  listener:
    ack-mode: record                   # commit after each processed record
    concurrency: 3                     # total consumers shouldn't exceed partitions
```

- `acks: all` only means something when the topic has three replicas and `min.insync.replicas=2`. Check with `kafka-topics --describe`, don't trust the documentation.
- Turn `unclean.leader.election.enable` off, or a replica that has fallen behind can become leader and lose data.
- `ack-mode: record` commits after each record, so the database write must cope with a transaction arriving twice.
- Add a dead letter topic to keep failed records, which YAML can't declare. Without one, Spring Kafka retries 9 times and skips the record. See [the Spring Kafka post](https://steelreed.com/en/posts/spring-kafka-spring-amqp-thuc-chien/).

The wallet lost transactions to auto-commit, which saves the offset every 5 seconds during `poll()`. It handed work to a thread pool and polled again, so queued work died with the pod. Processing inside the poll loop would only cause duplicates.

## Kafka settings for click data: high throughput

**The click flow builds big batches to send more events per second, and accepts later arrival and some possible loss.**

| Setting | Value | Result |
| --- | --- | --- |
| `linger.ms` | 20 to 50, raise `batch.size` with it | Bigger batches, events a few tens of milliseconds later |
| Compression, partitions | `zstd`, many partitions, no key | More throughput |
| `min.insync.replicas` and unclean election | 1 and on | Still accepts writes with two brokers gone, may lose what wasn't copied yet |

Don't let the last row reach a topic whose data you have already reported to a user as "successful".

When messages must arrive as early as possible, as with a typing indicator, set `linger.ms=0` and `fetch.min.bytes=1` and accept many small requests.

## Writing settings explicitly because Kafka defaults change

**Write every value your system relies on in the file, because a library upgrade can change the defaults.**

- Version 3.0 changed `acks` and idempotence.
- Version 4.0 changed `linger.ms` from 0 to 5.

When you tune for speed, change one number at a time and measure real messages with `kafka-producer-perf-test`, which comes with the installation.

## Exercises

### Exercise 1: Find the bugs in the wallet's Kafka settings

An AI wrote the configuration below for the wallet service and described it as "durable, and fails fast". The listener calls `executor.submit(() -> balances.apply(event))` and returns immediately. Find the bugs and fix them.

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
The producer won't start. `delivery.timeout.ms` must be at least `linger.ms` plus `request.timeout.ms`, which is 10 + 30,000 here, so 30,000 is too little. To fail fast, lower both, for example `request.timeout.ms=10000` and `delivery.timeout.ms=15000`.

Auto-commit together with an executor is exactly the bug that lost 10,000 transactions. Turn auto-commit off, process inside the listener, use `ack-mode: record`, and make the database write reject duplicates by transaction id.

There is no dead letter topic, so a failing record is dropped after 9 retries.

"Durable" also depends on the topic: three replicas, `min.insync.replicas=2`, unclean election off. This file says nothing about that.
::::

### Exercise 2: Find why a producer times out when a broker stops

A cluster of 3 brokers has two topics with three replicas: `payments` with `min.insync.replicas=2` and `strict` with `min.insync.replicas=3`. One broker stops. Service A sends with `acks=all` and reports a timeout after 2 minutes. Service B sends with `acks=1` and keeps writing. Which topic is affected, what is the real error, and why does the application only see a timeout?

::::deep[Solution to Exercise 2]
`strict`. It asks for 3 replicas and only 2 are left, so every `acks=all` write is refused. `payments` still has its 2 and works normally.

The real error is `NotEnoughReplicasException`. The producer treats it as temporary and retries by itself, and only when `delivery.timeout.ms` runs out (2 minutes by default) does it report `TimeoutException: Expiring 1 record(s)`.

For now, restart the broker. In the long run lower the setting to 2, because with 3 every restart stops writes. As for service B, being able to write doesn't make it safe: with `acks=1` the number of replicas isn't checked.
::::

## Useful phrases for interviews

- "Before touching any setting, I rank throughput, latency, durability and availability for that specific flow."
- "For the ledger we accept that the topic stops taking writes if two brokers die, because durability ranks above availability."
- "Defaults changed in Kafka 3.0 and 4.0, so we set `acks`, idempotence and `linger.ms` explicitly."
- "We commit offsets only after the database write, and the write itself is idempotent."
- "Auto-commit is only at-least-once if processing finishes inside the poll loop."
- "Cooperative rebalancing means a rolling deploy doesn't stop the whole consumer group."
- "We keep safe defaults on the brokers and override them per topic for the throughput-first pipelines."
- "These numbers are a starting point; we benchmark with real payloads, monitor lag and tune one setting at a time."
