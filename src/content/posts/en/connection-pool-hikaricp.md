---
title: "Connection pooling and HikariCP: internals, settings and sizing"
description: "Twenty pods wait for a connection while PostgreSQL's CPU sits at 15%. Finding out who holds the connections, working out how many the pool needs, setting HikariCP's timeouts, and knowing when you need PgBouncer."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [connection-pool, hikaricp, pgbouncer, littles-law, virtual-threads]
---

:::summary
When a pool runs dry, it is mostly because connections are held for too long. Multiply transactions per second by the time each one holds a connection, and you have the number you need. Don't make HTTP calls while holding a connection, and turn off `open-in-view` or the fix has no effect. All the pools of all your pods together must stay below the database's `max_connections`.
:::

::::sheet
### Why you need a connection pool
Every new PostgreSQL connection needs a TCP handshake, TLS, authentication and a server process. A **connection pool** opens some in advance for reuse.

| Approach (H2, same machine) | Per call |
| --- | --- |
| Open new + `SELECT 1` + close | 1.09–1.18 ms |
| Borrow from HikariCP + return | 0.042–0.048 ms |

### getConnection waits up to connectionTimeout
`getConnection` takes an idle connection without locking (CAS). If none is free, it waits up to **`connectionTimeout`** (30 seconds by default).

```mermaid
flowchart TD
  A["getConnection"] --> B{"Idle connection?"}
  B -->|yes| R["Hand connection to app"]
  B -->|no| C["Wait on SynchronousQueue"]
  C -->|someone returns one| R
  C -->|connectionTimeout passes| X["SQLTransientConnectionException"]
```

### Sizing the pool with Little's Law
The pool only needs enough connections for those busy at the same time. A bigger pool is not faster, because queries then wait inside the database.

- Start from `(DB cores × 2) + disks` in total across all pods
- **Little's Law**: 2,000 tx/s × 5 ms = 10 busy connections
- Pods × pool size must stay below `max_connections` (default 100)
- With too many pods, add PgBouncer

### Don't make HTTP calls inside @Transactional
`@Transactional` holds the connection until commit. With an HTTP call inside, 200 tasks took about 1,100 ms instead of 55 ms.

```java
@Transactional
public void pay(long orderId) {
  Order o = orders.findById(orderId)
      .orElseThrow();
  // HTTP 50 ms–30 s, connection still held
  PaymentResult r = gateway.charge(o);
  o.markPaid(r.reference());
}
```

### HikariCP settings and metrics to watch
**`maxLifetime`** must be shorter than every timeout of the database, load balancer and NAT. `keepaliveTime` stops idle connections from being dropped.

| Set / watch | Suggestion |
| --- | --- |
| `connectionTimeout` | 1–3 s, below the request timeout |
| `minimumIdle` | Keep equal to `maximumPoolSize` |
| `pending` | Alert when > 0 for minutes |
| `usage` p99 | If it rises, find what holds connections |

### Remember
- A pool usually runs out because connections are held too long.
- With virtual threads, connections become the main limit.
- PgBouncer transaction mode can't keep `SET`, advisory locks or `LISTEN`.
- Set `spring.jpa.open-in-view=false` for APIs.
### Interview points
- How many connections are enough? → Use Little's Law, start small and watch `pending`.
- Is a bigger pool faster? → No, an overloaded database slows every query.
- What do you do about `Connection is not available`? → Find the code that holds connections for long.
### Common mistakes
- HTTP calls inside `@Transactional` hold the connection for the whole call.
- With keepalive off and `maxLifetime` above the NAT timeout, the pool hands out dropped connections.
- Prepared statements through PgBouncer before 1.21 fail with `S_1 does not exist`.
::::

::::lab
**Task:** Make `POST /transfers` (Phase 1, `wallet-service`) call a fake bank check that takes 500 ms, watch the HikariCP pool run dry when the call sits inside `@Transactional`, then fix it and measure again.

