---
title: "How do Redis replication, Sentinel and Cluster work, and when do you pick which?"
level: senior
access: pro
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
---

## Short answer

Redis replication is **asynchronous**, so a failover can **lose the most recent writes**. **Sentinel** handles automatic failover for data that **fits one node**; **Redis Cluster** splits the keyspace into **16384 slots** across many masters to **scale writes**.

```mermaid
flowchart TD
  Q{"Data fits one node?"} -->|"yes"| SE["Master + replicas,<br/>at least 3 Sentinels"]
  Q -->|"no, must scale writes"| C["Redis Cluster"]
  C -->|"CRC16 mod 16384"| SL["Slots across many masters"]
  SL -->|"multi-key operations"| H["Same slot via hash tag"]
```

**3 points to say:**

1. The master replies OK **before** the replica receives the write: a failover can **lose the last writes**.
2. **Sentinel** needs **≥ 3 sentinels**; with a quorum it marks ODOWN, and the elected leader promotes the best replica; clients ask sentinels for the current master.
3. **Cluster**: slot = `CRC16(key) mod 16384`, multi-key only **within one slot** (hash tag `{}`); `MOVED` updates the slot map, `ASK` is only temporary.

## 1. How does Sentinel fail over?

You need **at least 3 sentinels** on 3 different machines/zones.

1. A sentinel sees no reply from the master for `down-after-milliseconds`: **SDOWN** (subjective).
2. Enough sentinels (`quorum`) agree: **ODOWN** (objective).
3. An elected leader sentinel (needs a majority) **picks the best replica** (priority, highest offset), promotes it and reconfigures the others.
4. Clients **ask the sentinels** for the current master.

## 2. How does Cluster split keys?

- **Slot = `CRC16(key) mod 16384`**. Each master holds a slot range and has its own replicas.
- **Why 16384?** The slot bitmap in heartbeat packets is just 2 KB; 65536 slots would need 8 KB per packet, too heavy, while real clusters stay under about 1,000 nodes.
- **Hash tags**: only the part inside `{}` is hashed. `{order:42}:items` and `{order:42}:total` share a slot, so `MULTI`, Lua and `MGET` work across them. Overusing tags skews load.

## 3. How is `MOVED` different from `ASK`?

| Reply | Meaning | Client action |
|---|---|---|
| `MOVED` | The slot now belongs to another node permanently | Update the slot table |
| `ASK` | The slot is migrating | Redirect one request temporarily (send `ASKING` first), don't update the table |

Atomic slot migration (Redis 8.4 `CLUSTER MIGRATION`, Valkey 9.0 `CLUSTER MIGRATESLOTS`) copies the whole slot and hands over ownership once, so clients mostly see a single `MOVED` at the end; `ASK` and `TRYAGAIN` remain with the old key-by-key migration.

## 4. Sentinel or Cluster?

| Aspect | Sentinel | Cluster |
|---|---|---|
| Data | Fits on one node | Larger than one node |
| Write scaling | No | Yes |
| Multi-key | Anything | Same slot only |
| Numbered databases | Yes (`SELECT`) | db 0 only (Valkey 9.0 allows several) |

## Follow-up questions

- **How do you limit split-brain?** An isolated old master still accepts writes; reduce it with `min-replicas-to-write 1` and `min-replicas-max-lag 10`.
- **Can you read from replicas?** Yes, but data may be stale: not for read-after-write. Managed services (ElastiCache, MemoryDB) trade operational effort for money; MemoryDB has a durable transaction log.
- **Trap:** "With replicas, failover loses nothing." Async replication still loses the last write window.
