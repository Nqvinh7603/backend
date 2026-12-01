---
title: "Why do applications need a connection pool, and what are HikariCP maxLifetime/keepaliveTime for?"
level: mid
access: pro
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
---

## Short answer

Opening a DB connection is **expensive** (TCP, TLS, authentication, and PostgreSQL also forks a process); borrowing an existing one from a **pool** is nearly free. The pool is also a **cap** on connections: under load the app queues instead of bringing the database down.

```mermaid
flowchart TD
  T["Thread needs DB"] -->|"borrow"| P["HikariCP pool"]
  P -->|"one is idle"| C["Existing connection"]
  P -->|"none left"| W["Wait up to<br/>connectionTimeout"]
  C -->|"return"| P
```

**3 points to say:**

1. Opening a connection is **expensive**, borrowing from the pool is nearly free; the pool **caps connections** to protect the DB (back-pressure).
2. **`maxLifetime` shorter than every timeout** along the path; **`keepaliveTime` < `maxLifetime`** keeps idle connections alive.
3. A **short `connectionTimeout`** to fail fast instead of hanging threads.

## 1. How much does opening one cost?

| Operation | Typical time |
|---|---|
| Open over loopback | ~1 ms |
| Borrow from the pool | ~0.05 ms |
| Open over a real network with TLS | 10–50 ms |

At 1,000 requests per second, opening a connection per request **burns CPU on both sides** and easily hits `max_connections`.

## 2. Which HikariCP settings matter?

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10      # default 10
  connection-timeout: 3000   # max wait to borrow (default 30000 ms)
  max-lifetime: 1740000      # 29 minutes, shorter than DB/firewall limits
  keepalive-time: 120000     # touch idle connections every 2 minutes
```

## 3. What are `maxLifetime` and `keepaliveTime` for?

- **`maxLifetime`**: replace a connection before the DB or network gear (MySQL `wait_timeout`, firewalls, NAT, load balancers) **silently cuts** it. Set it a few seconds below the smallest limit on the path.
- **`keepaliveTime`**: must be less than `maxLifetime`; sends a light check on idle connections so NAT and firewalls don't drop them.
- A connection **in use is never closed mid-request**; it's replaced when returned to the pool.

## 4. Why is the pool also back-pressure?

The pool is bounded, so when the DB slows down, requests **wait at the pool** instead of piling more connections onto the DB. A short `connectionTimeout` (hundreds of ms to a few seconds) lets you **fail fast** instead of hanging a thread for 30 seconds.

## Follow-up questions

- **How big should the pool be?** Smaller than you think; size it to how much the DB can do in parallel.
- **How do you catch code that never returns a connection?** Enable `leakDetectionThreshold` in test environments.
- **An easy way to picture a pool?** A bank with 10 counters already staffed; customers take a free counter or queue when all are busy, rather than building a new counter per customer.
- **What should `minimumIdle` be?** HikariCP recommends leaving it equal to `maximumPoolSize` (a fixed-size pool): sudden load doesn't have to wait for new connections to open.
- **Trap:** "A bigger pool is faster." Beyond the DB's parallel capacity it only adds contention.

::::deep[Why connections don't all expire together]
HikariCP subtracts a small random amount (a few percent) from each connection's `maxLifetime`, so the whole pool isn't replaced at once. When an idle connection reaches its lifetime, it's closed and a replacement is created in the background; if it's in use, it's marked and closed as soon as it's returned. So with a correct `maxLifetime`, the first request after a long idle period doesn't hit a "connection reset".
::::
