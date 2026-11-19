---
title: "Inside Kafka consumer groups: rebalancing, assignors, static membership and liveness"
description: "Group coordinator and group leader, the JoinGroup/SyncGroup protocol, four assignment strategies measured on Kafka 4.3 (range, round-robin, cooperative-sticky, KIP-848), static membership for rolling deploys, heartbeats versus max.poll.interval.ms, the endless reprocessing loop, and poison pills at the client level."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [consumer-group, rebalance, cooperative-sticky, static-membership, kip-848, consumer-liveness]
---

> **Kafka internals** series: [1. Inside the producer](/en/posts/kafka-producer-ben-trong) · [2. Serialization and Schema Registry](/en/posts/kafka-serialization-va-schema-registry) · **3. Consumer groups, rebalancing and liveness**

A consumer group is how Kafka splits partitions across consumers and re-splits them when someone joins, leaves or dies. This post goes into the protocol underneath, measures the cost of each splitting strategy, and answers the two liveness questions: "is the consumer alive?" and "is it still working?". The post on [configuring Kafka by goal](/en/posts/cau-hinh-kafka-theo-muc-tieu) has the settings tables; this one is about mechanisms and measurements.

:::summary
- Each group has a **coordinator** (the broker leading partition `hash(group.id) % 50` of `__consumer_offsets`). The classic protocol also picks one consumer as **group leader** to compute the assignment.
- Old-style (eager) rebalancing: every consumer **gives back everything** and receives a new set. Measured: adding 2 consumers to a 6-partition group made the first consumer revoke partitions 10 times, though only 4 needed to move.
- Cooperative-sticky revokes only what must move (4 revocations), at the cost of two rounds. KIP-848 (Kafka 4.0+) moves assignment to the broker, with no group-wide barrier.
- **Static membership** (`group.instance.id`): a restart within `session.timeout.ms` causes no rebalance and keeps the same partitions.
- Two liveness checks: **heartbeats** (background thread, `session.timeout.ms` 45 s) and **poll progress** (`max.poll.interval.ms` 5 min). Alive but not polling still gets you kicked out.
- Trap #1: processing one poll's records for longer than `max.poll.interval.ms` creates a loop: kicked out, commit fails, the same records come back, reprocessed forever.
- Poison pills with the plain client: `poll()` throws `RecordDeserializationException` at the same offset forever until you `seek` past it.

**Picture it:** a group is a kitchen shift: the shift manager (coordinator) assigns tables to cooks (partitions to consumers). The old way: when someone joins, the whole kitchen stops, hands back every table, and gets reassigned. The cooperative way: a few tables move, and everyone else keeps cooking.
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

**Key idea:** the coordinator is a broker that manages the group's members, offsets and liveness. In the classic protocol, though, working out "who owns which partition" is done by a consumer: the group leader.

- **Finding the coordinator**: the consumer sends `FindCoordinator(group.id)`; the answer is the broker leading partition `hash(group.id) % 50` of the internal `__consumer_offsets` topic (50 is `offsets.topic.num.partitions`). Every broker coordinates some share of the groups.
- **Group leader** (classic): usually the first consumer to join. It receives the member list and their subscriptions, runs the assignor, and sends the result to the coordinator.
- **Why on the client**: adding or changing a strategy (even a custom assignor) needs no broker upgrade. KIP-848 reverses this decision (section 5).

