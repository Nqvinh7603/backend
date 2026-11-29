---
title: "How do you build a queue on Redis: List, Sorted Set, Pub/Sub, Streams, or should you move to Kafka?"
level: mid
access: pro
order: 430
subtopic: redis-patterns
tags: [redis, queue, streams]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, redis-persistence-rdb-aof]
---

## Short answer

A **List** with `LPUSH`/`BRPOP` is simple but **loses messages** if a worker crashes after popping. **Pub/Sub** is fire-and-forget: offline subscribers miss everything. **Streams** have consumer groups, acks and a pending list: good for job queues needing **moderate reliability**. Delayed queues use a **Sorted Set** scored by run time. When you need **long retention, replay, very high throughput** or many independent consumers, choose **Kafka**.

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

## Summary

- List: simple; use `BLMOVE` + a reaper to avoid loss.
- Pub/Sub: offline means missed.
- ZSET: delayed queues, claimed with a visibility timeout.
- Streams: consumer groups, acks, PEL.
- Long retention, replay, high throughput: Kafka.

## Follow-up questions

- **What is Pub/Sub good for?** Realtime notifications, local-cache invalidation: places where losing a few messages is fine.
- **How far do Streams go?** Internal jobs at a few thousand messages per second; choose by durability and replay needs, not taste.
- **What does any at-least-once queue need?** Idempotent consumers and a dead-letter path for jobs that keep failing.
- **Trap:** "Redis has AOF, so a Redis queue is as durable as Kafka." Async replication and failover can still lose acknowledged messages.
