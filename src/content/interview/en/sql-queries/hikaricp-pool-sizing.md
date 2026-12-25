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

Use **Little's law**: connections needed ≈ **requests per second × time each holds a connection**, plus a margin. The total across instances must stay **below the DB's `max_connections`**. Then load test to adjust.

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

## 1. A worked example?

Like staffing checkouts: 500 customers an hour at 1 minute each needs about 8–9 counters, not 500.

```text
500 req/s × 0.008 s holding a connection = ~4 connections at once
Add a margin for peaks                    = 8–10 per instance
20 pods × 10                              = 200 connections to the DB
```

PostgreSQL uses one process per connection; too many makes it **slower**, not faster.

## 2. Fixed or elastic pool?

**Small and fixed** (`minimumIdle = maximumPoolSize`) is usually best: no time lost opening connections when load rises.

## 3. Too many pods?

Put **PgBouncer** in front to funnel thousands of app connections into a few dozen DB connections. Transaction mode breaks session-bound features: session `SET`, advisory locks, `LISTEN/NOTIFY`, server-side prepared statements (before PgBouncer 1.21).

## Follow-up questions

- **Grow the pool for virtual threads?** No; the DB still runs only so much in parallel, but keep `connectionTimeout` short since thousands of requests may wait.
- **Share one pool between API and batch?** Better separate them so batch can't starve the API.
- **Trap:** "Pool size equals Tomcat threads (200)." Almost always far too big.
