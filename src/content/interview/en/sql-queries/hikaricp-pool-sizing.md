---
title: "How do you size a connection pool, and when do you need PgBouncer?"
level: senior
access: pro
order: 1220
tags: [connection-pool, hikaricp, pgbouncer, capacity]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-connection-timeout-pool-exhaustion]
---

## Short answer

Start from Little's Law: connections needed ≈ throughput × connection hold time; compare with DB capacity (the classic hint `cores × 2 + disks`), divide by the number of instances and make sure the total stays below `max_connections`. Then load test and watch `pending`, `usage` and DB CPU/IO. Increase only when there are waiters and the DB has headroom; if the DB is saturated, reduce hold time instead. With too many instances, put PgBouncer in between.

## Deep dive

### A worked estimate

500 req/s, each holding a connection for 8 ms on average → about 4 concurrent connections; add headroom for p99 → 8–10. With 20 pods × 10 = 200 connections: in PostgreSQL each connection is a process (a few MB of RAM), and too many connections increase context switching and lock contention, so throughput drops rather than rises. A small, fixed pool (`minimumIdle = maximumPoolSize`) is usually best.

### Virtual threads

No need to grow the pool: the DB still processes the same amount in parallel. But previously 200 Tomcat threads naturally capped the number of waiters; with virtual threads thousands of requests can wait for a connection, so `connectionTimeout` must be short and you want an explicit concurrency limit (semaphore, bulkhead). On JDK 21–23 watch for pinning when the driver uses `synchronized` around I/O (JDK 24 removed most of it).

### PgBouncer transaction mode

It multiplexes thousands of client connections onto a few dozen server connections, but the server connection is returned after each transaction, which breaks anything session-scoped: session-level `SET`, session advisory locks, `LISTEN/NOTIFY`, temp tables, `WITH HOLD` cursors, server-side prepared statements. Workarounds: `SET LOCAL` inside the transaction, PgBouncer 1.21+ with `max_prepared_statements`, or `prepareThreshold=0` in pgjdbc.

## Tips & follow-ups

- Metrics to watch: `hikaricp.connections.pending`, `.usage` (hold time), `.acquire` (time to borrow).
- With pod autoscaling, compute total connections at the maximum pod count, not the average.
- Senior point: separate pools for different workloads (API vs batch) so batch jobs cannot starve the API.
- **Common misconception:** pool size = Tomcat thread count (200) — almost always far too large.
