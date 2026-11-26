---
title: "How do heartbeats, session.timeout.ms and max.poll.interval.ms differ, and how do you handle records that take minutes?"
level: mid
access: pro
order: 130
tags: [kafka, consumer, liveness]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-consumer-group-basics, kafka-rebalance-protocols, kafka-offset-commit-strategies]
---

## Short answer

Kafka checks two different things. Heartbeats, sent by a background thread, prove the process is alive; missing them for `session.timeout.ms` (45 seconds by default) gets you removed. `max.poll.interval.ms` (5 minutes by default) proves the processing loop is making progress: if two `poll()` calls are further apart than that, the consumer leaves the group even though heartbeats are fine. A 6-minute batch causes a rebalance, failed commits and endless reprocessing.

## Deep dive

### The classic symptom

The consumer shows no errors, heartbeats are steady, yet lag does not drop and side effects repeat (emails sent several times). Cause: a batch of `max.poll.records=500` × 1 second per record = 8 minutes > 5 minutes. The consumer is kicked out, the commit throws `CommitFailedException`, the partition goes to another consumer, which re-reads from the old offset and also times out. The loop never advances.

### Fixes, in order

1. Lower `max.poll.records` (e.g. 50) so each loop is short; this is the first move.
2. Raise `max.poll.interval.ms` to the worst-case processing time plus a margin.
3. Make processing faster: parallel I/O within the batch, timeouts on external calls.
4. For work of 6–10 minutes per record, do not hold it in the poll loop. `pause()` the partitions, process on a worker thread, keep calling `poll()` (which returns nothing) to stay alive, then `resume()` and commit. Or decouple completely: the consumer just writes a job into a stateful job table/queue, separate workers process it and report results on another topic.

```java
consumer.pause(consumer.assignment());
future = executor.submit(() -> process(record));
while (!future.isDone()) consumer.poll(Duration.ofMillis(100)); // stay alive
consumer.resume(consumer.assignment());
```

### Related settings

`heartbeat.interval.ms` should be about a third of `session.timeout.ms`. A small session timeout detects death quickly but risks false evictions during GC pauses.

## Tips & follow-ups

- When lag grows with no errors, always check the logs for "leaving group" or "poll timeout expired".
- Senior point: side effects must be idempotent, because this scenario is guaranteed to reprocess.
- **Common misconception:** steady heartbeats mean a healthy consumer. Heartbeats run on their own thread and do not prove the processing loop is running.
