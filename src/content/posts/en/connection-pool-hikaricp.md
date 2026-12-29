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

A payment service has just grown to 20 pods, each opening 10 connections. PostgreSQL has `max_connections = 100`, so the later pods report `FATAL: sorry, too many clients already` and die. The team reduces the number of pods to get the service running again.

A week later the partner's payment gateway slows down by 2 seconds. The log fills with `SQLTransientConnectionException ... (total=10, active=10, waiting=180)`. Meanwhile the database's CPU is at 15%, so it has almost nothing to do.

## HTTP calls inside @Transactional exhaust the connection pool

Opening a connection to PostgreSQL means a TCP handshake, TLS, authentication, and then the server starts another process. Measured with H2 on a single machine, without any of those heavy steps, opening one already took about 1.1 ms, while borrowing an existing one took 0.045 ms. So an app opens a few up front and lets requests reuse them. The component that manages them is the connection pool, and Spring Boot uses HikariCP.

```mermaid
flowchart TD
  A["getConnection"] --> B{"Idle connection available?"}
  B -- yes --> OK["Lend it"]
  B -- no --> E["Wait up to connectionTimeout"]
  E -- "someone returns one" --> OK
  E -- "time's up" --> X["SQLTransientConnectionException"]
```

According to that log line, all 10 are lent out and 180 requests are waiting. The code holding them is the first method here:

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

`@Transactional` borrows a connection on the way into the method and keeps it until commit. During the 2 seconds spent waiting for the gateway, that connection runs no SQL at all. Ten of them, each stuck for 2 seconds, means one pod gets through about 5 orders per second.

The second version finishes the gateway call before opening a short transaction to write. You should still record that the order is being paid before you call, so a customer who clicks again isn't charged twice, see [the idempotency post](https://steelreed.com/en/posts/idempotency-trong-he-thong-phan-tan/).

## spring.jpa.open-in-view holds the connection for the whole request

After the fix, a test that calls the service directly is much faster, but calls through the API are as slow as before. The cause is `spring.jpa.open-in-view`, which Spring Boot turns on by default. It keeps the JPA session open for the whole request, so the connection borrowed by that first `findById` stays there until the response is written, right through the 2-second wait. For an API, set it to `false`.

## Sizing the connection pool with Little's Law

If the service runs 2,000 transactions per second and each holds a connection for 5 ms, then 2,000 × 0.005 = 10 connections are busy at any moment. This multiplication is called Little's Law. Let each transaction hold on for 50 ms and the number becomes 100, which is why shortening the hold time gains you more than enlarging the pool.

The database has a limit of its own. A common starting point is twice the number of cores plus the number of disks, so about 17 for an 8-core machine. Beyond that, queries fight over the CPU and all of them slow down. That figure covers the whole fleet, so with 20 pods each one gets just a few:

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

Then watch two metrics. `hikaricp.connections.usage` tells you how long each loan lasts; if it is high, look for the code that holds on. `hikaricp.connections.pending` is how many are waiting. If it stays above 0 while connections come back quickly and the database has CPU to spare, that is the time to enlarge the pool. Virtual threads don't change this calculation: threads are cheap, so thousands of requests run at once, and the pool is where they have to queue.

## Using PgBouncer when there are too many pods

At 100 pods, even one connection each reaches the `max_connections` limit. That is when you put PgBouncer in between, in transaction mode: many clients share a few real connections, and each connection belongs to one client only for the length of a transaction.

In return, anything tied to the session can't be trusted any more, such as `SET`, advisory locks or `LISTEN`. The error people meet most is `prepared statement "S_1" does not exist`. PgBouncer has supported prepared statements since 1.21 through `max_prepared_statements`, and recent versions turn it on by default. If you are stuck on an old one, add `prepareThreshold=0` to the JDBC URL.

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
