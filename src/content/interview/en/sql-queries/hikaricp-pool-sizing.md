---
title: "How do you size a connection pool, and when do you need PgBouncer?"
level: senior
access: pro
order: 630
subtopic: connection-pool
tags: [connection-pool, hikaricp, pgbouncer, capacity]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-connection-timeout-pool-exhaustion]
quiz:
  question: "A service takes 200 requests/s and each request holds a connection for about 20 ms. By Little's Law, roughly how many connections does it need?"
  options:
    - "About 200, one connection per request in that second"
    - "About 4, plus a small margin for p99"
    - "About 20, equal to the hold time in ms"
    - "About 400, twice the throughput to absorb peaks"
  answer: 1
  why: "Connections needed ≈ throughput × hold time = 200 × 0.02 s = 4, plus a p99 margin. Using requests per second as the pool size is the mistake: each connection serves many requests one after another within a second."
---

## Short answer

Start from **Little's Law**: connections needed ≈ **throughput × connection hold time**, check it against what the DB can handle, divide by the number of instances, and keep the total **below `max_connections`**. Then load test: grow only when threads are waiting **and** the DB has headroom.

```mermaid
flowchart TD
  L["Little's Law<br/>throughput × hold time"] --> D["Check DB capacity<br/>cores × 2 + disks"]
  D --> I["Divide by instances"]
  I --> M["Total below<br/>max_connections"]
  M --> T["Load test: grow when<br/>waiting and DB has room"]
```

**3 points to say:**

1. Connections needed ≈ **throughput × hold time**, plus a p99 margin; keep the pool **small and fixed**.
2. The total across instances (at the **maximum pod count**) must be **< `max_connections`**; with many instances put **PgBouncer** in between, minding transaction-mode limits.
3. **Virtual threads** do not need a bigger pool, but they do need **short timeouts**.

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

## Follow-up questions

- **Which metrics matter?** `hikaricp.connections.pending`, `.usage` (hold time), `.acquire` (wait to borrow).
- **Can API and batch share a pool?** Better to split pools so batch doesn't starve the API.
- **Trap:** "Pool size = Tomcat thread count (200)." Almost always far too big.
