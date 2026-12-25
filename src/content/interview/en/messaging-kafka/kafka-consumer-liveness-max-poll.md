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

Kafka checks **two different things**: the **heartbeat** proves the process is alive; **`max.poll.interval.ms`** (default 5 minutes) proves the processing loop is moving. If two `poll()` calls are too far apart, the consumer **leaves the group**.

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

## 1. What are the symptoms?

Like a work shift: the guard sees you're still at your desk (heartbeat), but the manager sees no task finished in 8 minutes and hands your work to someone else.

- Lag grows with no obvious error.
- Logs show "leaving group" or "poll timeout expired".
- Commits fail and the same batch is processed **over and over**.

## 2. In what order do you fix it?

1. **Lower `max.poll.records`** so each batch finishes fast.
2. Make processing faster: batch DB writes, fewer network calls.
3. Raise `max.poll.interval.ms` if long batches are legitimate.

## 3. What about very long work?

- `pause()` the partitions, process on another thread, keep calling `poll()`, then `resume()`.
- Or move the work to a separate job queue.
- Side effects must be **idempotent**, since reprocessing can still happen.

## Follow-up questions

- **When does the heartbeat get you evicted?** No heartbeat for `session.timeout.ms` (45 s): dead process, long GC pause.
- **How to set `heartbeat.interval.ms`?** About a third of `session.timeout.ms`.
- **Trap:** "Steady heartbeats mean a healthy consumer." Heartbeats run on their own thread and don't prove the loop is moving.
