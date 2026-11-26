---
title: "How do you build a queue on Redis: List, Sorted Set, Pub/Sub, Streams, or should you move to Kafka?"
level: mid
access: pro
order: 100
tags: [redis, queue, streams]
posts: [redis-cau-truc-du-lieu-thuc-te]
related: [redis-use-cases-data-structures, redis-persistence-rdb-aof]
---

## Short answer

A List with `LPUSH`/`BRPOP` is simple but loses a message if the worker crashes after popping. Pub/Sub is fire-and-forget: an offline subscriber misses everything. Streams have consumer groups, acks and a pending list, so they suit work queues with moderate reliability needs. For delayed jobs use a Sorted Set scored by run time. When you need long retention, replay, very high throughput or many independent consumers, pick Kafka.

## Deep dive

### A safer List

`BRPOP` removes the message; if the worker dies mid-way, it is gone. Use `BLMOVE queue processing RIGHT LEFT` to move it atomically into a "processing" list, `LREM` when done, and a reaper that pushes messages stuck too long back to the queue.

### Delayed queue with a ZSET

`ZADD delayed <runAt> <jobId>`. Workers claim atomically with Lua: `ZRANGEBYSCORE delayed 0 now LIMIT 0 10` then `ZREM`; only the worker whose `ZREM` returns 1 owns the job, so there is no double processing. If the worker crashes right after claiming, the job is lost; the fix is to claim by bumping the score to `now + visibilityTimeout` instead of removing it, and `ZREM` only when finished, so an unfinished job reappears for another worker. That makes idempotent handlers mandatory.

### Streams

`XADD`, `XREADGROUP` (each message goes to one consumer in the group), `XACK`. Unacked messages sit in the PEL; `XAUTOCLAIM` hands stuck messages to another consumer. Cap the size with `MAXLEN ~`.

| Criterion | Redis Streams | Kafka |
|---|---|---|
| Storage | RAM, bounded by memory | Disk, keeps days/weeks |
| Durability | Depends on AOF, async replication | Replication + ISR, `acks=all` |
| Scale | One stream lives on one node | Partitions across many brokers |
| Operations | Free if you already run Redis | Separate cluster |

## Tips & follow-ups

- Choose by durability and replay needs, not taste; Streams are enough for internal jobs at a few thousand msg/s.
- Follow-up: where does Pub/Sub fit? Realtime notifications and local-cache invalidation, where losing a few messages is fine.
- Senior point: every at-least-once queue needs idempotent consumers and a dead-letter path for jobs that keep failing.
- **Common misconception:** Redis has AOF, so as a queue it is as durable as Kafka. Async replication and failover can still lose acknowledged messages.
