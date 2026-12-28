---
title: "How do heartbeats, session.timeout.ms and max.poll.interval.ms differ, and how do you handle records that take minutes?"
level: mid
access: pro
order: 430
subtopic: consumer
tier: extended
tags: [kafka, consumer, liveness]
posts: [kafka-consumer-group-rebalance-va-liveness, cau-hinh-kafka-theo-muc-tieu, kafka-so-partition-lag-va-tac-vu-dai]
related: [kafka-consumer-group-basics, kafka-rebalance-protocols, kafka-offset-commit-strategies]
quiz:
  question: "Each `poll()` returns 500 records that take 8 minutes to process; `max.poll.interval.ms` is the default 5 minutes and heartbeats are steady. What happens?"
  options:
    - "Nothing, steady heartbeats keep the consumer in the group"
    - "The broker extends the deadline since the consumer is alive"
    - "The consumer is removed after the 45-second `session.timeout.ms`"
    - "The consumer leaves the group, the commit fails and the batch is reprocessed"
  answer: 3
  why: "Heartbeats only prove the process is alive; exceeding `max.poll.interval.ms` between two `poll()` calls makes the consumer leave the group even with steady heartbeats. The first fix is lowering `max.poll.records`."
  wrong:
    - "Heartbeats only show the process is alive. The `poll()` loop has its own limit, `max.poll.interval.ms`, and 8 minutes exceeds 5."
    - "Nothing extends it automatically. `max.poll.interval.ms` is a fixed limit; a longer one must be configured."
    - "`session.timeout.ms` only counts when heartbeats stop. Here they are steady; what is exceeded is `max.poll.interval.ms`."
---

## Short answer

The heartbeat shows the process is alive; without one for `session.timeout.ms` the consumer is removed. `max.poll.interval.ms` (default 5 minutes) limits the gap between two `poll()` calls; past it, the consumer leaves the group by itself.

```mermaid
flowchart TD
  P["poll returns 500 records"] --> X["Processing takes 8 minutes"]
  X --> O{"Over max.poll.interval.ms?"}
  O -->|"yes"| L["Leaves group, commit fails"]
  L --> R["Batch processed again"]
  O -->|"no"| C["Commit, poll again"]
```

**3 points to say:**

1. Steady heartbeats aren't enough.
2. Lower `max.poll.records` first.
3. Long work: split it out, stay idempotent.

## 1. An 8-minute batch exceeds `max.poll.interval.ms`

Take 500 records, each calling an API for nearly a second: the batch needs about 8 minutes. Heartbeats run on their own thread, so they keep going out. At minute 5 there has been no new `poll()`, so the consumer leaves the group and its partitions go to another consumer.

Three minutes later the old batch finishes, but the commit fails because the partitions have a new owner. That owner reads the same batch again and runs over the limit too. The log shows "leaving group" or "poll timeout has expired" while lag keeps growing.

## 2. Lower `max.poll.records` before raising the timeout

At the same speed, `max.poll.records=100` gives batches of about 1.6 minutes, well inside the limit. After that, work on the processing itself, for example by batching DB writes or making fewer network calls.

Raise `max.poll.interval.ms` only when long batches are legitimate. The cost is that a consumer that really hangs takes longer to be noticed.

## 3. Records that take minutes need `pause()` or a separate queue

You can `pause()` the partitions, process on another thread and keep calling `poll()`. When the work is done, commit and `resume()`. If a job runs for tens of minutes, move it to a separate job queue.

Either way a record can still be processed twice, so writes must be idempotent.

## Follow-up questions

- **When is a consumer removed because of heartbeats?** After `session.timeout.ms` (45 s) without one, usually from a dead process or a long GC pause.
- **How do you set `heartbeat.interval.ms`?** About a third of `session.timeout.ms`.
- **Trap:** Don't call a consumer healthy just because it sends heartbeats. The processing loop can be completely stuck while the heartbeat thread carries on.
