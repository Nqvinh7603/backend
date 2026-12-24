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

Opening a DB connection is **expensive** (TCP, TLS, login); borrowing from a **pool** is nearly free. The pool also **caps connections**: under load the app queues, the DB survives.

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

## 1. What is a pool like?

A bank with 10 counters ready: customers go to a free counter and queue when all are busy; nobody builds a new counter per customer.

| Action | Time |
|---|---|
| Borrow from the pool | ~0.05 ms |
| Open new over a network with TLS | 10–50 ms |

## 2. Which HikariCP settings matter?

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10      # default 10
  connection-timeout: 3000   # wait at most 3 s to borrow (default 30 s)
  max-lifetime: 1740000      # 29 min, below the DB/firewall limit
  keepalive-time: 120000     # check idle connections every 2 min
```

## 3. What is `maxLifetime` for?

Firewalls, NAT and MySQL's `wait_timeout` can **silently cut** idle connections. The pool must replace connections **before** that, so set it a few seconds below the smallest limit on the path. A connection in use is never closed mid-request.

## Follow-up questions

- **How big should the pool be?** Smaller than you think; match what the DB can run in parallel.
- **Catching code that never returns a connection?** Turn on `leakDetectionThreshold` in test environments.
- **Trap:** "A bigger pool is faster." Beyond the DB's parallel capacity it only adds contention.
