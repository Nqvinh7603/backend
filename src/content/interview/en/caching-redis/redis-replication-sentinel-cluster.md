---
title: "How do Redis replication, Sentinel and Cluster work, and when do you pick which?"
level: senior
access: max
order: 510
subtopic: redis-ops
tags: [redis, replication, sentinel, cluster]
posts: [redis-persistence-replication-cluster]
related: [redis-persistence-rdb-aof, redis-lock-fencing-token, redis-latency-hot-key-big-key]
quiz:
  question: "The master accepts a `SET`, replies OK, then dies before the replica gets it. Sentinel promotes the replica. What happens to that write?"
  options:
    - "It is kept, since the master only replies OK once a replica has it"
    - "Sentinel replays it from its own log onto the new master"
    - "The client resends it after getting a `MOVED` error"
    - "It is lost, because Redis replication is asynchronous"
  answer: 3
  why: "The master replies OK before the replica receives the write, so failover can lose the last writes. Sentinel only monitors and promotes, it stores no data; `MOVED` is about Cluster slots."
  wrong:
    - "The master replies OK as soon as it applies the write itself; it does not wait for a replica."
    - "Sentinel only monitors and promotes. It keeps no log of writes to replay."
    - "The client already got OK, so it has no reason to resend. `MOVED` is a slot redirect in Cluster, unrelated to Sentinel."
---

## Short answer

Redis replication is **asynchronous**, so a failover can **lose the last writes**. **Sentinel** switches master automatically when data **fits on one node**; **Cluster** spreads keys over many masters to **scale writes**.

```mermaid
flowchart TD
  Q{"Data fits on one node?"} -->|"yes"| SE["Master + replicas,<br/>at least 3 Sentinels"]
  Q -->|"no"| C["Redis Cluster"]
  C -->|"CRC16 mod 16384"| SL["Slots over many masters"]
```

**3 points to say:**

1. Replicas can still lose the last writes.
2. Sentinel needs at least 3 machines.
3. Cluster: keys used together must share a slot.

## 1. Why can a failover lose data?

Like a secretary who writes the minutes before sending the copy: if they leave suddenly before sending, the copy misses the last line. The master replies OK **before** the replica receives the command.

## 2. How does Sentinel switch the master?

1. One sentinel sees the master silent for too long.
2. Once enough sentinels agree (quorum), the master is considered dead.
3. An elected leader sentinel promotes the best replica.
4. Clients ask the sentinels which node is the master now.

## 3. How does Cluster split keys?

- Slot = `CRC16(key) mod 16384`; each master owns a range of slots.
- Multi-key commands (`MGET`, Lua) only work when keys share a slot; use hash tags: `{order:42}:items` and `{order:42}:total`.
- `MOVED`: the slot now lives on another node for good; `ASK`: it is moving, redirect just this request.

## Follow-up questions

- **How do you limit split-brain?** `min-replicas-to-write 1` so an isolated master stops taking writes.
- **Can you read from replicas?** Yes, but they may be stale; avoid it when you must read right after a write.
- **Trap:** "With replicas, failover never loses data." Async replication still loses the last writes.
