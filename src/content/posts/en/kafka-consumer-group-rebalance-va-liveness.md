---
title: "Inside Kafka consumer groups: rebalancing, assignors, static membership and liveness"
description: "Coordinator and group leader, JoinGroup/SyncGroup, four assignment strategies measured on Kafka 4.3, static membership for rolling deploys, heartbeats versus max.poll.interval.ms, the endless reprocessing loop, and poison pills."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [consumer-group, rebalance, cooperative-sticky, static-membership, kip-848, consumer-liveness]
---

> **Kafka internals** series: [1. Inside the producer](/en/posts/kafka-producer-ben-trong) · **2. Consumer groups, rebalancing and liveness**

A consumer group splits partitions across consumers and re-splits them when someone joins, leaves or dies. This post goes into the protocol underneath, measures each strategy's cost, and answers two questions: "is the consumer alive?" and "is it still working?". The settings tables live in [configuring Kafka by goal](/en/posts/cau-hinh-kafka-theo-muc-tieu).

:::summary
- The coordinator is the broker leading partition `hash(group.id) % 50` of `__consumer_offsets`.
- Eager rebalancing: everyone gives back everything; measured 10 revocations where 4 would do.
- Cooperative-sticky revokes only what must move; KIP-848 (Kafka 4.0+) moves assignment to the broker.
- Static membership (`group.instance.id`): a restart within `session.timeout.ms` causes no rebalance.
- Two checks: heartbeats (45 s) mean alive, `max.poll.interval.ms` (5 min) means working.
- Trap #1: a batch longer than `max.poll.interval.ms` becomes an endless reprocessing loop.
- Poison pill: `poll()` throws `RecordDeserializationException` at the same offset until you `seek` past.

**Picture it:** a kitchen shift: when someone joins, the old way stops the whole kitchen to reassign every table; the cooperative way moves a few tables.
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

## 1. Coordinator and group leader

**Key idea:** the coordinator (a broker) manages members, offsets and liveness; in classic, assigning partitions is done by a consumer: the group leader.

- **Coordinator**: the broker leading partition `hash(group.id) % 50` of `__consumer_offsets`.
- **Group leader**: usually the first consumer to join; runs the assignor and sends the result to the coordinator.

Assigning on the client means changing assignors needs no broker upgrade; KIP-848 reverses this (section 5).

