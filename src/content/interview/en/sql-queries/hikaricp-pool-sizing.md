---
title: "How do you size a connection pool, and when do you need PgBouncer?"
level: senior
access: max
order: 650
subtopic: connection-pool
tier: extended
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
  wrong:
    - "Each connection is held for only 20 ms, so it serves about 50 requests in a row per second, not one."
    - "20 is the hold time, not a connection count. Multiply it by throughput: 200 × 0.02 s = 4."
    - "The peak margin is added to the 4, not to throughput. 400 connections is a hundred times the need and only loads the DB."
---

## Short answer

By Little's law, connections needed ≈ requests per second × time each one holds a connection, plus a margin. The total across instances must stay below `max_connections`. Then load test and adjust.

```mermaid
flowchart TD
  L["Little's Law<br/>throughput × hold time"] --> D["Check DB capacity<br/>cores × 2 + disks"]
  D --> I["Divide by instances"]
  I --> M["Total below<br/>max_connections"]
  M --> T["Load test: grow when<br/>waiting and DB has room"]
```

**3 points to say:**

1. Connections ≈ throughput × hold time.
2. Total across pods below `max_connections`.
3. Virtual threads don't need a bigger pool.

## 1. Sizing a pool for 500 requests per second with Little's law

```text
500 req/s × 0.008 s holding a connection = ~4 connections at once
Add a margin for peaks                    = 8–10 per instance
20 pods × 10                              = 200 connections to the DB
```

Each pod takes 500 requests a second, and each request holds a connection for 8 ms. One connection can serve 125 requests in a row within a second, so 4 are enough and the rest is margin for peaks.

A total of 200 is already past PostgreSQL's default `max_connections = 100`. Each connection is a process. Raising the limit lets the pods connect, but too many processes fighting over the CPU slow every query down. What a DB handles well at once is usually around cores × 2 + disks.

## 2. Keeping the pool fixed with `minimumIdle = maximumPoolSize`

An elastic pool has to open connections just as load rises, when the database is busiest. A small fixed pool avoids that, and HikariCP already sets the two values equal by default. Grow it only when a load test shows threads waiting for connections while the database still has capacity.

## 3. Adding PgBouncer when the pods hold too many connections

PgBouncer sits in between and funnels thousands of app connections into a few dozen DB connections. Transaction mode shares them efficiently, but it breaks anything tied to a session: session-level `SET`, session advisory locks, `LISTEN/NOTIFY`, and server-side prepared statements if PgBouncer is older than 1.21.

## Follow-up questions

- **Should you grow the pool for virtual threads?** No, the database's capacity hasn't changed. Keep `connectionTimeout` short, since thousands of requests may be waiting.
- **Can API and batch share a pool?** Better to separate them, so batch jobs can't take all the API's connections.
- **Trap:** Match the pool to Tomcat's 200 threads and 20 pods can open 4,000 connections, when each pod above needs about 4.
