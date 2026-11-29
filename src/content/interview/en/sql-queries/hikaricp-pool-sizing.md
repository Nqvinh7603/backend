---
title: "How do you size a connection pool, and when do you need PgBouncer?"
level: senior
access: pro
order: 630
subtopic: connection-pool
tags: [connection-pool, hikaricp, pgbouncer, capacity]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-connection-timeout-pool-exhaustion]
---

## Short answer

Start from **Little's Law**: connections needed ≈ **throughput × connection hold time**. Check it against the DB's capacity (the classic hint `cores × 2 + spindles`), divide across instances, and keep the total **below `max_connections`**. Then load test: grow only when threads wait **and** the DB has headroom. With many instances, put **PgBouncer** in between.

## 1. A worked example?

```text
500 req/s × 8 ms hold time   = ~4 concurrent connections
Add headroom for p99          = 8–10 per instance
20 pods × 10                  = 200 connections to the DB
```

In PostgreSQL each connection is **a process** (a few MB of RAM). Too many connections increase context switching and lock contention: **throughput drops**, it doesn't rise.

## 2. Fixed or elastic pool?

**Small and fixed** (`minimumIdle = maximumPoolSize`) is usually best: no time spent opening connections as load climbs.

## 3. Do virtual threads need a bigger pool?

**No.** The DB can still only do so much in parallel. But note:

- Before, 200 Tomcat threads **naturally capped** how many waited. With virtual threads **thousands** of requests can wait for a connection.
- So `connectionTimeout` must be short, and you want an explicit concurrency limit (semaphore, bulkhead).
- JDK 21–23: `synchronized` around I/O in a driver **pins** the carrier thread. Since JDK 24 (JEP 491, included in Java 25 LTS) most of this pinning is gone.

## 4. What breaks under PgBouncer transaction mode?

It multiplexes thousands of client connections onto a few dozen server connections, but a server connection is **returned after every transaction**. Anything tied to a session breaks:

- Session-level `SET`, session advisory locks, `LISTEN/NOTIFY`.
- Temp tables, `WITH HOLD` cursors.
- Server-side prepared statements.

**Workarounds**: `SET LOCAL` inside the transaction; PgBouncer 1.21+ with `max_prepared_statements`; or `prepareThreshold=0` in pgjdbc.

## Summary

- Connections needed = throughput × hold time, plus p99 headroom.
- Total across instances (at **maximum** pod count) < `max_connections`.
- Small, fixed pool; grow only when there's waiting and DB headroom.
- Virtual threads don't need a bigger pool, they need short timeouts.
- Many instances: PgBouncer, minding transaction-mode limits.

## Follow-up questions

- **Which metrics matter?** `hikaricp.connections.pending`, `.usage` (hold time), `.acquire` (wait to borrow).
- **Can API and batch share a pool?** Better to split pools so batch doesn't starve the API.
- **Trap:** "Pool size = Tomcat thread count (200)." Almost always far too big.
