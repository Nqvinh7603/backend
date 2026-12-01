---
title: "How do you build a queue on Redis: List, Sorted Set, Pub/Sub, Streams, or should you move to Kafka?"
level: mid
access: pro
order: 430
subtopic: redis-patterns
tags: [redis, queue, streams]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, redis-persistence-rdb-aof]
quiz:
  question: "A worker does `LPOP` on a job from a Redis List, then crashes before finishing it. What happens to the job?"
  options:
    - "Redis puts it back on the list after a timeout"
    - "It sits in the PEL waiting for `XAUTOCLAIM`"
    - "It is lost, because pop removed it from the list"
    - "It stays on the list, since pop only marks it read"
  answer: 2
  why: "Pop removes the element at once and a List has no ack. To be safe, `BLMOVE` it to a processing list with a reaper, or use Streams with a PEL and `XACK`; the PEL belongs to Streams, not Lists."
---

## Short answer

Choose by the reliability you need: a **List** is simple but **loses messages** when a worker crashes after popping, **Pub/Sub** loses messages while a subscriber is offline, **Streams** have consumer groups and acks, a **Sorted Set** gives you a delay queue. For **long retention, replay and very high throughput**, choose **Kafka**.

```mermaid
flowchart TD
  Q{"What does the queue need?"} -->|"simplest possible"| L["List + BLMOVE"]
  Q -->|"run after a time"| Z["Sorted Set, score is time"]
  Q -->|"acks, consumer groups"| S["Redis Streams"]
  Q -->|"long retention, replay"| K["Kafka"]
  Q -->|"broadcast, loss is fine"| P["Pub/Sub"]
```

**3 points to say:**

1. **List**: use `BLMOVE` into a "processing" list plus a **reaper** so messages survive a dying worker.
2. A **ZSET** works as a delay queue, claimed with a **visibility timeout**; jobs can run again, so **handlers must be idempotent**.
3. **Streams**: consumer groups, `XACK`, the **PEL** and `XAUTOCLAIM`; but they live in RAM, one stream per node, so for retention and big scale use **Kafka**.

## 1. How do you make a List safer?

`BRPOP` removes the message from the list; if the worker dies midway, the message is gone.

```text
BLMOVE queue processing RIGHT LEFT 0   # atomically move to an "in progress" list
... process ...
LREM processing 1 <msg>                # remove when done
```

A **reaper** moves messages stuck too long in `processing` back to the queue.

## 2. A delayed queue with a ZSET?

- `ZADD delayed <runAt> <jobId>`.
- Workers claim with Lua: `ZRANGEBYSCORE delayed 0 now LIMIT 0 10`; only the worker whose `ZREM` returns 1 owns the job.
- **A crash right after claiming loses the job.** The fix: claim by **setting the score to `now + visibilityTimeout`** instead of removing, and `ZREM` only when done; if it expires, the job reappears for another worker.

Because jobs can run again, **handlers must be idempotent**.

## 3. What can Streams do?

- `XADD`; `XREADGROUP`: each message goes to **one consumer** in the group; `XACK`.
- Unacked messages sit in the **PEL** (pending entries list); `XAUTOCLAIM` hands stuck ones to another consumer.
- Cap the size with `MAXLEN ~`.

## 4. Redis Streams or Kafka?

| Aspect | Redis Streams | Kafka |
|---|---|---|
| Storage | RAM, bounded by memory | Disk, kept for days/weeks |
| Durability | Depends on AOF, async replication | Replication + ISR, `acks=all` |
| Scaling | One stream lives on one node | Partitions across many brokers |
| Operations | Free if you already run Redis | A separate cluster |

## Follow-up questions

- **What is Pub/Sub good for?** Realtime notifications, local-cache invalidation: places where losing a few messages is fine.
- **How far do Streams go?** Internal jobs at a few thousand messages per second; choose by durability and replay needs, not taste.
- **What does any at-least-once queue need?** Idempotent consumers and a dead-letter path for jobs that keep failing.
- **Trap:** "Redis has AOF, so a Redis queue is as durable as Kafka." Async replication and failover can still lose acknowledged messages.
