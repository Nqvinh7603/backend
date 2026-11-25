---
title: "Connection pooling and HikariCP: internals, settings and sizing"
description: "Why connection pools exist, how HikariCP waits for a connection, the settings that matter, sizing with Little's Law, PgBouncer transaction pooling, @Transactional holding connections, virtual threads, HTTP client pools and the metrics to watch, with measured experiments."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [connection-pool, hikaricp, pgbouncer, littles-law, virtual-threads]
---

Many "the DB is slow" incidents in Spring apps are really **waiting for a connection**: connections held too long, or too many instances opening connections to one database. This post covers how HikariCP hands out connections, how to set its parameters and how to size the pool with numbers. Experiments: JDK 21.0.13, HikariCP 7.0.2, H2 2.3.232.

:::summary
- Opening a PostgreSQL connection costs TCP, TLS, authentication and a new **process**; a pool pays that once.
- Empty pool: wait up to `connectionTimeout` (30 s by default), then `SQLTransientConnectionException`.
- Connections needed ≈ throughput × hold time (Little's Law): short holds matter more than a big pool.
- Start from `(DB cores × 2) + disks`; the sum over all instances < `max_connections`.
- `maxLifetime` shorter than every DB and network timeout.
- Trap #1: HTTP calls inside `@Transactional` (200 tasks: 55 ms became 1,100 ms).

**Picture it:** the pool is a car park with 10 cars; if people take cars to lunch, the delivery driver waits, and more cars won't help once the road (the DB) is jammed.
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


## 1. Why connection pools exist

**Key idea:** creating a connection is expensive, using one is cheap; a pool opens them up front and lends them out.

| Step when opening a PostgreSQL connection | Cost |
| --- | --- |
| TCP + TLS | 2 RTTs and CPU ([networking for backend](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls)) |
| SCRAM-SHA-256 authentication | A few round trips |
| Backend process | **fork** of a process, a few MB; hence `max_connections` defaults to just 100 |

| Measured 200 times (H2, loopback) | Per call |
| --- | --- |
| Open new + `SELECT 1` + close | 1.09–1.18 ms |
| Borrow from HikariCP + `SELECT 1` + return | 0.042–0.048 ms |

About 25× apart even on loopback, before TLS and fork.

## 2. HikariCP internals: how getConnection waits

**Key idea:** try a fast lock-free grab first; if nothing is free, queue for someone to return one, with a deadline.

```mermaid
flowchart TD
  A[getConnection] --> B{Thread-local list<br/>has a free connection?}
  B -- yes, CAS succeeds --> R[Check it is alive if idle over 500 ms]
  B -- no --> C{Scan the shared list<br/>for a free connection?}
  C -- yes --> R
  C -- no --> D[Ask for another connection<br/>if total is below max]
  D --> E[Wait on SynchronousQueue<br/>up to connectionTimeout]
  E -- someone returns one or a new one is ready --> R
  E -- time is up --> X[SQLTransientConnectionException]
  R --> OK[Return a proxy connection to the app]
```

| Mechanism | What it does |
| --- | --- |
| Thread-local list | Tries the connections this thread used recently first; usually a hit |
| CAS | Atomic `NOT_IN_USE → IN_USE`, no lock |
| Handoff | A returned connection goes straight to a waiter via `SynchronousQueue` |
| Liveness check | Idle over 500 ms: call `isValid()` |

Pool exhaustion (pool of 2, both held, `connectionTimeout=500`):

```text
SQLTransientConnectionException after 512 ms
E1 - Connection is not available, request timed out after 505ms (total=2, active=2, idle=0, waiting=0)
```

`active = total`: every connection is borrowed. Next question: who is holding them, and for how long.

::::deep[Read more: the borrow method of ConcurrentBag in HikariCP 7.0.2]
```java
public T borrow(long timeout, final TimeUnit timeUnit) throws InterruptedException {
   // 1. try connections this thread used recently (threadLocalList), CAS NOT_IN_USE -> IN_USE
   // 2. scan sharedList, CAS each entry
   final var waiting = waiters.incrementAndGet();
   try {
      listener.addBagItem(waiting);                          // 3. ask for a new one (if below max)
      timeout = timeUnit.toNanos(timeout);
      do {                                                   // 4. wait for someone to return one
         final var start = currentTime();
         final T bagEntry = handoffQueue.poll(timeout, NANOSECONDS);
         if (bagEntry == null || bagEntry.compareAndSet(STATE_NOT_IN_USE, STATE_IN_USE)) return bagEntry;
         timeout -= elapsedNanos(start);
      } while (timeout > 10_000);
      return null;                                           // timed out -> the pool throws
   } finally {
      waiters.decrementAndGet();
   }
}
```

(Steps 1–2 abbreviated.) New connections are created on a separate executor, not on the waiting thread, so a database that is slow to connect can't push you past `connectionTimeout`.

Note the liveness check: if a connection has "died silently" behind NAT, `isValid()` may wait up to `validationTimeout` (5 seconds by default) before giving up. That's why `maxLifetime` should replace connections before a box in the middle forgets them.
PostgreSQL over a network with TLS widens the 25× gap from section 1 further (not measured). The pool-exhaustion experiment gave 512–522 ms over five runs. The handoff is fair: first come, first served; a connection found dead during the check is closed and the thread fetches another within the remaining time.
::::

## 3. The settings that matter

**Key idea:** how long to wait, how long a connection lives, who holds one too long.

| Setting (`spring.datasource.hikari.*`) | Default in 7.0.2 | How to set it |
| --- | --- | --- |
| `maximumPoolSize` | 10 | See section 4 |
| `minimumIdle` | = max | Leave it: a fixed pool |
| `connectionTimeout` | 30 s | 1–3 s, shorter than the request timeout |
| `idleTimeout` | 10 min | Only matters when `minimumIdle` < max |
| `maxLifetime` | 30 min | < every DB and network timeout |
| `keepaliveTime` | 2 min | Touches idle connections so they aren't closed |
| `leakDetectionThreshold` | 0 = off | Logs where a connection was held past the threshold |
| `validationTimeout` | 5 s | Deadline for the liveness check |

:::pitfall[maxLifetime longer than the database or network timeout]{level=senior}
If a box in the middle drops the connection first, the pool hands out a dead one: `Connection reset` or a hang.

Set it a few seconds below MySQL `wait_timeout`, PgBouncer `server_idle_timeout`, firewalls, AWS NAT Gateway/NLB (350 s idle); add `keepaliveTime` ~60 s.
:::

::::deep[Read more: minimum values and infrastructure limits]
- Minimums: `connectionTimeout` 250 ms, `maxLifetime` 30 s, `keepaliveTime` 30 s (and below `maxLifetime`), `leakDetectionThreshold` 2 s.
- `minimumIdle` equal to `maximumPoolSize` means no connections are created when load spikes.
- `maxLifetime` subtracts a random amount of up to 25% so connections don't all expire at once.
- MySQL `wait_timeout` defaults to 8 hours, often lowered to a few minutes.
- `keepaliveTime` keeps idle connections from being treated as idle; `maxLifetime` replaces them outright before any lifetime limit.
::::

::::deep[Leak detection: the real log when a connection is held past the threshold]
:::til[Leak detection only reports, it doesn't reclaim the connection]{level=mid}
With `leakDetectionThreshold=2000`, borrowing a connection and holding it for 2.5 seconds made HikariCP log:

`WARN ProxyLeakTask - Connection leak detection triggered for conn262: url=jdbc:h2:mem:lab user=SA on thread main, stack trace follows`

followed by the stack trace of the `getConnection()` call. The connection isn't taken back; when it is finally returned, HikariCP logs `unleaked` at INFO. Set the threshold above your longest legitimate transaction (e.g. 30–60 seconds). How a leak keeps a transaction open for hours is in [Harmful transactions](/en/posts/transaction-gay-hai-va-cach-tim).
:::
::::

## 4. Sizing the pool

**Key idea:** the pool only needs enough for the connections **busy** at once; bigger just moves the queue into the DB.

| Number | How | Example |
| --- | --- | --- |
| Starting point | `(DB cores × 2) + disks`, **total** across instances | 8-core DB, SSD: ~17 |
| Little's Law | throughput × hold time ([estimation](/en/posts/uoc-luong-back-of-the-envelope)) | 2,000 tx/s × 5 ms = 10 busy |
| DB limit | instances × pool + jobs + admin < `max_connections` | 20 pods × 10 = 200 > 100 |

:::tradeoff[A big pool or a small pool]{level=senior}
Once the DB is saturated, more connections only add contention: every query slows down. A small pool keeps the queue in the app, where `connectionTimeout` can cut it and `pending` shows it.

Only grow when `pending` is high **and** the DB has spare CPU. Too many instances: PgBouncer.
:::

::::deep[Read more: where the formula comes from]
- The formula comes from HikariCP's "About Pool Sizing" wiki, originally from PostgreSQL; "disks" means effective spindles.
- The experiment matches Little's Law: pool of 10, ~55 ms hold. Work in the system = arrival rate × time in system. 10 / 0.055 s ≈ 180 tasks/s, so 200 tasks need ~1.1 s; measured 1,112–1,167 ms.
- The DB limit includes migrations too. A big pool only cuts app-side waiting while the DB still has headroom; the contention under saturation is CPU, locks and memory.
::::

## 5. PgBouncer transaction pooling and its traps

**Key idea:** **transaction** mode lets thousands of app connections share a few dozen real ones, but anything tied to the **session** can no longer be trusted.

| Mode | A real connection belongs to the client for | Use when |
| --- | --- | --- |
| `session` | The whole session | You need full session features |
| `transaction` | One transaction | Many instances, short transactions: the most common |
| `statement` | One statement | Rare |

Broken in transaction mode: session-level `SET` (use `SET LOCAL`), advisory locks, `LISTEN/NOTIFY`, temp tables, `WITH HOLD` cursors, prepared statements.

:::pitfall[Prepared statements through PgBouncer transaction mode]{level=senior}
After `prepareThreshold` (5 by default) runs, pgjdbc switches to named statements; on another connection you get `prepared statement "S_1" does not exist`.

Fix: PgBouncer 1.21+ with `max_prepared_statements` > 0, or `prepareThreshold=0` in the JDBC URL.
:::

::::deep[Read more: HikariCP in front of PgBouncer]
- The next transaction may run on a different connection: that's the root of every failure above. Common `SET`s: `search_path`, `timezone`, `statement_timeout`. Advisory locks, temp tables and cursors only break when they outlive a transaction. `statement` mode forbids multi-statement transactions.
- PgBouncer 1.21+ tracks prepared statements at the protocol level; current docs list `max_prepared_statements` defaulting to 200. SQL-level `PREPARE`/`EXECUTE` still breaks.
- The app still keeps HikariCP in front of PgBouncer; then `maxLifetime` and keepalive must fit PgBouncer's `client_idle_timeout`.
::::

## 6. `@Transactional` holding a connection during a remote call

**Key idea:** Spring holds the connection from the start of the transaction to commit; an HTTP call inside counts as hold time too.

```java
@Transactional
public void pay(long orderId) {
    Order o = orders.findById(orderId).orElseThrow();
    PaymentResult r = gateway.charge(o);     // HTTP 50 ms–30 s, the connection is still held
    o.markPaid(r.reference());
}
```

200 virtual threads, pool of 10, each task `SELECT 1` + a 50 ms remote call:

| Remote call where | `connectionTimeout` | OK / failed | Total | Max waiting |
| --- | --- | --- | --- | --- |
| While holding | 30 s | 200 / 0 | 1,112–1,167 ms | 192 |
| While holding | 500 ms | 98 / 102 | 524–557 ms | 192–193 |
| Before borrowing | 30 s | 200 / 0 | 54–62 ms | 0–1 |
| Before borrowing | 500 ms | 200 / 0 | 55–63 ms | 0–2 |

Call out first, then open a short transaction to write (`TransactionTemplate` or a separate bean): ~20× faster, no errors.

:::pitfall[open-in-view holds the connection until the request ends]{level=mid}
Spring Boot defaults to `spring.jpa.open-in-view=true`: the connection can be held until the response is written. For APIs, set `false` and load everything in the service (fetch join, DTO projection).
:::

::::deep[Read more: two consistent steps and open-in-view]
- Ranges in the table are over 5 runs; "Max waiting" is the peak number of threads waiting for a connection.
- A separate bean makes the `@Transactional` proxy apply (internal calls skip the proxy).
- For two steps that must stay consistent, use an intermediate state, an idempotency key or an outbox: [distributed transactions, saga and outbox](/en/posts/distributed-transaction-saga-2pc-outbox).
- Open-in-view keeps the EntityManager open for the whole request so lazy loading works in the controller; Spring Boot logs a warning at startup. After the first DB access, the connection is held through later HTTP calls too.
::::

## 7. Virtual threads and pools

**Key idea:** threads are nearly free, so the connection count becomes the main back-pressure point.

- Don't grow `maximumPoolSize` with the number of virtual threads; Little's Law still decides.
- A short `connectionTimeout` turns overload into fast errors (table above: 102 failures after ~500 ms).
- JDK 21–23: waiting on I/O inside `synchronized` pins the carrier thread; JDK 24 (JEP 491) fixed it.

::::deep[Read more: pinning and related posts]
- The old limit was Tomcat's 200 threads; with virtual threads, `connectionTimeout` decides whether overload becomes waiting or errors.
- Old drivers using `synchronized` around I/O can exhaust carrier threads on JDK 21–23.
- Thread pools, virtual threads, `Semaphore`: [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread). The epoll layer: [I/O models and epoll](/en/posts/io-model-epoll-va-file-descriptor).
::::

## 8. HTTP client pools and thread pools

**Key idea:** HTTP clients have pools too, and the **per-host** limit is often smaller than you think.

| Client | Default |
| --- | --- |
| Apache HttpClient 5.5.1 | 25 total, **5 per route** |
| OkHttp 4.12.0 | Keeps 5 idle connections, 5 minutes |
| JDK `HttpClient` (21) | HTTP/1.1 unbounded; HTTP/2 one connection per host |

Tomcat 200 threads, Hikari 10: when the DB slows, 190 threads wait; fine if `connectionTimeout` is short.

::::deep[Read more: per-client details, sharing clients]
- Apache (`PoolingHttpClientConnectionManager`): the 6th request to the same host waits for a lease; set `connectionRequestTimeout`.
- OkHttp (`ConnectionPool`): concurrent requests are limited by the `Dispatcher`.
- JDK `HttpClient`: idle connections kept 30 seconds; HTTP/2 multiplexes every request onto one connection.
- A 30 s `connectionTimeout` with 190 waiting threads is dangerous.

Create an HTTP client once and share it ([the web and HTTP](/en/posts/web-va-rest-api)); timeouts and bulkheads in [Timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
::::

## 9. Metrics to watch

**Key idea:** is anyone waiting, how long are connections held, any timeouts; HikariCP publishes these through Micrometer.

| `hikaricp.connections.*` | Measures | Alert when |
| --- | --- | --- |
| `pending` | Threads waiting | > 0 for several minutes |
| `active` / `idle` / `max` | Borrowed, idle, maximum | `active` pinned at `max` |
| `acquire` | Time to borrow | p99 rising: pool or DB congested |
| `usage` | Hold time | p99 rising: long transactions, remote calls |
| `timeout` | Failed borrows | > 0 |
| `creation` | Time to create | Too frequent: `maxLifetime` too short or the DB cuts connections |

A rising `usage` p99 warns that the pool is about to run dry, before `pending` does.

::::deep[Read more: usage and the exhausted-pool signature]
- Prometheus turns dots into underscores (`hikaricp_connections_pending`).
- `usage` is the most overlooked, though by Little's Law it decides, together with throughput, how many connections are busy.
- A truly exhausted pool has the signature `active = max` with `pending` > 0, one of eight incident patterns in [incident handling and postmortems](/en/posts/xu-ly-su-co-va-postmortem).
::::

## Exercises

### Exercise 1: Reproduce pool exhaustion and connectionTimeout

HikariCP + H2 on JDK 21: (a) a pool of 2, hold both and borrow a third with `connectionTimeout=500`, read the error; (b) a pool of 10, 200 virtual threads, compare a 50 ms remote call "while holding" with "before borrowing", and record the max `pending`.

::::deep[Solution to exercise 1: code and results]
Classpath: `HikariCP-7.0.2.jar`, `h2-2.3.232.jar`, `slf4j-api-1.7.36.jar`, `slf4j-simple-1.7.36.jar`. Compile with `javac -cp $CP PoolLab.java`, run `java -cp $CP:. PoolLab`.

```java
import com.zaxxer.hikari.*;
import java.sql.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

public class PoolLab {
    static HikariDataSource pool(String name, int size, long timeoutMs) {
        HikariConfig c = new HikariConfig();
        c.setPoolName(name);
        c.setJdbcUrl("jdbc:h2:mem:lab;DB_CLOSE_DELAY=-1");
        c.setUsername("sa");
        c.setMaximumPoolSize(size);
        c.setConnectionTimeout(timeoutMs);
        return new HikariDataSource(c);
    }

    public static void main(String[] args) throws Exception {
        // (a) abbreviated: pool("E1", 2, 500), two threads hold a connection for 3 s, the main thread calls getConnection()
        //     and prints the exception name, the wait time and e.getMessage()
        // (b) holding the connection during the remote call or not
        for (boolean hold : new boolean[]{true, false}) for (long timeout : new long[]{30_000, 500}) {
            try (HikariDataSource ds = pool("E2", 10, timeout)) {
                ds.getConnection().close(); Thread.sleep(300);           // warm up, let the pool fill to 10
                AtomicInteger ok = new AtomicInteger(), failed = new AtomicInteger(), maxPending = new AtomicInteger();
                HikariPoolMXBean mx = ds.getHikariPoolMXBean();
                ScheduledExecutorService sampler = Executors.newSingleThreadScheduledExecutor();
                sampler.scheduleAtFixedRate(() -> maxPending.accumulateAndGet(mx.getThreadsAwaitingConnection(), Math::max), 0, 5, TimeUnit.MILLISECONDS);
                long t = System.nanoTime();
                try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
                    for (int i = 0; i < 200; i++) ex.submit(() -> {
                        try {
                            if (!hold) Thread.sleep(50);                   // remote call before borrowing
                            try (Connection c = ds.getConnection(); Statement st = c.createStatement()) {
                                st.executeQuery("SELECT 1").close();
                                if (hold) Thread.sleep(50);                // remote call while holding
                            }
                            ok.incrementAndGet();
                        } catch (SQLException e) { failed.incrementAndGet(); }
                          catch (InterruptedException e) { Thread.currentThread().interrupt(); }
                    });
                }
                sampler.shutdownNow();
                System.out.printf("hold=%-5s timeout=%5d: ok=%3d failed=%3d wall=%4.0f ms maxPending=%d%n",
                        hold, timeout, ok.get(), failed.get(), (System.nanoTime() - t) / 1e6, maxPending.get());
            }
        }
    }
}
```

One run (the others fall within the ranges in sections 2 and 6):

```text
SQLTransientConnectionException after 512 ms
E1 - Connection is not available, request timed out after 505ms (total=2, active=2, idle=0, waiting=0)
hold=true  timeout=30000: ok=200 failed=  0 wall=1112 ms maxPending=192
hold=true  timeout=  500: ok= 98 failed=102 wall= 524 ms maxPending=192
hold=false timeout=30000: ok=200 failed=  0 wall=  54 ms maxPending=0
hold=false timeout=  500: ok=200 failed=  0 wall=  55 ms maxPending=0
```

Reading the results:

- (a) The error arrives after `connectionTimeout` plus a few ms; `waiting=0` because the thread that just timed out has already left the queue.
- (b) While holding, 10 connections serve about 20 rounds × 55 ms ≈ 1.1 s, exactly Little's Law. With a 500 ms timeout, only tasks served in the first 9–10 rounds succeed (98); the rest fail. With the call made first, 200 virtual threads sleep 50 ms in parallel and each task then holds a connection for tens of microseconds, so nobody waits.

Not run: real PostgreSQL over a network with TLS, PgBouncer (Docker isn't running on this machine).
::::

### Exercise 2: Size the pool for a system

6 instances, autoscaling to 12. PostgreSQL 8 cores, SSD, `max_connections = 200`. Peak 3,000 tx/s, hold time 8 ms on average, 30 ms at p99. Batch needs 10 connections, reserve 10 for admin and migrations. Choose `maximumPoolSize` and `connectionTimeout`.

::::deep[Solution to exercise 2]
1. **Little's Law, average**: 3,000 × 0.008 = **24 busy connections** across the system.
2. **When slow**: if many transactions hit p99 at once, 3,000 × 0.03 = 90. That's the ceiling when the DB is already slow; granting all 90 would only slow it further.
3. **Formula**: 8 × 2 + 1 = **17** connections working efficiently at once. 24 is a bit above that: the DB is close to saturation at peak, so shorten hold times (8 ms is long for OLTP) before considering a bigger pool.
4. **Per instance**: at 12 instances (the worst case for connection count), 24 / 12 = 2 busy per instance; at 6 instances, 4. Choose **`maximumPoolSize = 6`**: enough for 4 busy on average plus headroom at 6 instances, and 72 connections at 12.
5. **Check the ceiling**: 12 × 6 + 10 (batch) + 10 (admin) = 92 < 200. There's room for rolling deploys (old and new instances alive together) without hitting `max_connections`.
6. **`connectionTimeout`**: with an API promise of p99 ≤ 1 second, use about 500 ms–1 s: running out of connections fails fast with a 503 the client can retry, instead of holding a thread for 30 seconds.
7. **Monitor**: `pending` and `usage` p99 during load tests. High `pending` with spare DB CPU: raise it to 8; high DB CPU: don't raise it, optimize queries.

If you later need 50 instances, 50 × 6 = 300 exceeds the ceiling: put PgBouncer in transaction mode in front of PostgreSQL instead of shrinking the pool to 2–3.
::::


## Remember

- [ ] Connections are expensive because of TCP, TLS, auth, fork; a pool pays once.
- [ ] An exhausted pool is usually long holds: find who holds, and for how long.
- [ ] Size: Little's Law, `(cores × 2) + disks`, instances × pool < `max_connections`.
- [ ] `maxLifetime` < DB and network timeouts; `connectionTimeout` 1–3 s.
- [ ] No HTTP calls inside `@Transactional`; turn off open-in-view.
- [ ] PgBouncer transaction mode: don't trust anything tied to the session.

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
