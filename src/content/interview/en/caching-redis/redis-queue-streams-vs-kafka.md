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

A List is simple but loses jobs when a worker dies. Streams have consumer groups and acks. For long retention, replay and very high volume, use Kafka.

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

## 1. `BRPOP` loses the job, `BLMOVE` keeps a copy

A worker calls `BRPOP`, receives a send-email job, and is killed in the middle of a deploy. The email was never sent but the job is already gone from the list, so nobody retries it. `BLMOVE` moves the job to a second list in the same command:

```text
BLMOVE queue processing RIGHT LEFT 0   # move to the "in progress" list
LREM processing 1 <msg>                # remove when done
```

You also need a cleanup process that moves jobs stuck too long in `processing` back to `queue`.

## 2. Streams come with acks and recovery of stuck jobs

`XREADGROUP` gives each message to one consumer in the group, which calls `XACK` when it is done. Unacked messages sit in a pending list (PEL), and `XAUTOCLAIM` hands the ones stuck for long to another consumer. Once you need acks, choose Streams and skip writing the cleanup process from section 1.

Jobs that run at a set time fit a Sorted Set better: the score is the run time, and workers take the jobs that are due.

## 3. When to move from Streams to Kafka

Streams live in RAM, and each stream sits on one node. If you already run Redis and the volume is moderate, Streams are enough. When you need to keep messages for days to replay them, or one node can't carry the load, move to Kafka, which stores data on disk and splits it over many partitions. The price is one more cluster to operate.

## Follow-up questions

- **Where does Pub/Sub fit?** Realtime notifications, local cache invalidation: places where losing a few messages is fine.
- **Jobs may run twice: what then?** Consumers must be safe to rerun (idempotent), with a dead-letter queue for jobs that keep failing.
- **Trap:** Turning on AOF and treating Redis as durable as Kafka. Replication is asynchronous, so a failover can still lose messages Redis had confirmed as written.
