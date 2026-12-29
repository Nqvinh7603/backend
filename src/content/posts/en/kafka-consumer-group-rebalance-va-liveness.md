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
### Rebalancing in the classic protocol
Every group has one broker as its **coordinator** and one consumer as group leader, which computes the assignment. In eager mode the whole group stops reading until it is done.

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

### Four partition assignors compared
A good assignor spreads partitions evenly and moves few of them. This was measured with two 3-partition topics, adding consumer c2 and then c3.

| Assignor | Revocations on c1 / c2 | Partitions moved when c3 joins |
| --- | --- | --- |
| Range (eager) | 10 / 2 | 4 |
| RoundRobin (eager) | 9 / 3 | 4 |
| CooperativeSticky | 4 / 1 | 2 |
| KIP-848 `uniform` | 4 / 1 | 2 |

### Static membership with group.instance.id
**Static membership** means giving each pod a fixed `group.instance.id`. A pod that restarts within `session.timeout.ms` gets its partitions back without a rebalance.

- A rolling deploy of 20 pods no longer causes 40 rebalances
- If a pod really dies, its partitions wait for the session timeout
- Set the session timeout above the p99 pod restart time
- If two instances share an id, the classic protocol fences the old one

### The new consumer group protocol, KIP-848
Since Kafka 4.0, with `group.protocol=consumer` the broker computes the assignment and sends it in heartbeats. The group no longer stops to wait for everyone.

| | Classic | KIP-848 |
| --- | --- | --- |
| Who assigns | Group leader (client) | Coordinator (broker) |
| One slow consumer | Slows the whole group | Slows only its share |
| Session, heartbeat | Set by the client | Set by the broker |

### Heartbeats and max.poll.interval.ms
**Heartbeats** from a background thread show the process is running; 45 seconds without one removes it. **`max.poll.interval.ms`** limits the time between `poll()` calls, 5 minutes by default.

```mermaid
flowchart TD
  A["poll 5 records, 6 s to process"] --> B["Exceeds max.poll.interval.ms 4 s"]
  B --> C["Kicked out, commitSync fails"]
  C --> D["Gets the partition back at the old offset"]
  D --> A
```

### Skipping a record that can't be deserialised
A broken record makes `poll()` throw `RecordDeserializationException` at the same offset every time. Save the record somewhere, then `seek` to the next offset.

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
- Within a group, each partition is given to one consumer.
- The Java client still uses range by default.
- Keep `max.poll.records` × p99 per record under half of `max.poll.interval.ms`.
- `KafkaConsumer` throws if you call `subscribe()` without a `group.id`.
### Interview points
- Eager vs cooperative? → Eager returns every partition; cooperative revokes only what must move.
- Heartbeat vs `max.poll.interval.ms`? → Heartbeats show the process is running; the poll interval checks that processing makes progress.
- How do you roll out 50 pods without lag? → Static membership with cooperative-sticky or KIP-848.
### Common mistakes
- Raising `session.timeout.ms` when batches are slow, which has no effect.
- Committing in `onPartitionsLost`, when another consumer may own the partition.
- Enabling KIP-848 but keeping `session.timeout.ms` on the client, so it won't start.
::::

A service has 20 pods with one consumer each, reading a topic of 60 partitions. Every deploy sends lag shooting up, and it takes about ten minutes to come down. The log shows around 40 rebalances per deploy: one when each pod stops and one when it starts.

The same month, another consumer spends a whole afternoon processing the same 5 records from offset 0. The process is running, its heartbeat is steady, and the dashboard shows no errors.

## Eager rebalancing stops the whole consumer group

Within a group, each partition is given to one consumer. When a consumer joins or leaves, the partitions have to be shared out again, which is called a rebalance. One broker, the coordinator, runs it. Working out which consumer gets which partition is done by one consumer in the group, called the group leader.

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

If your brokers and clients are all on 4.x, set `group.protocol=consumer`. With this protocol (KIP-848) the broker works out the plan and tells each consumer separately, so the whole group never has to stop and wait. If you can't upgrade yet, name `CooperativeStickyAssignor` explicitly. The default list already has it behind range, so one rolling deploy that removes range is enough. Keep range when you join two topics and need the same partition number on the same consumer.

## Static membership avoids a rebalance when a pod restarts

A cooperative rebalance is lighter, but partitions are still shared out again. In a deploy, each pod is down for only about 40 seconds, so it is best to keep its partitions for it while it restarts.

Setting `group.instance.id` on the consumer does this, and it is called static membership. A pod with a fixed id doesn't announce that it is leaving, and the coordinator keeps its partitions until `session.timeout.ms` runs out. Set that a little above the restart time, around 60 seconds, and a deploy causes no rebalance at all. The price is that when a pod really dies, nobody reads its partitions for those 60 seconds. The id must stay the same across restarts, so on Kubernetes use a StatefulSet.

## Exceeding max.poll.interval.ms removes a consumer from the group

Kafka checks a consumer in two ways. The first is the heartbeat sent by a background thread: after 45 seconds without one, the consumer is considered dead. The second is `poll()`: the time between two calls must not exceed `max.poll.interval.ms`, 5 minutes by default.

The consumer in the second incident took 5 records and needed 6 seconds for them, while its limit was only 4. It was removed from the group, its commit was refused with a `CommitFailedException`, and the next `poll()` rejoined and received the same 5 records from the old offset. The heartbeat stayed steady because the background thread has nothing to do with processing. Raising `session.timeout.ms` doesn't help here either.

To avoid this, work out in advance how long a batch takes. Multiply `max.poll.records` by the p99 processing time of one record, and keep the result under half of `max.poll.interval.ms`. The metric `time-between-poll-max` getting close to the limit is your early warning.

## A record that can't be deserialised blocks the partition

A consumer can also get stuck on a record that can't be deserialised, such as broken JSON. `poll()` throws, and next time it throws the same error at the same offset. Your code has to `seek` past the record itself.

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

When you skip a record, later events with the same key are processed before it. For notifications that is fine. For accounting data, stop the partition and alert whoever is on call. Spring Kafka has `ErrorHandlingDeserializer` and `DefaultErrorHandler` for this, covered in [the Spring Kafka post](https://steelreed.com/en/posts/spring-kafka-spring-amqp-thuc-chien/).

If you go with `group.protocol=consumer`, remove `SESSION_TIMEOUT_MS` and `PARTITION_ASSIGNMENT_STRATEGY` from the code above. Leave them in and the consumer won't start: `session.timeout.ms cannot be set when group.protocol=CONSUMER`. That limit is now set on the broker.

## Exercises

### Exercise 1: Read the log of a consumer repeating one batch

Consumer log: `poll -> 5 records from offset 0`, 6 seconds later `commitSync FAILED: CommitFailedException ... kicked out of the group`, then `LOST [orders-0]`, `assigned [orders-0]`, and again `poll -> 5 records from offset 0`. It repeats three times. The config has `max.poll.interval.ms=4000`, `max.poll.records=5`, and each record takes 1.2 seconds. What do you change in the first 15 minutes, and what is the lasting fix?

::::deep[Solution to Exercise 1]
5 × 1.2 = 6 seconds, over the limit of 4, so every round it is removed before it can commit.

In the first 15 minutes, lower `max.poll.records` to 1 or raise `max.poll.interval.ms`, and redeploy.

For the long run, work out `max.poll.records` from the p99 and leave twice the room. If a single record is slow by nature, move it to a separate jobs table and commit once the job is written there. Check the data too: every round really processed those 5 records, so anything that isn't idempotent has been written more than once.
::::

### Exercise 2: Raising session.timeout.ms to reduce deploy lag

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