**Write yourself:** `FakeBankClient.verify`, the two placements of the call, the `503` error, the 50-request test · **Agent may help with:** pool settings, 100 accounts of test data.

1. Set `maximum-pool-size=10`, `connection-timeout=1000`, `leak-detection-threshold=2000` for the test.
2. Write `FakeBankClient.verify(long accountId)` sleeping 500 ms; call it at the start of a `@Transactional` method, then transfer.
3. Map `CannotCreateTransactionException` to `503` with Hikari's message.
4. Fire 50 requests at once, account i → i+50 so no two touch the same row; print statuses, transfer count, wall time.
5. Fix it: call `verify` first, let the transaction wrap only the SQL; run again.

### What you should see
```text
bank inside @Tx        http={201=20, 503=30} transfers=20 wall=1266 ms
  503 detail: HikariPool-1 - Connection is not available, request timed out after 1007ms (total=10, active=10, idle=0, waiting=13)
bank before @Tx        http={201=50} transfers=50 wall=557 ms
```

### Break it
Write an endpoint counting ledger rows with `dataSource.getConnection()` and no `close()`, call it 10 times: the pool sits at `active=10 idle=0`; after 2 seconds Hikari logs `Connection leak detection triggered ...` with `Apparent connection leak detected at ...LeakyReport.entryCount(LeakyReport.java:18)`, and the next transfer gets `503 ... request timed out after 1002ms`.

### Questions the agent asks you
- Pool 10, held 500 ms, timeout 1 s: why exactly 20 successful requests?
- Is raising the pool to 50 the fix? What does the database pay for it?
- Does `leakDetectionThreshold` give the connection back to the pool?
::::

A partner's payment gateway slows down by 2 seconds. The service log fills with `SQLTransientConnectionException ... (total=10, active=10, waiting=180)`: all 10 connections are lent out and 180 requests are waiting. Meanwhile the database's CPU is at 15%.

## HTTP calls inside @Transactional exhaust the connection pool

**`@Transactional` holds a connection from entering the method until commit, so an HTTP call inside holds it for the whole call.**

A connection pool opens some connections up front for requests to borrow, because opening one costs far more: 1.1 ms against 0.045 ms, measured with H2 on a single machine. Spring Boot uses HikariCP.

```mermaid
flowchart TD
  A["getConnection"] --> B{"Idle connection available?"}
  B -- yes --> OK["Lend it"]
  B -- no --> E["Wait up to connectionTimeout"]
  E -- "someone returns one" --> OK
  E -- "time's up" --> X["SQLTransientConnectionException"]
```

The first method here is what holds the connections:

```java
// Wrong: the connection is held for the whole 50 ms–30 s HTTP call
@Transactional
public void pay(long orderId) {
    Order o = orders.findById(orderId).orElseThrow();
    PaymentResult r = gateway.charge(o);
    o.markPaid(r.reference());
}

// Right: call out first, a short transaction only to write
public void pay(long orderId) {
    Order o = orders.findById(orderId).orElseThrow();     // no transaction needed
    PaymentResult r = gateway.charge(o);                  // no connection held
    tx.executeWithoutResult(s -> orders.markPaid(orderId, r.reference()));
}
// 200 virtual threads, pool 10, 50 ms call: 1,112 ms -> 55 ms; with connectionTimeout 500 ms: 102 errors -> 0
```

Ten connections, each stuck for 2 seconds, let one pod handle only about 5 orders per second.

Before calling the gateway, still record that the order is being paid, so a customer who clicks again isn't charged twice, see [the idempotency post](https://steelreed.com/en/posts/idempotency-trong-he-thong-phan-tan/).

## spring.jpa.open-in-view holds the connection for the whole request

**For an API, set `spring.jpa.open-in-view=false`, or the fix above has no effect.**

Spring Boot turns it on by default. The JPA session stays open for the whole request, so the connection borrowed by the first `findById` is held until the response is written, right through the 2-second wait.

## Sizing the connection pool with Little's Law

**The connections you need equal transactions per second times how long each one holds a connection. This is Little's Law.**

