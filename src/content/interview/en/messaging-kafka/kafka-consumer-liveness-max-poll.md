---
title: "How do heartbeats, session.timeout.ms and max.poll.interval.ms differ, and how do you handle records that take minutes?"
level: mid
access: pro
order: 420
subtopic: consumer
tags: [kafka, consumer, liveness]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-consumer-group-basics, kafka-rebalance-protocols, kafka-offset-commit-strategies]
---

## Short answer

Kafka checks **two different things**. **Heartbeats**, sent by a background thread, prove **the process is alive**; missing them for `session.timeout.ms` (45 seconds by default) gets you removed. **`max.poll.interval.ms`** (5 minutes by default) proves **the processing loop is making progress**: if two `poll()` calls are further apart than that, the consumer leaves the group, **even with healthy heartbeats**. A 6-minute batch causes a rebalance, a failed commit and endless reprocessing.

## 1. What's the classic symptom?

No errors, steady heartbeats, but **lag doesn't drop** and side effects **repeat** (emails sent several times).

```text
max.poll.records = 500 × 1 second/record = 8 minutes > 5 minutes
→ kicked out of the group → CommitFailedException
→ the partition moves to another consumer → re-reads from the old offset → also times out → forever
```

## 2. How do you fix it, step by step?

1. **Lower `max.poll.records`** (e.g. 50) so each loop is shorter: the first fix.
2. **Raise `max.poll.interval.ms`** to the worst-case processing time plus margin.
3. **Process faster**: parallel I/O within the batch, timeouts on external calls.
4. **6–10 minutes per record**: don't keep it in the poll loop (see section 3).

## 3. What about very long work?

**`pause()`** the partitions, process on a worker thread, keep calling `poll()` (which returns nothing) to stay alive, then **`resume()`** and commit:

```java
consumer.pause(consumer.assignment());
future = executor.submit(() -> process(record));
while (!future.isDone()) consumer.poll(Duration.ofMillis(100));   // stay alive
consumer.resume(consumer.assignment());
```

Or decouple completely: the consumer only writes a job into **a stateful job table/queue**, and separate workers process it and report via another topic.

## Summary

- Heartbeat = process alive; `max.poll.interval.ms` = loop making progress.
- Batches too long: removed, commit fails, work repeats.
- Lower `max.poll.records` first.
- Long work: `pause()`/`resume()` or hand off to a job queue.
- Side effects must be idempotent.

## Follow-up questions

- **Which logs do you look for?** "leaving group" or "poll timeout expired" when lag grows without errors.
- **How do you set heartbeats?** `heartbeat.interval.ms` at about a third of `session.timeout.ms`. A small session timeout detects deaths fast but evicts consumers wrongly during GC pauses.
- **Trap:** "Steady heartbeats mean a healthy consumer." Heartbeats run on their own thread and don't prove the loop is running.

::::deep[With the new consumer protocol (KIP-848)]
Since Kafka 4.0, the new consumer group protocol (`group.protocol=consumer`) moves most coordination to the broker: the session timeout and heartbeat interval are broker settings (`group.consumer.session.timeout.ms`, `group.consumer.heartbeat.interval.ms`), and clients no longer set `session.timeout.ms`/`heartbeat.interval.ms`. `max.poll.interval.ms` remains a client setting and still decides whether a consumer counts as stuck.
::::
