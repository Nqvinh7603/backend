---
title: "Inside Kafka consumer groups: rebalancing, assignors, static membership and liveness"
description: "Coordinator and group leader, JoinGroup/SyncGroup, four assignment strategies measured on Kafka 4.3, static membership for rolling deploys, heartbeats versus max.poll.interval.ms, the endless reprocessing loop, and poison pills."
date: 2026-11-18
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [consumer-group, rebalance, cooperative-sticky, static-membership, kip-848, consumer-liveness]
---

> **Kafka internals** series: [1. Inside the producer](/en/posts/kafka-producer-ben-trong) · **2. Consumer groups, rebalancing and liveness**

:::summary
```mermaid
sequenceDiagram
  participant C0 as Consumer 0 (leader)
  participant C1 as Consumer 1
  participant GC as Coordinator
  C0->>GC: JoinGroup
  C1->>GC: JoinGroup
  GC-->>C0: you are the leader
  C0->>GC: SyncGroup(assignment)
  GC-->>C1: C1's share
```

- **Eager rebalancing**: every consumer gives up all partitions; we measured 10 revocations where 4 were needed.
- **Cooperative-sticky** revokes only what must move; KIP-848 (Kafka 4.0+) moves assignment to the broker.
- **Static membership** (`group.instance.id`): restarting within `session.timeout.ms` triggers no rebalance.
- Two checks: the heartbeat (45 s) means alive, `max.poll.interval.ms` (5 minutes) means still working.
- A batch longer than `max.poll.interval.ms` becomes an endless reprocessing loop.

**Read on if:** lag spikes on every deploy, or a consumer keeps reprocessing the same batch with no error that stops it.
:::

::::sheet
### Classic rebalancing
Every group has a **coordinator** (a broker). The classic protocol picks one consumer as **group leader** to compute the assignment; in eager mode the whole group stops between the two phases.

```mermaid
sequenceDiagram
  participant C0 as Consumer 0 (leader)
  participant C1 as Consumer 1
  participant GC as Coordinator
  C0->>GC: JoinGroup
  C1->>GC: JoinGroup
  C0->>C0: run the assignor
  C0->>GC: SyncGroup(assignment)
  GC-->>C1: C1's share
```

### Four assignors, measured
Choosing an assignor balances **even spread**, **little movement** and **little stopping**. Lab: two 3-partition topics, adding c2 then c3.

| Assignor | Revocations c1 / c2 | Moved when c3 joins |
| --- | --- | --- |
| Range (eager) | 10 / 2 | 4 |
| RoundRobin (eager) | 9 / 3 | 4 |
| CooperativeSticky | 4 / 1 | 2 |
| KIP-848 `uniform` | 4 / 1 | 2 |

### Static membership
Set a fixed **`group.instance.id`** (e.g. the pod name): a restart within `session.timeout.ms` gets the same share back and nobody is revoked.

- Rolling deploy of 20 pods: no more 40 rebalances
- A truly dead pod: its partitions sit idle until the session ends
- Session timeout slightly above the p99 pod restart time
- Two instances with one id: the old one is fenced

### KIP-848: the new protocol
Since Kafka 4.0, `group.protocol=consumer` moves assignment to the **broker**, delivered via heartbeats. No group leader, no group-wide barrier.

| | Classic | KIP-848 |
| --- | --- | --- |
| Who assigns | Group leader (client) | Coordinator (broker) |
| One slow consumer | Slows the whole group | Slows only its share |
| Session, heartbeat | Set by the client | Set by the broker |

### Liveness: alive and working
**Heartbeats** (background thread, 45 s) check "alive"; the gap between `poll()` calls (**`max.poll.interval.ms`**, 5 minutes) checks "making progress". Fail either and you're kicked out.

```mermaid
flowchart TD
  A["poll 5 records, 6 s to process"] --> B["Exceeds max.poll.interval.ms 4 s"]
  B --> C["Kicked out, commitSync fails"]
  C --> D["Gets the partition back at the old offset"]
  D --> A
```

### Poison pills on the client
An undeserialisable record makes `poll()` throw **`RecordDeserializationException`** at the same offset forever. Record it, then `seek` past so the partition moves on.

```java
try {
  for (var r : consumer.poll(Duration.ofMillis(500)))
    handle(r);
  consumer.commitSync();
} catch (RecordDeserializationException e) {
  deadLetter.send(e.topicPartition(), e.offset(), e);
  consumer.seek(e.topicPartition(), e.offset() + 1);
}
```

