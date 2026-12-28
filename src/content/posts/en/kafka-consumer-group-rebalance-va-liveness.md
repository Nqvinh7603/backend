---
title: "Inside Kafka consumer groups: rebalancing, assignors, static membership and liveness"
description: "Every deploy of 20 pods sends lag up for ten minutes, and one consumer spends an afternoon processing the same 5 records again and again. Two incidents that lead to how a consumer group shares out partitions, and how Kafka decides whether a consumer is still working."
date: 2026-11-18
area: messaging
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [consumer-group, rebalance, cooperative-sticky, static-membership, kip-848, consumer-liveness]
---

> **Kafka internals** series: [1. Inside the producer](/en/posts/kafka-producer-ben-trong) · **2. Consumer groups, rebalancing and liveness**

:::summary
Whenever a pod leaves or joins a group, Kafka shares out the partitions again, and the default way of doing it stops the whole group. Moving to the new protocol in Kafka 4 or to `CooperativeStickyAssignor`, plus a fixed `group.instance.id`, makes deploys much calmer. Processing one batch over and over is a different problem: the batch takes longer than `max.poll.interval.ms`, and raising `session.timeout.ms` won't cure it.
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

A service has 20 pods with one consumer each, reading a topic of 60 partitions. Every deploy sends lag shooting up, and it takes about ten minutes to come down. The log shows around 40 rebalances per deploy: one when each pod stops and one when it starts.

The same month, another consumer spends a whole afternoon processing the same 5 records from offset 0. It hasn't died, its heartbeat is steady, and the dashboard is green.

## Why one pod stopping halts the other 19

Within a group, each partition is given to one consumer. When someone joins or leaves, the partitions have to be shared out again, which is called a rebalance. One broker runs it, the coordinator, but the one that works out who gets what is a consumer in the group.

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

The Java client's default is range, and range is eager: every consumer hands back everything it holds, waits for the new plan and picks up its share again. I measured it on Kafka 4.3 with two topics of 3 partitions each, adding a second and then a third consumer. The first consumer had partitions taken away 10 times. `CooperativeStickyAssignor` did the same job with 4, because it only takes back what has to move.

If your brokers and clients are all on 4.x, set `group.protocol=consumer`. With this protocol (KIP-848) the broker works out the plan and tells each consumer separately, so the group never has to wait for itself. If you can't yet, name `CooperativeStickyAssignor` explicitly. The default list already has it behind range, so one rolling deploy that removes range is enough. Keep range when you join two topics and need the same partition number on the same consumer.

## Gone for 40 seconds, then back

A smoother rebalance is still a rebalance. In a deploy, a pod is away for some 40 seconds and then returns, so the best thing is to leave its share where it is.

`group.instance.id` does this (static membership). A pod with a fixed name doesn't announce that it is leaving, and the coordinator keeps its place until `session.timeout.ms` runs out. Set that a little above the restart time, around 60 seconds, and a deploy causes no rebalance at all. The price is that when a pod really dies, nobody reads its partitions for those 60 seconds. The name must stay the same across restarts, so on Kubernetes use a StatefulSet.

## Alive but not moving forward

Kafka checks a consumer in two ways. A background thread sends heartbeats, and 45 seconds of silence means it is dead. For `poll()`, the time between two calls must not exceed `max.poll.interval.ms`, 5 minutes by default.

The consumer in the second story took 5 records and needed 6 seconds for them, while its limit was only 4. It was removed from the group, its commit was refused with a `CommitFailedException`, and the next `poll()` rejoined and received the same 5 records from the old offset. The heartbeat stayed steady because the background thread has nothing to do with processing. Raising `session.timeout.ms` doesn't help here either.

To avoid this, do the sum beforehand. Multiply `max.poll.records` by the p99 processing time of one record, and keep the result under half of `max.poll.interval.ms`. The metric `time-between-poll-max` getting close to the limit is your early warning.

## A broken record at the front

There is another way to stand still: a record that can't be read, such as broken JSON. `poll()` throws, and next time it throws the same error at the same offset. You have to step over it yourself.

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

When you step over a record, later events with the same key are processed before it. For notifications that is fine. For a ledger, stop the partition and call whoever is on duty. Spring Kafka has `ErrorHandlingDeserializer` and `DefaultErrorHandler` for this, covered in [the Spring Kafka post](https://steelreed.com/en/posts/spring-kafka-spring-amqp-thuc-chien/).

If you go with `group.protocol=consumer`, remove `SESSION_TIMEOUT_MS` and `PARTITION_ASSIGNMENT_STRATEGY` from the code above. Leave them in and the consumer won't start: `session.timeout.ms cannot be set when group.protocol=CONSUMER`. That limit is now set on the broker.

## Exercises

### Exercise 1: Read the log of the loop

Consumer log: `poll -> 5 records from offset 0`, 6 seconds later `commitSync FAILED: CommitFailedException ... kicked out of the group`, then `LOST [orders-0]`, `assigned [orders-0]`, and again `poll -> 5 records from offset 0`. It repeats three times. The config has `max.poll.interval.ms=4000`, `max.poll.records=5`, and each record takes 1.2 seconds. What do you change in the first 15 minutes, and what is the lasting fix?

::::deep[Solution to Exercise 1]
5 × 1.2 = 6 seconds, over the limit of 4, so every round it is removed before it can commit.

In the first 15 minutes, lower `max.poll.records` to 1 or raise `max.poll.interval.ms`, and redeploy.

For the long run, work out `max.poll.records` from the p99 and leave twice the room. If a single record is slow by nature, move it to a separate jobs table and commit once the job is written there. Check the data too: every round really processed those 5 records, so anything that isn't idempotent has been written more than once.
::::

### Exercise 2: "Raise the session timeout to 5 minutes"

20 pods, 60 partitions, the default assignor, about 40 seconds per pod restart. To get rid of the lag during deploys, an AI suggests raising `session.timeout.ms` to 5 minutes. Does that help, and what would you do, in what order?

::::deep[Solution to Exercise 2]
On its own, no. A consumer without `group.instance.id` announces that it is leaving when it shuts down, so the rebalance happens immediately and no timeout is involved. And when a pod really dies, its partitions sit unread for 5 minutes.

The order I would follow:

1. If brokers and clients are all on 4.x, turn on `group.protocol=consumer`.
2. If not, move to `CooperativeStickyAssignor`, with one rolling deploy that removes range from the list.
3. Add `group.instance.id=${POD_NAME}` with a StatefulSet and a session timeout of around 60 seconds.
4. Look at how long a batch takes, because a rebalance still waits for consumers to finish the batch in hand.
::::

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