| 2,000 transactions per second, each holding for | Connections busy at once |
| --- | --- |
| 5 ms | 10 |
| 50 ms | 100 |

So a shorter hold time gains more than a bigger pool. The database has a limit too: a common start is cores times two plus disks, about 17 for 8 cores, across the whole fleet. Beyond that, queries fight over the CPU.

```yaml
spring:
  jpa:
    open-in-view: false
  datasource:
    hikari:
      maximum-pool-size: 4       # 20 pods × 4 = 80, leaving room under 100 for jobs and people logging in
      connection-timeout: 2000   # 2 seconds; at the default 30, customers leave before they see the error
      max-lifetime: 300000       # 5 minutes, shorter than every database and network timeout
      keepalive-time: 60000      # touch idle connections once a minute
```

| Metric | Meaning | When it is high |
| --- | --- | --- |
| `hikaricp.connections.usage` | How long each loan lasts | Look for the code that holds on |
| `hikaricp.connections.pending` | Requests waiting | Enlarge the pool only if connections come back quickly and the database has CPU to spare |

Virtual threads don't change this calculation: thousands of requests run at once and still queue at the pool.

## Using PgBouncer when there are too many pods

**When even one connection per pod reaches `max_connections`, PgBouncer lets many clients share a few real connections.**

In transaction mode, a real connection belongs to one client only for the length of a transaction. In return:

- Anything tied to the session stops working: `SET`, advisory locks, `LISTEN`.
- Versions before 1.21 fail with `prepared statement "S_1" does not exist` and need `prepareThreshold=0` in the JDBC URL. From 1.21 there is `max_prepared_statements`, on by default in recent versions.

## Exercises

### Exercise 1: Review a proposal to raise maximumPoolSize to 50

The dashboard shows `pending` 180, `active = max = 10`, `usage` p99 at 2.1 seconds, database CPU at 15%. An AI proposes `maximumPoolSize: 50` for all 20 pods. The database has 8 cores, SSD, `max_connections = 100`. What do you answer?

::::deep[Solution 1]
Turn it down. 20 × 50 = 1,000 connections, ten times what the database allows, and new pods won't even start.

The numbers point elsewhere too. The database is idle and each loan lasts 2.1 seconds, so some code holds a connection while it waits for something else. Look for an outside call inside `@Transactional`, usually the payment gateway, and move it out as shown above.

Then work out the pool again. An 8-core database suits about 17 busy connections for the whole fleet, so 2 to 5 per pod is right. If you need still more pods, put PgBouncer in front.
::::

### Exercise 2: Fix a `Connection reset` error behind a NAT Gateway

Every morning, the first request after a quiet night fails with `Connection reset`, and the ones after it are fine. The service sits behind an AWS NAT Gateway, with Hikari's `keepaliveTime=0` (off) and `maxLifetime` left at the default. What is happening, and how do you fix it?

::::deep[Solution 2]
The NAT Gateway drops connections that have been idle for more than 350 seconds and tells neither side. Keepalive is off and `maxLifetime` is 30 minutes, so on a quiet night some connections sit untouched past 350 seconds. The pool believes they are alive and hands one to the first request.

Set `keepaliveTime` to about 60 seconds so idle connections are always touched, and `maxLifetime` shorter than every timeout along the way, for example 5 minutes. Check `wait_timeout` as well if you use MySQL, and `server_idle_timeout` if there is a PgBouncer.
::::

## Useful phrases for interviews

- "The pool pays the handshake cost once and lends connections out."
- "Pool exhaustion showed up as connection timeouts, not as slow queries."
- "Hold time, not pool size, decided our throughput."
- "Borrow late and return early."
- "Leak detection pointed at a code path that never closed the connection."
- "With virtual threads, the pool is the back-pressure point."
- "Transaction pooling breaks anything that relies on session state."
- "We kept headroom under max_connections for rolling deploys."
- "Once the database is saturated, more connections only add contention."
- "Pending threads stayed above zero for ten minutes, so we paged."