### Remember
- Within a group, each partition is held by one consumer.
- The Java client default since 3.0 still uses range.
- `max.poll.records` × p99 per record < `max.poll.interval.ms`, with 2x margin.
- `subscribe()` without `group.id` throws in `KafkaConsumer`.
### Interview points
- Eager vs cooperative? → Eager returns everything; cooperative revokes only what must move.
- Heartbeat vs `max.poll.interval.ms`? → Heartbeat: alive; poll interval: making progress.
- Rolling deploy of 50 pods without lag? → Static membership, cooperative-sticky or KIP-848.
### Common mistakes
- Raising `session.timeout.ms` to fix slow batches; it doesn't help.
- Committing in `onPartitionsLost`: fails or overwrites the new owner's offset.
- Enabling KIP-848 but keeping client `session.timeout.ms`: the consumer won't start.
::::

## 1. The problem

A service has 20 pods, one consumer each, reading a 60-partition topic. Every rolling deploy, lag spikes for **10 minutes**: about 40 rebalances, each stopping the whole group. The same month, a consumer reprocesses the same 5 records from offset 0 all afternoon while its heartbeat stays steady.

## 2. Key idea

The **coordinator** is the broker leading partition `hash(group.id) % 50` of `__consumer_offsets`; it tracks members, offsets and liveness. In the classic protocol, assignment is done by one consumer: the **group leader**. Each rebalance creates a new **generation**; commits carrying an old generation are rejected.

| Assignor | Adding c3 to a 2-consumer group | Use when | Don't use when |
| --- | --- | --- | --- |
| Range (eager) | 10 revocations (c1), 4 partitions move | you need co-partitioning (joining two topics) | many topics: remainders pile onto one consumer |
| CooperativeSticky | 4 revocations, 2 partitions move | the default choice for classic | you need co-partitioning |
| KIP-848 (`group.protocol=consumer`) | 4 revocations, 2 move, no barrier | broker and client are both 4.x | old clients |

Measured on Kafka 4.3 with two topics of 3 partitions each. The Java client's default is `[RangeAssignor, CooperativeStickyAssignor]`, which means it **still uses range**: to get cooperative you must say so, across two rolling deploys.

### 2.1 Alive, or still working?

| Check | Who does it | Default | Fails when |
| --- | --- | --- | --- |
| Alive | the heartbeat thread | `session.timeout.ms` 45 s | the process dies, the network breaks, long GC pauses |
| Still working | the client, between `poll()` calls | `max.poll.interval.ms` 300 s | batches take too long, a thread hangs |

Missing the poll deadline → leave the group → the commit is rejected (`CommitFailedException`) → the next `poll` restarts from the old offset → miss the deadline again. Raising `session.timeout.ms` does **not** help. Plan ahead: `max.poll.records × p99 per record < max.poll.interval.ms`, with 2× headroom.

**Static membership**: dynamic members send LeaveGroup on close and trigger an immediate rebalance; static members don't, and the coordinator waits out the session timeout. The gain: rolling deploys without rebalances. The cost: when a pod really dies, nobody reads its partitions until the timeout expires.

## 3. In Java

Config for 20 pods, and skipping a **poison pill**.

```java
props.put(ConsumerConfig.GROUP_INSTANCE_ID_CONFIG, System.getenv("POD_NAME"));   // static member
props.put(ConsumerConfig.SESSION_TIMEOUT_MS_CONFIG, 60_000);                     // > restart time
props.put(ConsumerConfig.PARTITION_ASSIGNMENT_STRATEGY_CONFIG,
          CooperativeStickyAssignor.class.getName());
props.put(ConsumerConfig.MAX_POLL_RECORDS_CONFIG, 100);   // 100 × p99 1.2 s = 120 s < 300 s

while (running) {
    try {
        for (var r : consumer.poll(Duration.ofMillis(500))) handle(r);
        consumer.commitSync();
    } catch (RecordDeserializationException e) {
        deadLetter.send(e.topicPartition(), e.offset(), e);   // keep it for investigation
        consumer.seek(e.topicPartition(), e.offset() + 1);    // skip the broken record
    }
}
```

Without the `seek`, `poll()` throws the same error forever and the whole partition stalls. With `group.protocol=consumer`, remove `partition.assignment.strategy` and `session.timeout.ms` from the client: setting them together throws `ConfigException`. Spring Kafka: `ErrorHandlingDeserializer` + `DefaultErrorHandler` + `DeadLetterPublishingRecoverer`.

