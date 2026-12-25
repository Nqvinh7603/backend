---
title: "What do HikariCP `maxLifetime` and `keepalive` fix? How is that different from \"connection is not available\"?"
level: senior
access: pro_only
order: 640
subtopic: connection-pool
tier: extended
tags: [hikaricp, connection-pool, stale-connection, max-lifetime]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-connection-timeout-pool-exhaustion, hikaricp-pool-sizing, stale-tcp-connections-after-db-failover]
quiz:
  question: "The DB restarted overnight; the app kept running. You sometimes see `SQLException: connection closed`. The Hikari pool never logs a 30s wait timeout. Most likely cause?"
  options:
    - "`maximumPoolSize` is too small so threads wait for new connections"
    - "Dead connections still sit in the pool; you need `maxLifetime`/`keepalive` and validation"
    - "Missing `@Transactional` so connections are not returned to the pool"
    - "HikariCP does not support PostgreSQL after failover"
  answer: 1
  why: "TCP sockets can die silently after failover while the pool still holds JDBC objects. `maxLifetime` rotates connections; `keepalive`/`connectionTestQuery` detect them early. The 30s timeout is waiting for a free slot, not using a dead connection."
  wrong:
    - "A small pool makes threads wait and hit the 30s timeout, which has not appeared. Here the error is using a closed connection."
    - "Unreturned connections would exhaust the pool and time out, which is not seen. The error comes from connections opened before the restart."
    - "HikariCP works fine with PostgreSQL. It only needs to be configured to drop connections opened before the restart."
---

## Short answer

**Not available** = pool exhausted; **connection closed** = dead socket still pooled. Rotate with **`maxLifetime`** and **`keepalive`**.

```mermaid
flowchart TD
  E["Pool exhausted<br/>wait 30s"] --- S["Stale socket<br/>maxLifetime"]
```

**3 points to say:**

1. Two failure modes: **pool exhaustion** vs **bad connections**.
2. Set `maxLifetime` below DB/firewall kill timeouts (often ~30 minutes → use ~25–29 minutes).
3. Pool sizing still follows Little’s Law; rotation does not fix long holds.

## 1. Suggested configuration?

Like water in a pitcher: even without use, you refresh it on a schedule (`maxLifetime`), not only when someone complains.

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10
  max-lifetime: 1740000      # < DB/LB idle timeout
  idle-timeout: 600000
  keepalive-time: 120000     # HikariCP 4.0+
  connection-timeout: 30000
```

For pool exhaustion: [connection is not available](https://steelreed.com/en/interview/sql-queries/hikaricp-connection-timeout-pool-exhaustion/). For sizing: [pool sizing](https://steelreed.com/en/interview/sql-queries/hikaricp-pool-sizing/).

## 2. When do you need validation?

- Failover or flaky networks: shorten `max-lifetime` temporarily (minutes) or enable `keepalive`.
- `connectionTestQuery` / JDBC4 `isValid()`: Hikari runs checks on **checkout** when the connection has been idle for more than 500 ms.
- Do not confuse with **leak detection**: logs when a borrow exceeds `leakDetectionThreshold`.

## 3. How interviewers contrast symptoms?

| Symptom | Direction |
|---|---|
| Concurrent spike, threads block 30s | Shorter transactions, stop holding connections |
| Sparse errors after maintenance | `maxLifetime`, `keepalive`, failover path |
| DB connection count never drops | Leak detection, close streams/ResultSets |

## Follow-ups

- **PgBouncer transaction mode?** The app keeps its connection to PgBouncer, which lends a server connection per transaction. Keep `maxLifetime` below `client_idle_timeout` if that is set (off by default).
- **Raise `maxLifetime` to hours?** More silent dead sockets after LB idle timeouts.
- **Trap:** “Raise `maximumPoolSize` to fix connection closed.” A bigger pool does not repair dead sockets; it can hide real leaks.