:::pitfall[The Java consumer doesn't create a random group when `group.id` is missing]{level=junior}
The slides say a consumer without a group name creates a random group. That's the behaviour of **`kafka-console-consumer`** (the CLI generates `console-consumer-xxxxx`). A Java `KafkaConsumer` calling `subscribe()` without a `group.id` throws `InvalidGroupIdException`. You can still read without a group via `assign()` (you pick partitions yourself), but you can't commit offsets and there's no rebalancing. So "every consumer must belong to a group" is only true with `subscribe()`.
:::

## 2. The classic protocol: JoinGroup, SyncGroup and eager rebalancing

**Key idea:** a classic rebalance has two phases: every member sends JoinGroup (declaring topics and assignors) and the leader computes the assignment; then every member sends SyncGroup to receive its share. Between the phases, in eager mode, nobody owns anything.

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

- After each rebalance the group gets a new **generation** (a number). Commits carrying an old generation are rejected: that's how Kafka stops a kicked-out consumer from overwriting the new owner's progress.
- **Eager**: before JoinGroup, every consumer calls `onPartitionsRevoked` for **all** of its partitions. The whole group stops until SyncGroup completes ("stop-the-world").
- Rebalances happen when a consumer joins, leaves (closes or gets kicked out), changes its subscription, a topic gains partitions, or a new topic matches a subscribed regex.

## 3. Assignors: four strategies, measured

**Key idea:** choosing an assignor balances **even spread**, **few partition moves** and **little stopping**. Cooperative-sticky (or KIP-848) wins in most cases; range is still needed when two topics must be co-partitioned.

Lab on Kafka 4.3.2, Java client 4.1.1: topics A and B with 3 partitions each. Start c1, add c2 after 4 seconds, add c3 after 6 more.

| Assignor | c1 + c2 | c1 + c2 + c3 | Revocations (c1 / c2) | Partitions moved when c3 joins |
| --- | --- | --- | --- | --- |
| Range (eager) | c1: A0 A1 B0 B1, c2: A2 B2 (**4/2**) | 2/2/2 | 10 / 2 | 4 |
| RoundRobin (eager) | 3/3 | 2/2/2 | 9 / 3 | 4 |
| CooperativeSticky | 3/3 | 2/2/2 | **4 / 1** | **2** |
| KIP-848 (`uniform`) | c1: A0–A2, c2: B0–B2 | 2/2/2 | 4 / 1 | 2 |

Reading it:

- **Range** splits **each topic separately**, and the first consumer (by member id order) gets each topic's remainder. With several topics the remainders pile onto the same consumer: 4/2 instead of 3/3.
- Under eager, c1 revoked 6 then 4 partitions (10 total), although adding c3 only required moving 2. Range also shuffles: c2 loses A2 and B2 but gains A1 and B1.
- **Cooperative-sticky** keeps almost everything: when c3 joins, only A1 (from c1) and B2 (from c2) change owners. The log shows two rounds about 3 seconds apart: round 1 revokes, round 2 hands them to c3.

:::tradeoff[Range or cooperative-sticky]{level=senior}
- **Range**: predictable, and with two topics of equal partition count, partition `i` of both always goes to the same consumer. Kafka Streams and hand-written joins need this (co-partitioning). The cost: skew with many topics, and eager stops the whole group.
- **Cooperative-sticky**: few moves, unaffected consumers don't stop, local per-partition caches survive. The cost: two rebalance rounds, more complex logic, and no co-partitioning guarantee.
- The Java client default since 3.0 is `[RangeAssignor, CooperativeStickyAssignor]`, which means **range is still used**; the cooperative entry only prepares for an upgrade. To get cooperative you must set it explicitly (the two-step rolling upgrade is in the [configuration post](/en/posts/cau-hinh-kafka-theo-muc-tieu)).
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

## 4. Static membership: restarts without rebalancing

**Key idea:** give each instance a stable `group.instance.id` (for example the pod name) and the coordinator remembers its share. An instance that returns within `session.timeout.ms` gets exactly the same partitions back, and nobody else is disturbed.

Lab (classic, cooperative-sticky, `session.timeout.ms=20000`, two instances `pod-1` and `pod-2`):

| Step | Result |
| --- | --- |
| pod-2 off for 5 seconds, then back | pod-2 gets back exactly `[A1, B0, B2]`; pod-1 revokes **0** partitions |
| pod-2 off for 25 seconds (beyond the session timeout) | After about 22.8 seconds pod-1 takes over `[A1, B0, B2]` |

A dynamic member (no `group.instance.id`) sends LeaveGroup on close and triggers an immediate rebalance; a static member does **not**, so the coordinator waits for the session timeout.

:::tradeoff[Static membership: fewer rebalances or slower failure detection]{level=senior}
- **Gain**: a rolling deploy of 20 pods no longer causes 40 rebalances (one leave and one join per pod). Caches and local state tied to partitions are kept.
- **Cost**: when a pod really dies, its partitions are **read by nobody** until `session.timeout.ms` expires. A 5-minute session to tolerate slow deploys means 5 minutes of lag when a node dies.
- Set the session timeout a bit above a pod's (p99) restart time, no more. Each instance needs a **unique** id: two instances with the same id fence the older one (`FencedInstanceIdException`).
- Spring Kafka with `concurrency > 1` appends `-1`, `-2`… to `group.instance.id` for each child consumer.
:::

## 5. KIP-848: the new consumer protocol

**Key idea:** since Kafka 4.0, setting `group.protocol=consumer` makes the broker compute the assignment and deliver it to each consumer through heartbeats. No group leader, no JoinGroup/SyncGroup, no barrier making the whole group wait.

| | Classic | KIP-848 (`group.protocol=consumer`) |
| --- | --- | --- |
| Who computes the assignment | Group leader (client) | Coordinator (broker), `group.remote.assignor` = `uniform` (default) or `range` |
| Mechanism | JoinGroup + SyncGroup, everyone waits for everyone | Heartbeats carry a "target assignment"; each consumer releases and acquires gradually |
| One slow consumer | Slows the whole group's rebalance | Slows only its own share |
| Heartbeat, session | Client sets `heartbeat.interval.ms`, `session.timeout.ms` | Broker sets `group.consumer.heartbeat.interval.ms` (5 s), `group.consumer.session.timeout.ms` (45 s) |

In the section 3 table, KIP-848 gave the same revocation counts as cooperative-sticky (4 / 1) with no client-side assignor config. `max.poll.interval.ms` is still a client setting.

:::pitfall[Switching to `group.protocol=consumer` while keeping the old settings]{level=senior}
Under the new protocol, `partition.assignment.strategy`, `session.timeout.ms` and `heartbeat.interval.ms` are no longer the client's job. I checked with client 4.1.1: setting any of the three together with `group.protocol=consumer` makes the consumer **fail to start** (`ConfigException: session.timeout.ms cannot be set when group.protocol=CONSUMER`). Flipping the new flag with one line in a shared config file takes down every service that still sets the old values. Remove them from the client and tune them on the broker (cluster-wide) or per group with `kafka-configs --entity-type groups`. Client-side custom assignors stop working too.
:::

## 6. Liveness: alive and still working

**Key idea:** Kafka checks two different things. Heartbeats (a background thread) answer "is the process alive"; the gap between two `poll()` calls answers "is it making progress". Failing either gets you kicked out of the group.

Liveness (something good eventually happens: records eventually get processed) pairs with **safety** (something bad never happens). The slides give "at least one consumer per partition" as the safety property; it should be **at most one** consumer in the group owning a partition, plus order kept within a partition.

| Check | Who does it | Settings (default) | Fails when |
| --- | --- | --- | --- |
| Alive | Heartbeat thread to the coordinator | `heartbeat.interval.ms` 3 s, `session.timeout.ms` 45 s | Process dies, network cut, GC pause too long |
| Working | The client measures time between `poll()` calls | `max.poll.interval.ms` 300 s, `max.poll.records` 500 | One poll's processing takes too long, the processing thread hangs |

Rule: `session.timeout.ms ≥ 3 × heartbeat.interval.ms` (two missed heartbeats don't count as dead). Setting both too low keeps brokers busy and raises false alarms.

The endless-loop lab (classic, `max.poll.interval.ms=4000`, `max.poll.records=5`, 1.2 s per record, so 6 s per poll):

```text
[  287 ms] poll -> 5 records from offset 0; processing 1.2 s each
[ 6295 ms] commitSync FAILED: CommitFailedException ... consumer was kicked out of the group
[ 6296 ms] LOST [lv-slow-0]
[ 6303 ms] assigned [lv-slow-0]
[ 6309 ms] poll -> 5 records from offset 0; processing 1.2 s each
[12315 ms] commitSync FAILED: CommitFailedException ...
```

Three rounds in a row, the consumer reprocessed **the same 5 records from offset 0**. Heartbeats were steady, so from outside the consumer looked "healthy"; lag didn't drop, and every side effect repeated.

:::pitfall[A batch longer than `max.poll.interval.ms` creates a reprocessing loop]{level=senior}
Past the deadline, the client leaves the group itself; the following commit is rejected (`CommitFailedException`); the next `poll` rejoins, gets the partition back from the old committed offset, processes the same batch and overruns again. Nothing ever stops the process.

Do the math up front: `max.poll.records × p99 processing time per record < max.poll.interval.ms`, with a 2× safety margin. Example: p99 800 ms per record, interval 300 s: at most about 300 / 0.8 / 2 ≈ 187 records per poll. Raising `session.timeout.ms` does **not** help, because this is the progress check, not the heartbeat. Ways to handle long tasks (pausing partitions, async processing, splitting the pipeline) are in [partition counts, lag and long-running tasks](/en/posts/kafka-so-partition-lag-va-tac-vu-dai).
:::

::::deep[The same scenario under KIP-848, and static members that miss the poll deadline]
Rerunning the lab with `group.protocol=consumer` (twice, same result): the commit after 6 seconds **succeeded**, then the partition was reported `LOST`, the consumer rejoined and continued **from offset 5**, with no reprocessing. My guess is that the lab group had only one member: when it left, the group was empty and the broker accepted the commit. In a group where another member has already taken the partition, that commit would very likely be rejected. I **don't** rely on this behaviour; the formula in the pitfall above is still the right approach.

A static member (`group.instance.id`) that exceeds `max.poll.interval.ms` does **not** send LeaveGroup like a dynamic member. The coordinator only notices when `session.timeout.ms` expires. Meanwhile nobody makes progress on its partitions.

Quick production check: the consumer metrics `time-between-poll-avg` / `time-between-poll-max` and `last-poll-seconds-ago` (`consumer-metrics` group). `time-between-poll-max` approaching `max.poll.interval.ms` is an early warning before the loop starts.
::::

## 7. Poison pills at the client level

**Key idea:** a poison pill is a record the consumer can never process. Without a way to skip it, the consumer stays stuck at that offset forever, and the whole partition stalls.

Two kinds:

- **Deserialization errors**: the bytes aren't in the expected format. With the plain client, `poll()` throws `RecordDeserializationException` (with `topicPartition()` and `offset()`), and **the next poll throws the same error again**, because the read position doesn't move.
- **Processing errors**: deserialization works, but business logic throws (bad data, a broken constraint).

Lab: a topic with 3 records, where the record at offset 1 is 5 junk bytes instead of a 4-byte integer. The consumer read offset 0, then three polls in a row threw `RecordDeserializationException at lv-poison-0 offset 1`. After `seek(partition, 2)` it carried on with offset 2.

```java
try {
  for (var r : consumer.poll(Duration.ofMillis(500))) handle(r);
  consumer.commitSync();
} catch (RecordDeserializationException e) {
  deadLetter.send(e.topicPartition(), e.offset(), e);   // keep it for investigation
  consumer.seek(e.topicPartition(), e.offset() + 1);    // skip the broken record
}
```

In Spring Kafka, `ErrorHandlingDeserializer` + `DefaultErrorHandler` + `DeadLetterPublishingRecoverer` do this (see [part 2](/en/posts/kafka-serialization-va-schema-registry) and the [long-running tasks post](/en/posts/kafka-so-partition-lag-va-tac-vu-dai)).

:::tradeoff[Skip the poison pill or stop the partition]{level=senior}
- **Skip and send to a DLT**: the partition keeps moving and lag doesn't grow. The cost: the broken record is handled later (or never), and **per-key ordering breaks**: later events for the same key are processed before the broken one.
- **Stop the partition** (retry forever, page the on-call): absolute ordering, right for ledgers or account state transitions. The cost: one bad record stalls the whole partition.
- Middle ground: a few retries for transient errors (DB timeouts), straight to the DLT for permanent ones (deserialization, validation); for order-sensitive flows, mark that key "blocked" and route later events for **the same key** to the DLT as well.
:::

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

- Can you explain how the coordinator is chosen and why classic leaves assignment to the client?
- Can you state the cost of eager rebalancing with numbers: 10 revocations versus 4?
- Do you know range splits per topic, and when you still need range?
- Do you know what static membership trades, and what session timeout to pick?
- Can you tell heartbeats from `max.poll.interval.ms`, and compute a safe `max.poll.records`?

## Interview questions

### Junior

:::interview[Can two consumers in the same group read the same partition?]{level=junior}
**No: within a group, each partition belongs to at most one consumer. With more consumers than partitions, some sit idle.**

Two different groups are independent, and each reads all the data.
:::

:::interview[When does a consumer group rebalance?]{level=junior}
**When a consumer joins, leaves or is considered dead (missed heartbeats, exceeded `max.poll.interval.ms`), when a subscription changes, or when a topic gains partitions.**

Static membership makes a quick restart stop counting as "leave then join".
:::

### Mid

:::interview[How do eager and cooperative rebalancing differ, in numbers?]{level=mid}
**Eager revokes every partition from every consumer each time; cooperative revokes only what must move, over two rounds.**

In a 6-partition lab adding two consumers, eager (range) revoked 10 partitions from the first consumer, cooperative-sticky only 4. When the third consumer joined, cooperative moved only 2 partitions.
:::

:::interview[How do heartbeats and `max.poll.interval.ms` differ?]{level=mid}
**Heartbeats prove the process is alive and run on a background thread; `max.poll.interval.ms` proves the processing loop is moving, measured between `poll()` calls.**

A process stuck in processing still heartbeats fine; only the poll check catches it. That's why raising `session.timeout.ms` doesn't rescue a slow batch.
:::

:::interview[Can you commit offsets in `onPartitionsLost`?]{level=mid}
**You shouldn't: by then the consumer has been kicked out and the partition may belong to someone else, so the commit fails or overwrites the new owner's progress.**

Commits belong in `onPartitionsRevoked`, while the consumer is still a valid member. `onPartitionsLost` only cleans up.
:::

### Senior

:::interview[What does KIP-848 change compared with the classic protocol?]{level=senior}
**The broker computes the assignment and delivers it via heartbeats; no group leader, no JoinGroup/SyncGroup and no group-wide barrier; each consumer releases and acquires partitions gradually.**

Consequences: one slow consumer doesn't drag the group; heartbeat and session timeout are configured on the broker; the assignor is chosen with `group.remote.assignor`. It needs brokers and clients on 4.0+.
:::

:::interview[Design a consumer group so a rolling deploy of 50 pods doesn't spike lag.]{level=senior}
**KIP-848 if possible; otherwise cooperative-sticky plus static membership with a session timeout above one pod's restart time.**

Also: clean shutdown to commit before leaving, `max.poll.records` small enough that rebalances don't wait on long batches, and measure `rebalance-total` and lag during deploys to prove it.
:::

:::interview[The consumer shows no errors, heartbeats are steady, but lag doesn't drop and side effects repeat. What do you suspect?]{level=senior}
**The `max.poll.interval.ms` loop: kicked out, commit fails, the same batch comes back and gets reprocessed forever.**

Check `time-between-poll-max` and logs for `CommitFailedException`. Fix by lowering `max.poll.records` to fit worst-case processing time, or by moving long work out of the poll loop.
:::

:::interview[How do you handle poison pills and still keep per-key ordering?]{level=senior}
**Classify errors: retry transient ones, DLT permanent ones; for order-sensitive flows, block that key and route later events for the same key to the DLT too.**

Plain skipping keeps the partition moving but breaks per-key order; stopping the partition keeps order but lets one bad record block every other key. Choose by business need.
:::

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

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