::::deep[Rebalance listeners, poison pills and ordering]
- `onPartitionsRevoked`: the consumer is still a valid member, so commit what you finished for partitions you're losing. `onPartitionsLost` (kicked out, session expired): you can **no longer** commit; clean up local state and accept that part will be reprocessed.
- Sending a poison pill to a DLT lets later events of the **same key** run before the broken one: it breaks per-key ordering. Flows needing strict order (ledgers) should stop the partition and page someone, or block that key and send its later events to the DLT too.
- Retry a few times for transient errors (DB timeouts), DLT immediately for permanent ones (deserialisation, validation).
- The `time-between-poll-max` metric approaching `max.poll.interval.ms` is an early warning before the loop starts.
- A `KafkaConsumer` without `group.id` calling `subscribe()` throws `InvalidGroupIdException`; the random `console-consumer-xxxxx` groups belong to the CLI tool.
::::

## 4. Working with AI

**Hand to AI:** computing `max.poll.records` from p99, tests that kill a consumer mid-batch.

**Check in AI-written code:**

- [ ] The assignor is explicit (cooperative) or `group.protocol=consumer` is used; not the default range.
- [ ] `max.poll.records × p99 < max.poll.interval.ms / 2`.
- [ ] `RecordDeserializationException` is handled (seek past it, DLT).
- [ ] Commits happen in `onPartitionsRevoked`, not in `onPartitionsLost`.
- [ ] Static membership has a `session.timeout.ms` above the p99 pod restart time.

## 5. Exercises

### Exercise 1: Read a reprocessing-loop incident

Consumer log: `poll -> 5 records from offset 0`, 6 seconds later `commitSync FAILED: CommitFailedException ... kicked out of the group`, then `LOST [orders-0]`, `assigned [orders-0]`, and again `poll -> 5 records from offset 0`. It repeats 3 times. Config: `max.poll.interval.ms=4000`, `max.poll.records=5`, 1.2 s per record. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 1]
- **Diagnosis:** 5 × 1.2 s = 6 s > 4 s. The consumer is kicked for missing the poll deadline, its commit is rejected, and the partition goes back to offset 0. The heartbeat is fine, so it looks healthy; side effects repeat every round.
- **15 minutes:** drop `max.poll.records` to 1 or raise `max.poll.interval.ms`, and redeploy.
- **Root fix:** size `max.poll.records` by the formula with 2× headroom; if a single record is inherently slow, hand it off to a separate work queue and commit after handing off; processing must be idempotent because the loop already duplicated work.
::::

### Exercise 2: Choose how to cut deploy lag

20 pods, 60 partitions, the default assignor, about 40 seconds per pod restart. The AI suggests raising `session.timeout.ms` to 5 minutes. Evaluate it and propose steps in order.

::::deep[Solution to Exercise 2]
Raising the session timeout alone doesn't help: dynamic members still send LeaveGroup on close and trigger an immediate rebalance; and when a pod really dies, nobody reads its partitions for 5 minutes.

In order:
1. Broker and client both on 4.x: `group.protocol=consumer`, no barrier, each pod affects only its own share.
2. Still on classic: `CooperativeStickyAssignor`, across two rolling deploys.
3. Static membership: `group.instance.id=${POD_NAME}` (a StatefulSet for stable names), `session.timeout.ms` around 60 s.
4. Check `max.poll.interval.ms` is short enough that rebalances don't wait on long batches.
::::

## Summary

- Eager rebalancing stops the whole group; cooperative moves only what must move.
- The Java client still defaults to range: declare cooperative or use KIP-848.
- Static membership avoids rebalances on restart, at the cost of slower failure detection.
- A batch longer than `max.poll.interval.ms` becomes a reprocessing loop.
- Poison pills: seek past and send to a DLT, knowing the ordering cost.

Read more: [Part 1: Inside the producer](/en/posts/kafka-producer-ben-trong).

## Useful phrases for interviews

- "The coordinator is just the broker leading the group's partition of the offsets topic."
- "In the classic protocol the group leader, a consumer, computes the assignment."
- "Eager rebalancing is stop-the-world; in my test the first consumer revoked ten partitions where four would do."
- "The range assignor works per topic, so remainders pile up on one consumer."
- "Static membership lets a pod restart within the session timeout without any rebalance."
- "With KIP-848 the broker owns assignment and there's no group-wide barrier anymore."
- "Heartbeats prove the process is alive; polling proves it's making progress."
- "If a batch takes longer than max poll interval, you get an endless reprocessing loop."
- "A poison pill stalls the partition until you seek past it or send it to a dead letter topic."
