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

`connection is not available` means the pool is exhausted. `connection closed` means you were handed a dead connection. `maxLifetime` replaces connections by age, and `keepalive` checks the idle ones.

```mermaid
flowchart TD
  E["Pool exhausted<br/>wait 30s"] --- S["Stale socket<br/>maxLifetime"]
```

**3 points to say:**

1. An exhausted pool and a dead connection are different errors.
2. Keep `maxLifetime` below the DB or firewall limit.
3. Rotating connections doesn't fix an exhausted pool.

## 1. Telling `connection closed` from a 30-second timeout

The database restarts at midnight and every connection opened before that is cut. The pool still holds their JDBC objects, and a thread that uses one gets `SQLException: connection closed`. These errors are scattered and usually follow maintenance or a failover.

An exhausted pool looks different: every connection is busy, and a thread waits the full 30 seconds before it reports [connection is not available](https://steelreed.com/en/interview/sql-queries/hikaricp-connection-timeout-pool-exhaustion/). Those errors come in bursts under load. Shorten transactions and look for leaks first, then revisit the [pool size](https://steelreed.com/en/interview/sql-queries/hikaricp-pool-sizing/).

## 2. Setting `max-lifetime` and `keepalive-time`

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10
  max-lifetime: 1740000      # 29 minutes, < DB/infrastructure connection age limit
  keepalive-time: 120000     # 2 minutes, < LB/firewall idle timeout
  connection-timeout: 30000
```

This example assumes the infrastructure cuts connections after 30 minutes, so the pool replaces them at minute 29. A borrowed connection is replaced only after it is returned. `keepalive-time` covers firewalls that drop silent connections: about every 2 minutes the pool checks an idle connection and discards it if it is broken.

## 3. HikariCP checks connections when lending them

If a connection has been idle for more than 500 ms, HikariCP calls `isValid()` before handing it over, so most dead ones are removed here. One that was used a moment ago, or that breaks in the middle of a query, still gets through, so idempotent operations should have a retry. On a flaky network, lower `max-lifetime` to a few minutes for a while.

## Follow-up questions

- **What about PgBouncer transaction mode?** The app keeps its connection to PgBouncer, which lends a server connection per transaction. If `client_idle_timeout` is set (off by default), keep `keepalive-time` below it.
- **Can you raise `maxLifetime` to a few hours?** Better not. Connections can outlive the infrastructure limit and get cut from the other side.
- **Trap:** Raising `maximumPoolSize` to fix `connection closed` only gives you more connections that can die, and the error stays.
