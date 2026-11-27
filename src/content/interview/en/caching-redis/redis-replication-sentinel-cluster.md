---
title: "How do Redis replication, Sentinel and Cluster work, and when do you pick which?"
level: senior
access: pro
order: 180
tags: [redis, replication, sentinel, cluster]
posts: [redis-persistence-replication-cluster]
related: [redis-persistence-rdb-aof, redis-lock-fencing-token, redis-latency-hot-key-big-key]
---

## Short answer

Redis replication is asynchronous: the master replies OK before replicas receive the write, so a failover can lose the latest writes. Sentinel watches one master and its replicas and fails over automatically when a majority of sentinels agree the master is down; it fits when data fits on one node. Redis Cluster splits the keyspace into 16384 slots across several masters, scaling writes and failing over automatically; in exchange, clients must be cluster-aware and multi-key operations are limited to one slot.

## Deep dive

### Sentinel

Run at least 3 sentinels on 3 different machines/zones. A sentinel that sees no reply from the master for `down-after-milliseconds` marks it SDOWN; once `quorum` sentinels agree it becomes ODOWN; an elected leader sentinel (needs a majority) picks the best replica (priority, highest offset), promotes it and reconfigures the others. Clients ask the sentinels who the current master is.

### Cluster

- Slot = `CRC16(key) mod 16384`. Each master owns a slot range and has its own replicas.
- Why 16384: the slot bitmap in each heartbeat packet is only 2 KB; 65536 slots would need 8 KB per packet, too heavy, while real clusters stay under about 1000 nodes.
- Hash tags: only the part inside `{}` is hashed, so `{order:42}:items` and `{order:42}:total` share a slot and can be used together in `MULTI`, Lua, `MGET`. Overusing a tag skews load.
- `MOVED`: the slot now belongs to another node permanently, and the client updates its slot map. `ASK`: the slot is migrating, a one-off redirect for this request (send `ASKING` first) without updating the map.
- Atomic slot migration (Redis 8.4 `CLUSTER MIGRATION`, Valkey 9.0 `CLUSTER MIGRATESLOTS`) copies the whole slot and hands over ownership once, so clients mostly see a single `MOVED` at the end; `ASK` and `TRYAGAIN` remain with the legacy key-by-key migration.

| | Sentinel | Cluster |
|---|---|---|
| Data size | Fits one node | Larger than one node |
| Write scaling | No | Yes |
| Multi-key | Free | Same slot only |
| Numbered DBs | Yes (`SELECT`) | db 0 only (Valkey 9.0 allows several) |

## Tips & follow-ups

- Split-brain: an isolated old master still accepts writes; mitigate with `min-replicas-to-write 1` and `min-replicas-max-lag 10`.
- Follow-up: replica reads can be stale; do not use them for read-your-writes.
- Senior point: managed services (ElastiCache, MemoryDB) trade money for ops; MemoryDB adds a durable transaction log.
- **Common misconception:** having replicas means no data loss on failover. Async replication still loses the last write window.
