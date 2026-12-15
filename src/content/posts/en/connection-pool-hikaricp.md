---
title: "Connection pooling and HikariCP: internals, settings and sizing"
description: "Why connection pools exist, how HikariCP waits for a connection, the settings that matter, sizing with Little's Law, PgBouncer transaction pooling, @Transactional holding connections, virtual threads, HTTP client pools and the metrics to watch, with measured experiments."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [connection-pool, hikaricp, pgbouncer, littles-law, virtual-threads]
---

:::summary
```mermaid
flowchart TD
  A["getConnection"] --> B{"Idle connection available?"}
  B -- yes --> OK["Lend it"]
  B -- no --> E["Wait up to connectionTimeout"]
  E -- "someone returns one" --> OK
  E -- "time's up" --> X["SQLTransientConnectionException"]
```

- Opening a PostgreSQL connection costs TCP, TLS, authentication and a new **process**; a pool pays that once.
- An exhausted pool waits up to `connectionTimeout` (30 s by default), then throws `SQLTransientConnectionException`.
- Connections needed ≈ throughput × hold time (Little's Law): holding briefly matters more than a big pool.
- Start at `(DB cores × 2) + disks`; the total across instances < `max_connections`; `maxLifetime` shorter than every DB and network timeout.
- An HTTP call inside `@Transactional` holds the connection for the whole call: 200 tasks go from 55 ms to 1,100 ms.

**Read on if:** your logs show `Connection is not available, request timed out`, or you're about to scale a service to many pods sharing one database.
:::

::::sheet
### Why connection pools exist
Opening a PostgreSQL connection costs TCP, TLS, authentication and **forking a server process**. A pool pays that once and **lends connections out**.

| Approach (H2, loopback) | Per call |
| --- | --- |
| Open new + `SELECT 1` + close | 1.09–1.18 ms |
| Borrow from HikariCP + return | 0.042–0.048 ms |

### How getConnection waits
It tries to grab an idle connection lock-free (CAS); if none is free it **queues for a returned one**, up to **`connectionTimeout`** (30 seconds by default).

```mermaid
flowchart TD
  A["getConnection"] --> B{"Idle connection?"}
  B -->|yes| R["Hand connection to app"]
  B -->|no| C["Wait on SynchronousQueue"]
  C -->|someone returns one| R
  C -->|connectionTimeout passes| X["SQLTransientConnectionException"]
```

### Sizing the pool
The pool only needs enough for connections **busy** at once. A bigger pool is not faster; it just moves the queue into the DB.

- Start: `(DB cores × 2) + disks`, in total
- **Little's Law**: 2,000 tx/s × 5 ms = 10 busy connections
- Instances × pool < `max_connections` (PostgreSQL default 100)
- Too many instances: add PgBouncer

### Hold connections briefly
`@Transactional` holds the connection until commit. An HTTP call inside made 200 tasks slow down from **55 ms to 1,100 ms**.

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

### Settings and metrics
`maxLifetime` must be **shorter than every timeout** of the DB, LB and NAT; `keepaliveTime` keeps idle connections alive.

| Set / watch | Suggestion |
| --- | --- |
| `connectionTimeout` | 1–3 s, below the request timeout |
| `minimumIdle` | Keep equal to `maximumPoolSize` |
| `pending` | Alert when > 0 for minutes |
| `usage` p99 | Rising: pool about to run dry |

### Remember
- An empty pool usually means long holds, not a small pool.
- With virtual threads, connections become the main limit.
- PgBouncer transaction mode: nothing session-scoped is reliable.
- Set `spring.jpa.open-in-view=false` for APIs.
### Interview points
- How many connections are enough? → Little's Law, start small, watch `pending`.
- Is a bigger pool faster? → No, a saturated DB slows every query.
- `Connection is not available` error? → Find who holds connections, and for how long.
### Common mistakes
- HTTP calls inside `@Transactional` hold the connection the whole call.
- `maxLifetime` longer than the NAT timeout: the pool hands out dead connections.
- Prepared statements through PgBouncer transaction mode: `S_1 does not exist`.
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

## 1. The problem

A payment service runs 20 pods with a pool of 10 each, against PostgreSQL with `max_connections = 100`. After scaling, new pods fail with `too many connections`. The next week the payment gateway slows by 2 seconds, the logs fill with `SQLTransientConnectionException ... (total=10, active=10, waiting=180)`, while DB CPU sits at 15%.

## 2. Key idea

Creating connections is expensive (about 1.1 ms to open on loopback versus 0.045 ms to borrow, before TLS and fork), using them is cheap. A pool only needs enough for connections that are **busy**: by Little's Law, 2,000 transactions/s × 5 ms held = 10 connections. A bigger pool just moves the queue into the DB, where every query slows down together.

| Setting | Default | How to set it |
| --- | --- | --- |
| `maximumPoolSize` | 10 | `(DB cores × 2) + disks`, divided by instance count |
| `connectionTimeout` | 30 s | 1–3 s, shorter than the request timeout |
| `maxLifetime` | 30 min | shorter than MySQL `wait_timeout`, firewalls, NAT (AWS NAT: 350 s idle) |
| `keepaliveTime` | 2 min (older versions: off) | ~60 s if network devices close idle connections |
| `leakDetectionThreshold` | off | enable when you suspect something holds connections too long |

### 2.1 When to grow the pool, when to do something else?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Raise `maximumPoolSize` | `pending` is high **and** the DB has spare CPU | the DB is saturated, or the total exceeds `max_connections` |
| Hold connections for less time | `usage` p99 is high: long transactions, external calls | |
| PgBouncer transaction mode | many instances, short transactions | you need session-level `SET`, advisory locks, `LISTEN/NOTIFY` |
| Short `connectionTimeout` | you want overload to fail fast | batch jobs that accept long waits |

With virtual threads, threads are nearly free, so the pool becomes the main back-pressure point; don't size the pool by thread count.

## 3. In Java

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

Record a "payment in progress" state before the call to avoid duplicates; see the idempotency post. Set `spring.jpa.open-in-view=false` for APIs, since by default the connection can be held until the response is written. Other languages: Go's `database/sql` has `SetMaxOpenConns`; Node.js `pg.Pool` has `max`.

::::deep[PgBouncer, HTTP clients and metrics]
- **PgBouncer transaction mode**: a real connection belongs to a client for one transaction. What breaks: session-level `SET` (use `SET LOCAL`), advisory locks, temp tables, prepared statements (pgjdbc switches to named statements after 5 uses: `prepared statement "S_1" does not exist`). Fix: PgBouncer 1.21+ with `max_prepared_statements`, or `prepareThreshold=0`.
- **HTTP clients pool too**: Apache HttpClient 5 defaults to 25 total and **5 per route**. Fire 50 concurrent requests at one host and 45 wait.
- **Metrics** (`hikaricp.connections.*` via Micrometer): `pending` > 0 for a while, `active` near `max`, rising `acquire` p99 (pool or DB congestion), rising `usage` p99 (long holds).
::::

## 4. Working with AI

**Hand to AI:** sizing the pool from throughput and hold time, finding every HTTP or Kafka call inside `@Transactional`, building a dashboard from Hikari metrics.

**Check yourself in AI-written code:**

- [ ] Pods × `maximumPoolSize` + jobs + admin < `max_connections`.
- [ ] `connectionTimeout` is a few seconds, not the 30 s default, for APIs.
- [ ] `maxLifetime` is shorter than every DB, proxy and network timeout.
- [ ] No HTTP calls, sleeps or external lock waits inside `@Transactional`.
- [ ] `open-in-view` is off; there are alerts on `pending` and `usage`.

## 5. Exercises

### Exercise 1: Review a "raise the pool to 50" proposal

Dashboard: `pending` 180, `active = max = 10`, `usage` p99 2.1 s, DB CPU 15%. The AI proposes `maximumPoolSize: 50` for 20 pods. The DB has 8 cores, SSD, `max_connections = 100`. What do you answer?

::::deep[Solution 1]
- 20 × 50 = 1,000 connections, 10× `max_connections`: new pods won't even start.
- DB CPU 15% with `usage` p99 2.1 s: connections are **held long**, the DB isn't slow. Look for external calls inside transactions (usually the payment gateway).
- Fix the root as in section 3. Then recompute: an 8-core DB suggests ~17 busy connections for the whole fleet; with 20 pods that's 2–5 each, or put PgBouncer in between.
::::

### Exercise 2: Read a `Connection reset` error

Every morning, the first request after a quiet night fails with `Connection reset`, and later requests are fine. The service sits behind an AWS NAT Gateway with `keepaliveTime=0` (off) and the default `maxLifetime`. Diagnose and fix.

::::deep[Solution 2]
- The NAT Gateway drops connections idle for more than 350 s without telling either side. With keepalive off and a 30-minute `maxLifetime`, idle connections sit untouched past 350 s, so the pool hands out dead ones.
- Fix: `keepaliveTime` ~60 s to touch idle connections, `maxLifetime` shorter than every timeout on the path (e.g. 5 minutes). Check MySQL `wait_timeout` and PgBouncer `server_idle_timeout` too.
::::

## Summary

- A pool pays the connection cost once; when exhausted it waits `connectionTimeout`, then fails.
- Connections needed ≈ throughput × hold time: short holds matter more than a big pool.
- Total across instances < `max_connections`; too many instances means PgBouncer.
- `maxLifetime` shorter than every DB and network timeout.
- No HTTP calls inside `@Transactional`; turn off `open-in-view`.

Further reading: [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).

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

---

Self-compiled notes from official documentation and hands-on practice.
