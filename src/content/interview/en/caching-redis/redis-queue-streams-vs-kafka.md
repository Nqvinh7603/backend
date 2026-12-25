---
title: "How do you build a queue on Redis: List, Sorted Set, Pub/Sub, Streams, or should you move to Kafka?"
level: mid
access: pro
order: 430
subtopic: redis-patterns
tier: extended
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
  wrong:
    - "A List has no ack and no redelivery timeout. Once popped, Redis no longer holds the job."
    - "The PEL and `XAUTOCLAIM` belong to Streams with consumer groups. A List has no pending list."
    - "`LPOP` takes the element out and removes it from the list; there is no read flag."
---

## Short answer

A **List** is simple but **loses messages** when a worker dies after taking one; **Streams** have consumer groups and acknowledgements (ack). For **long retention, replay and very high volume**, use **Kafka**.

```mermaid
flowchart TD
  Q{"What does the queue need?"} -->|"simplest"| L["List + BLMOVE"]
  Q -->|"run after a time"| Z["Sorted Set"]
  Q -->|"ack, consumer groups"| S["Redis Streams"]
  Q -->|"long retention, replay"| K["Kafka"]
```

**3 points to say:**

1. Lists use `BLMOVE` so jobs are not lost.
2. Streams have acks and a pending list.
3. Long retention and big scale mean Kafka.

## 1. How do you make a List safer?

Like a postman who carries a letter out of the office and then falls off the bike: the letter is gone. `BRPOP` takes the job out; if the worker dies midway, the job vanishes.

```text
BLMOVE queue processing RIGHT LEFT 0   # move to the "in progress" list
LREM processing 1 <msg>                # remove when done
```

A cleanup process moves jobs stuck too long in `processing` back to the queue.

## 2. What can Streams do?

- `XREADGROUP`: each message goes to **one consumer** in the group, then `XACK`.
- Unacked messages sit in a pending list (PEL); `XAUTOCLAIM` hands stuck ones to another consumer.
- Delayed jobs use a Sorted Set scored by run time.

## 3. Redis Streams or Kafka?

| | Redis Streams | Kafka |
|---|---|---|
| Stored in | RAM | disk, kept for days |
| Scale | one stream per node | many partitions, many brokers |
| Operations | free if you already run Redis | a separate cluster |

## Follow-up questions

- **Where does Pub/Sub fit?** Realtime notifications, local cache invalidation: places where losing a few messages is fine.
- **Jobs may run twice: what then?** Consumers must be safe to rerun (idempotent), with a dead-letter queue for jobs that keep failing.
- **Trap:** "Redis has AOF, so it queues as durably as Kafka." Async replication can still lose acked messages on failover.
