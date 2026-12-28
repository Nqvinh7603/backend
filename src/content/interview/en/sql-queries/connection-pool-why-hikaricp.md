---
title: "Why do applications need a connection pool, and what are HikariCP maxLifetime/keepaliveTime for?"
level: mid
access: pro_only
order: 610
subtopic: connection-pool
tags: [connection-pool, hikaricp]
posts: [connection-pool-hikaricp]
related: [hikaricp-connection-timeout-pool-exhaustion, hikaricp-pool-sizing]
quiz:
  question: "A firewall between the app and the DB drops idle connections after 10 minutes. How should HikariCP `maxLifetime` be set?"
  options:
    - "Set it to 0 so connections live forever; the pool reopens them when dropped"
    - "Longer than 10 minutes, so the pool opens new connections less often"
    - "It does not matter; `connectionTimeout` already handles dead connections"
    - "Shorter than 10 minutes, so the pool replaces connections before they are dropped"
  answer: 3
  why: "`maxLifetime` must be shorter than every timeout on the path (firewall, proxy, DB) so the pool retires connections first. Set it longer and the pool may hand out a silently dropped connection, and the request fails."
  wrong:
    - "The firewall drops silently, so the pool is not told. Dead connections stay in the pool until a request borrows one."
    - "Idle connections would be cut by the firewall before the pool replaces them, the exact case to avoid."
    - "`connectionTimeout` is only how long a caller waits to borrow a connection; it does not detect dead ones."
---

## Short answer

Opening a DB connection takes TCP, TLS and a login, so it is slow; borrowing from a pool costs almost nothing. The pool also caps the number of connections, so under load requests wait in the app and the DB isn't overloaded.

```mermaid
flowchart TD
  T["Thread needs DB"] -->|"borrow"| P["HikariCP pool"]
  P -->|"one is idle"| C["Existing connection"]
  P -->|"none left"| W["Wait up to<br/>connectionTimeout"]
  C -->|"return"| P
```

**3 points to say:**

1. Borrowing is cheap, the pool protects the DB.
2. `maxLifetime` below every timeout on the path.
3. Short `connectionTimeout` to fail fast.

## 1. A pool avoids opening a connection per request

Without a pool, the app does a TCP handshake, a TLS handshake and a login before it can send its first SQL statement. Over a network that usually takes 10–50 ms, while borrowing an open connection takes about 0.05 ms.

HikariCP's default pool holds at most 10 connections. The 11th thread waits its turn. Run 5 instances and the DB sees at most 50 connections.

## 2. Four HikariCP settings to set explicitly

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10      # default 10
  connection-timeout: 3000   # wait at most 3 s to borrow (default 30 s)
  max-lifetime: 1740000      # 29 min, below the DB/firewall limit
  keepalive-time: 120000     # check idle connections every 2 min
```

`connection-timeout` is only how long a caller waits to borrow. It doesn't detect dead connections.

## 3. `maxLifetime` must be shorter than the firewall timeout

A firewall, NAT or MySQL's `wait_timeout` can cut an idle connection without the pool noticing. The request that borrows that connection gets an error.

`maxLifetime` makes the pool replace connections before that happens, so set it below the smallest limit on the path. If the firewall cuts at 10 minutes, the 29 minutes above is too long and 9 would fit. A borrowed connection is never closed midway; the pool waits until it is returned.

`keepaliveTime` checks idle connections at intervals. That weeds out dead ones and shows the firewall that the line is still in use.

## Follow-up questions

- **How big should the pool be?** Usually smaller than you think; match what the DB can run in parallel.
- **How do you catch code that never returns a connection?** Turn on `leakDetectionThreshold` in test environments.
- **Trap:** Raising the pool to a few hundred for speed usually does the opposite: the DB splits CPU and locks among many queries at once, and every one of them slows down.
