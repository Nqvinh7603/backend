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

One Kafka cluster serves two flows. An e-wallet does about 2,000 transactions a second. Click data comes in at 150,000 events a second. When the cluster was set up, both got the same configuration because "one shared default is easier to manage".

Then one evening, during a rolling restart, another broker's disk failed. Two replicas were away at the same time, the click topic stopped accepting writes, and an evening of click data was lost, even though this flow didn't need that much durability. The next week a wallet pod crashed and about 10,000 transactions were never processed. The same configuration was too strict for the click data and too loose for the wallet.

## Choosing the priority for each Kafka flow

```mermaid
flowchart TD
  G{"What comes first?"} -->|Durability| D["acks=all, RF=3, min ISR=2"]
  G -->|Throughput| T["large linger.ms, batch.size, zstd"]
  G -->|Latency| L["linger.ms=0, fetch.min.bytes=1"]
  D -.->|trade-off| X["2 brokers down: partition stops accepting writes"]
```

Read this from the top, and note that the question up there is for the people who own the business. If the wallet loses two brokers, they would rather stop taking transactions than lose ones already reported as successful. For click data they will tell you to keep writing, a few thousand missing clicks are fine.

Those two answers need opposite configurations, and no value in between satisfies both. So each flow gets its own configuration. On the brokers, set the defaults for the flow that needs the most safety, and loosen a flow on its own topic where needed. That way a new topic that someone forgot to configure is still safe.

## Kafka settings for wallet transactions: no data loss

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

`acks: all` only means something when the topic has three replicas and `min.insync.replicas=2`, because then every acknowledged record is on at least two machines. Check it with `kafka-topics --describe` and don't trust what the documentation says. Leave `unclean.leader.election.enable` off, or a replica that has fallen behind can become leader and take your data with it.

The consumer part explains the 10,000 lost transactions. Auto-commit saves the offset every 5 seconds during `poll()`. If you process inside the poll loop, a crash only causes duplicates. But the wallet handed each transaction to a thread pool and went straight back to `poll()`, so offsets were saved while the work was still queued. When the pod died, whatever was in the queue was gone: 5 seconds at 2,000 transactions a second. `ack-mode: record` commits after the listener has finished each record, and the database write must cope with the same transaction arriving twice.

One thing is missing that YAML can't express, a dead letter topic. Without it, Spring Kafka retries a failing record 9 times and then skips it. [The Spring Kafka post](https://steelreed.com/en/posts/spring-kafka-spring-amqp-thuc-chien/) shows how to set one up.

## Kafka settings for click data: high throughput

This flow puts throughput first, meaning the number of events sent per second. Raise `linger.ms` to between 20 and 50 for bigger batches, raise `batch.size` with it, compress with `zstd`, and use many partitions without a key. Each event arrives a few tens of milliseconds later and nobody notices.

Give the topic `min.insync.replicas=1` and turn unclean election on. With two brokers gone it still accepts writes, and it may lose what had not been copied. Don't let these two settings reach a topic whose data you have already reported to a user as "successful".

Now and then there is a third kind of flow, such as a typing indicator, where each message should arrive as early as possible. Then set `linger.ms=0` and `fetch.min.bytes=1` and accept many small requests.

## Writing settings explicitly because Kafka defaults change

Kafka's defaults change between versions. `linger.ms` went from 0 to 5 in 4.0, and `acks` and idempotence changed in 3.0. When you upgrade the library, the behaviour changes although no line in your configuration file does. So write every value your system relies on in the file. When you tune for speed, change one number at a time and measure with real messages; `kafka-producer-perf-test` comes with the installation.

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