:::pitfall[The Java consumer doesn't create a random group when `group.id` is missing]{level=junior}
The random `console-consumer-xxxxx` group comes from **`kafka-console-consumer`**. A `KafkaConsumer` calling `subscribe()` without `group.id` throws `InvalidGroupIdException`.
:::

::::deep[Finding the coordinator and consumers without a group]
- The consumer sends `FindCoordinator(group.id)`; 50 is `offsets.topic.num.partitions`. Every broker coordinates some share of the groups.
- The group leader receives the member list and their subscriptions; custom assignors also run on the client.
- You can still read without a group via `assign()` (you pick partitions yourself), but you can't commit offsets and there's no rebalancing.
- "Every consumer must belong to a group" is only true with `subscribe()`.
::::

## 2. The classic protocol: JoinGroup, SyncGroup and eager rebalancing

**Key idea:** two phases, JoinGroup then SyncGroup; in eager mode nobody owns anything between them.

```mermaid
sequenceDiagram
  participant C0 as Consumer 0 (leader)
  participant C1 as Consumer 1
  participant GC as Coordinator
  C0->>GC: JoinGroup(topics, assignors)
  C1->>GC: JoinGroup(topics, assignors)
  GC-->>C0: you are leader, member list
  GC-->>C1: leader is C0
  C0->>C0: run assignor
  C0->>GC: SyncGroup(assignment for everyone)
  C1->>GC: SyncGroup()
  GC-->>C0: C0's share
  GC-->>C1: C1's share
```

- Each rebalance creates a new **generation**; commits with an old generation are rejected.
- **Eager**: every consumer calls `onPartitionsRevoked` for **all** its partitions; the whole group stops.
- Triggers: a consumer joins/leaves/is kicked out, a subscription changes, a topic gains partitions.

## 3. Assignors: four strategies, measured

**Key idea:** cooperative-sticky (or KIP-848) wins in most cases; range is only needed for co-partitioning.

Lab: Kafka 4.3.2, Java client 4.1.1, topics A and B with 3 partitions each. Start c1, add c2 after 4 seconds, add c3 after 6 more.

| Assignor | c1 + c2 | c1 + c2 + c3 | Revocations (c1 / c2) | Partitions moved when c3 joins |
| --- | --- | --- | --- | --- |
| Range (eager) | c1: A0 A1 B0 B1, c2: A2 B2 (**4/2**) | 2/2/2 | 10 / 2 | 4 |
| RoundRobin (eager) | 3/3 | 2/2/2 | 9 / 3 | 4 |
| CooperativeSticky | 3/3 | 2/2/2 | **4 / 1** | **2** |
| KIP-848 (`uniform`) | c1: A0–A2, c2: B0–B2 | 2/2/2 | 4 / 1 | 2 |

- **Range** splits each topic separately and the remainders pile onto the first consumer: 4/2 instead of 3/3.
- **Cooperative-sticky**: when c3 joins only A1 and B2 move, over two rounds about 3 seconds apart.

:::tradeoff[Range or cooperative-sticky]{level=senior}
| | Range | Cooperative-sticky |
| --- | --- | --- |
| Gain | Predictable, co-partitioning (Kafka Streams, hand-written joins) | Few moves, other consumers don't stop, per-partition caches survive |
| Cost | Skew with many topics, eager stops the whole group | Two rebalance rounds, no co-partitioning guarantee |

The Java client default since 3.0 is `[RangeAssignor, CooperativeStickyAssignor]`, which means **range is still used**. Cooperative must be set explicitly (two rolling deploys, see the [configuration post](/en/posts/cau-hinh-kafka-theo-muc-tieu)).
:::

::::deep[ConsumerRebalanceListener: where to commit, and revoked versus lost]
```java
consumer.subscribe(List.of("orders"), new ConsumerRebalanceListener() {
  public void onPartitionsRevoked(Collection<TopicPartition> parts) {
    // still a valid member: commit finished work for the partitions about to go
    consumer.commitSync(currentOffsets(parts));
  }
  public void onPartitionsAssigned(Collection<TopicPartition> parts) {
    // load local state, or seek to offsets stored outside Kafka (e.g. in the DB, same transaction)
  }
  public void onPartitionsLost(Collection<TopicPartition> parts) {
    // already kicked out: the partitions may belong to someone else, do NOT commit, just clean up
  }
});
```

- With eager, `onPartitionsRevoked` gets every partition; with cooperative, only those that actually move (in the lab c1 got just `[A1]`).
- `onPartitionsLost` is called when the consumer finds it's no longer in the group (session expired, `max.poll.interval.ms` exceeded). A commit here fails, or worse, overwrites the new owner's offset if there's a logic bug.
- The callbacks run on the thread calling `poll()`, so keep them short: the whole group's rebalance waits for the slowest callback.
- Spring Kafka: the container commits pending offsets on revocation (with the default `BATCH` `AckMode`); to step in, configure a `ConsumerAwareRebalanceListener`.
::::

::::deep[Reading the assignor table closely]
- Rejecting old generations is how Kafka stops a kicked-out consumer from overwriting the new owner's progress. Eager stops the whole group until SyncGroup completes ("stop-the-world").
- Rebalances also happen when a new topic matching a subscribed regex appears; "leaves" includes closing the consumer.
- Range orders consumers by member id; with several topics the remainders add up on the same consumer.
- Under eager, c1 revoked 6 then 4 partitions (10 total), although adding c3 only required moving 2. Range also shuffles: c2 loses A2 and B2 but gains A1 and B1.
- Cooperative-sticky: A1 came from c1, B2 from c2; round 1 revokes, round 2 hands them to c3.
- Range: with two topics of equal partition count, partition `i` of both always goes to the same consumer.
- Cooperative-sticky has more complex logic than range.
- The cooperative entry in the Java client default only prepares for an upgrade.
::::

## 4. Static membership: restarts without rebalancing

**Key idea:** with a stable `group.instance.id`, an instance back within `session.timeout.ms` gets its exact share back and nobody else is disturbed.

Lab (classic, cooperative-sticky, `session.timeout.ms=20000`, `pod-1` and `pod-2`):

| Step | Result |
| --- | --- |
| pod-2 off for 5 seconds, then back | pod-2 gets back exactly `[A1, B0, B2]`; pod-1 revokes **0** partitions |
| pod-2 off for 25 seconds (beyond the session timeout) | After about 22.8 seconds pod-1 takes over `[A1, B0, B2]` |

A dynamic member sends LeaveGroup on close and triggers an immediate rebalance; a static member does **not**, so the coordinator waits for the session timeout.

:::tradeoff[Static membership: fewer rebalances or slower failure detection]{level=senior}
- **Gain**: a rolling deploy of 20 pods no longer causes 40 rebalances; per-partition state is kept.
- **Cost**: a truly dead pod's partitions are **read by nobody** until `session.timeout.ms` expires.
- Session slightly above the p99 pod restart; a duplicate id fences the older instance (`FencedInstanceIdException`).
:::

::::deep[Static membership details]
- 40 rebalances = one leave and one join per pod. Local caches tied to partitions survive too.
- A 5-minute session to tolerate slow deploys means 5 minutes of lag when a node dies.
- Spring Kafka with `concurrency > 1` appends `-1`, `-2`… to `group.instance.id` for each child consumer.
::::

## 5. KIP-848: the new consumer protocol

**Key idea:** since Kafka 4.0, `group.protocol=consumer` lets the broker compute the assignment and deliver it via heartbeats; no group leader, no JoinGroup/SyncGroup, no barrier.

| | Classic | KIP-848 |
| --- | --- | --- |
| Who assigns | Group leader (client) | Coordinator, `group.remote.assignor` |
| One slow consumer | Slows the whole group | Slows only its share |
| Session, heartbeat | Set by the client | Set by the broker |

Section 3 lab: KIP-848 revoked 4 / 1 like cooperative-sticky, with no assignor config.

:::pitfall[Switching to `group.protocol=consumer` while keeping the old settings]{level=senior}
Setting `partition.assignment.strategy`, `session.timeout.ms` or `heartbeat.interval.ms` together with `group.protocol=consumer` makes the consumer **fail to start** (`ConfigException: session.timeout.ms cannot be set when group.protocol=CONSUMER`). Remove them from the client and tune on the broker or per group with `kafka-configs --entity-type groups`.
:::

::::deep[Switching to KIP-848 safely]
| | Classic | KIP-848 (`group.protocol=consumer`) |
| --- | --- | --- |
| Who computes the assignment | Group leader (client) | Coordinator (broker), `group.remote.assignor` = `uniform` (default) or `range` |
| Mechanism | JoinGroup + SyncGroup, everyone waits for everyone | Heartbeats carry a "target assignment"; each consumer releases and acquires gradually |
| One slow consumer | Slows the whole group's rebalance | Slows only its own share |
| Heartbeat, session | Client sets `heartbeat.interval.ms`, `session.timeout.ms` | Broker sets `group.consumer.heartbeat.interval.ms` (5 s), `group.consumer.session.timeout.ms` (45 s) |

- `max.poll.interval.ms` is still a client setting.
- I checked with client 4.1.1.
- Flipping the new flag with one line in a shared config file takes down every service that still sets the old values.
- Tuning on the broker sets a cluster-wide value.
- Client-side custom assignors stop working.
::::

## 6. Liveness: alive and still working

**Key idea:** heartbeats answer "is the process alive", the gap between `poll()` calls answers "is it making progress"; fail either and you're kicked out.

| Check | Who does it | Settings (default) | Fails when |
| --- | --- | --- | --- |
| Alive | Heartbeat thread | `heartbeat.interval.ms` 3 s, `session.timeout.ms` 45 s | Process dies, network cut, long GC pause |
| Working | Client measures between `poll()` calls | `max.poll.interval.ms` 300 s, `max.poll.records` 500 | Batch too long, thread hangs |

Rule: `session.timeout.ms ≥ 3 × heartbeat.interval.ms`; setting both too low raises false alarms.

The loop lab (`max.poll.interval.ms=4000`, `max.poll.records=5`, 1.2 s per record, so 6 s per poll):

```text
[  287 ms] poll -> 5 records from offset 0; processing 1.2 s each
[ 6295 ms] commitSync FAILED: CommitFailedException ... consumer was kicked out of the group
[ 6296 ms] LOST [lv-slow-0]
[ 6303 ms] assigned [lv-slow-0]
[ 6309 ms] poll -> 5 records from offset 0; processing 1.2 s each
[12315 ms] commitSync FAILED: CommitFailedException ...
```

Three rounds in a row reprocessed **the same 5 records from offset 0**; heartbeats were steady, so the consumer looked "healthy".

:::pitfall[A batch longer than `max.poll.interval.ms` creates a reprocessing loop]{level=senior}
Deadline passed → leaves the group → commit rejected (`CommitFailedException`) → next `poll` gets the partition back at the old offset → overruns again.

Do the math up front: `max.poll.records × p99 processing time per record < max.poll.interval.ms`, with a 2× margin. Example: p99 800 ms, interval 300 s: 300 / 0.8 / 2 ≈ 187 records. Raising `session.timeout.ms` does **not** help.
:::

::::deep[The same scenario under KIP-848, and static members that miss the poll deadline]
Rerunning the lab with `group.protocol=consumer` (twice, same result): the commit after 6 seconds **succeeded**, then the partition was reported `LOST`, the consumer rejoined and continued **from offset 5**, with no reprocessing. My guess is that the lab group had only one member: when it left, the group was empty and the broker accepted the commit. In a group where another member has already taken the partition, that commit would very likely be rejected. I **don't** rely on this behaviour; the formula in the pitfall above is still the right approach.

A static member (`group.instance.id`) that exceeds `max.poll.interval.ms` does **not** send LeaveGroup like a dynamic member. The coordinator only notices when `session.timeout.ms` expires. Meanwhile nobody makes progress on its partitions.

Quick production check: the consumer metrics `time-between-poll-avg` / `time-between-poll-max` and `last-poll-seconds-ago` (`consumer-metrics` group). `time-between-poll-max` approaching `max.poll.interval.ms` is an early warning before the loop starts.
::::

::::deep[Liveness and safety]
- Liveness: something good eventually happens (records eventually get processed). Safety: something bad never happens.
- A common definition gives "at least one consumer per partition" as the safety property; it should be **at most one** consumer in the group owning a partition, plus order kept within a partition.
- `session.timeout.ms ≥ 3 × heartbeat.interval.ms` so two missed heartbeats don't count as dead; setting it too low also keeps brokers busy.
- The loop lab used the classic protocol. Raising `session.timeout.ms` doesn't help because this is the progress check, not the heartbeat.
- Lag didn't drop and every side effect repeated.
- Nothing ever stops the process.
- Ways to handle long tasks (pausing partitions, async processing, splitting the pipeline): [partition counts, lag and long-running tasks](/en/posts/kafka-so-partition-lag-va-tac-vu-dai).
::::

## 7. Poison pills at the client level

**Key idea:** a record that can never be processed; without a way to skip it, the whole partition stalls at that offset.

Deserialization error: `poll()` throws `RecordDeserializationException` (with `topicPartition()`, `offset()`) and the next poll throws it again. Processing error: deserialization works but business logic throws.

```java
try {
  for (var r : consumer.poll(Duration.ofMillis(500))) handle(r);
  consumer.commitSync();
} catch (RecordDeserializationException e) {
  deadLetter.send(e.topicPartition(), e.offset(), e);   // keep it for investigation
  consumer.seek(e.topicPartition(), e.offset() + 1);    // skip the broken record
}
```

Spring Kafka: `ErrorHandlingDeserializer` + `DefaultErrorHandler` + `DeadLetterPublishingRecoverer` (see the [long-running tasks post](/en/posts/kafka-so-partition-lag-va-tac-vu-dai)).

:::tradeoff[Skip the poison pill or stop the partition]{level=senior}
| | Skip, send to a DLT | Stop the partition |
| --- | --- | --- |
| Gain | Partition keeps moving, lag doesn't grow | Absolute ordering (ledgers, account state) |
| Cost | **Breaks per-key ordering**; broken record handled later or never | One bad record stalls the partition |

Middle ground: a few retries for transient errors (DB timeouts), straight to the DLT for permanent ones (deserialization, validation); for ordered flows, block that key and route later events for **the same key** to the DLT too.
:::

::::deep[Poison pill details]
- Deserialization errors repeat because the read position doesn't move.
- Lab: a topic with 3 records, where offset 1 is 5 junk bytes instead of a 4-byte integer. The consumer read offset 0, then three polls in a row threw `RecordDeserializationException at lv-poison-0 offset 1`; after `seek(partition, 2)` it carried on with offset 2.
- Processing errors usually come from bad data or a broken constraint.
- Skipping means later events for the same key are processed before the broken one.
- Stopping the partition means retrying forever and paging the on-call.
::::

## Exercises

### Exercise 1: Rolling deploys make lag spike

A service has 20 pods, one consumer each, in a group reading a 60-partition topic with the default assignor; each pod takes about 40 seconds to restart. Every deploy, lag spikes for 10 minutes. Explain and propose fixes.

::::deep[Solution to Exercise 1]
**Why:** the default `[Range, CooperativeSticky]` means range with eager rebalancing. Each pod shutdown causes a rebalance (a dynamic member sends LeaveGroup), and each startup another: about 40 stop-the-world rounds, each making every consumer give back everything, possibly taking seconds to tens of seconds if a consumer is in a long batch (the rebalance waits for it to call `poll`).

**Fixes, in order:**
1. If brokers and clients are on 4.x: `group.protocol=consumer`. No barrier, each pod only affects its own share.
2. If still on classic: switch to `CooperativeStickyAssignor` (two rolling deploys).
3. Static membership: `group.instance.id=${POD_NAME}` (a StatefulSet keeps names stable), `session.timeout.ms` around 60 s (above the 40 s restart). A pod back within 60 s causes no rebalance.
4. Shrink what's left of each rebalance: a small `max.poll.records` so consumers call `poll` often, and clean shutdown (`consumer.wakeup()` + `close()`) to commit before leaving.

Measure before and after with the rebalance count (`rebalance-total` in `consumer-coordinator-metrics`) and p99 lag during deploys.
::::

### Exercise 2: Choosing `max.poll.records`

A consumer calls an external API for each record: p50 120 ms, p99 1.5 s, API timeout 5 s. `max.poll.interval.ms` is the default. Choose `max.poll.records` and explain why not to use p50.

::::deep[Solution to Exercise 2]
The bad case is a whole batch of slow records, so size by the API **timeout** (5 s, the real ceiling per record), not p50:

- By timeout: 300 s / 5 s = 60 records; with a 2× margin → **30**.
- By p99: 300 / 1.5 / 2 = 100. But when the external API has an incident, every record hits the 5 s timeout, and 100 × 5 s = 500 s > 300 s: the reprocessing loop starts exactly when the system is weakest.
- p50 gives 1,250 records, completely wrong.

Pick 30. If throughput isn't enough, don't raise records: process in parallel within a batch (keeping per-key order), or move the API calls to a separate queue.
::::

## Remember

- [ ] The coordinator is picked by `hash(group.id) % 50`; classic lets the group leader (a client) assign.
- [ ] Eager rebalancing is costly: 10 revocations versus 4 with cooperative.
- [ ] Range splits per topic; only needed for co-partitioning.
- [ ] Static membership: fewer rebalances, slower failure detection; session > p99 restart.
- [ ] KIP-848: remove `session.timeout.ms`, `heartbeat.interval.ms` from the client.
- [ ] `max.poll.records × p99 < max.poll.interval.ms`, with 2× margin.
- [ ] Poison pill: record it, `seek` past, or stop if order matters.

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
