---
title: "Primary–replica replication and read/write splitting: replication lag, read-your-writes and failover"
description: "Primary–replica on MySQL and PostgreSQL: async, semi-sync and sync; replication-lag bugs, four ways to keep read-your-writes, read/write routing in Spring Boot, and failover without split-brain."
date: 2026-11-19
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [replication, read-replica, replication-lag, failover, read-your-writes]
---

Read-heavy systems usually add read replicas long before they think about sharding. This post covers how replication works, why reading a replica produces "I just saved it and it's gone" bugs, and how to route and fail over correctly. Read the post on [CAP, PACELC and scalability](/en/posts/nguyen-tac-scalability-performance-availability) first.

:::summary
- The primary takes every write and ships its change log (MySQL binlog, PostgreSQL WAL) to replicas to replay. Replicas scale **reads**, not **writes**.
- The default is **asynchronous**: commit returns before any replica has it, so replicas lag (replication lag) and failover can lose the last transactions.
- Read-your-writes: read the primary right after a write, pin the user there a few seconds, or carry the write's LSN/GTID.
- Spring Boot: `AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy`, picking a replica when `@Transactional(readOnly = true)`.
- #1 trap: every "read to decide a write" (balance, stock, duplicate email) must read the primary. A replica is not a backup either.

**Picture it:** the primary is the teacher writing on the board and replicas are students copying it. Reading a student's notebook is fast and lots of people can do it, but the notebook is sometimes a few lines behind the board.
:::

**At a glance:**

```mermaid
flowchart LR
  App[Application] -->|writes| P[(Primary)]
  App -->|normal reads| R1[(Replica 1)]
  App -->|normal reads| R2[(Replica 2)]
  App -->|reads right after a write| P
  P -->|"binlog / WAL, async"| R1
  P -->|"binlog / WAL"| R2
  F{Primary down?} -->|promote| R1
  F -.->|fencing| P
```

::::sheet
### What replicas are for
The **primary** takes every write; a **replica** is a copy that serves reads. A typical web app is 90–95% reads: one primary plus two replicas nearly triples read capacity.

- Spread read load, no schema or query changes
- A copy on another machine for failover
- Run reports and backups away from the primary
- Useless when writes are the bottleneck: shard instead

### How replication works
The primary writes changes to a sequential log; replicas pull and replay it in order. A log position is a **GTID** (MySQL) or an **LSN** (PostgreSQL).

```mermaid
flowchart TD
  A["App writes"] --> P["Primary commits"]
  P --> L["binlog or WAL"]
  L -->|"asynchronous"| R["Replica replays"]
  R --> Q["App reads normally"]
```

### Asynchronous or synchronous
The more the primary waits for replicas, the less data a failover loses, but commits get slower and can hang when a replica fails.

| Mode | Commit returns when | Data loss |
| --- | --- | --- |
| Asynchronous | Primary wrote its log | Possible |
| MySQL semi-sync | One replica received it | None |
| PG `remote_apply` | Standby applied it | None, visible at once |

### Lag and read-your-writes
**Replication lag** is usually under a second but can reach minutes. A user edits a profile, reads a replica, sees the old name; you need **read-your-writes**.

| Option | Trade-off |
| --- | --- |
| Read primary after writing | Easy, forgotten on the next screen |
| Pin to primary for 5 s | Wrong when lag exceeds p99 |
| Carry LSN/GTID per request | Exact, must track replicas |

### Routing in Spring Boot
`@Transactional(readOnly = true)` goes to a replica, everything else to the primary. Wrap it in **`LazyConnectionDataSourceProxy`**, since the connection is taken before the read-only flag takes effect.

```java
class ReadWriteRoutingDataSource
    extends AbstractRoutingDataSource {
  protected Object determineCurrentLookupKey() {
    return TransactionSynchronizationManager
        .isCurrentTransactionReadOnly()
        ? "replica" : "primary";
  }
}
```

### Failover when the primary dies
Pick the replica with the newest GTID/LSN, promote it, **fence** the old primary, then repoint clients. Without fencing you get **split-brain**: two primaries accepting writes.

- Several components confirm the primary is dead
- Asynchronous: transactions no replica received are lost
- Old primary rejoins as a replica via `pg_rewind`

### Remember
- Replicas scale reads, not writes.
- Semi-sync doesn't fix replication lag.
- Default to the primary; replicas only where stale is fine.
- A replica isn't a backup: `DROP TABLE` replicates too.
### Interview points
- How do you keep read-your-writes? → Read primary after writes, or wait for LSN/GTID.
- Async vs semi-sync? → Semi-sync waits for one replica to receive the log.
- When don't more replicas help? → Write-bound load; shard instead.
### Common mistakes
- Checking duplicate email or stock on a replica, then writing to the primary.
- Forgetting `LazyConnectionDataSourceProxy`, so every transaction still hits the primary.
- Failing over without fencing, leaving two primaries accepting writes.
::::

## 1. Why replicas

**Key idea:** replicas share the read load, keep a copy for failover, and run reports/backups away from the primary; they don't help when writes are the bottleneck.

- A typical web app is 90–95% reads, 5–10% writes: one primary with two replicas roughly triples read capacity.
- Cheaper than sharding: no schema or query changes, you only change where `SELECT`s go.
- Every replica also replays **every** write, so a write bottleneck needs [sharding](/en/posts/sharding-chon-shard-key-va-resharding).

| Model | Writes / reads | Use when |
| --- | --- | --- |
| Single database | 1 / 1 | It still copes |
| Primary + replicas | 1 / N | Read-heavy |
| Multi-primary | N / N | Writes in several regions |
| Sharding (+ replicas per shard) | N / N | Data or writes outgrow one machine |

::::deep[Consistency of each model]
- Single database: strong consistency.
- Primary + replicas: strong on the primary, replicas lag.
- Multi-primary: conflicts must be resolved, complexity accepted.
- Sharding: N write locations but one place per key, strong within a shard.
::::

## 2. How replication works

**Key idea:** the primary writes changes into a sequential log; replicas pull it and replay it in order.

| | MySQL | PostgreSQL |
| --- | --- | --- |
| Log | **binlog** → the replica's **relay log** | **WAL** via streaming replication |
| Replay | Applier thread, default `binlog_format=ROW` | Applied at the page level (a hot standby is queryable) |
| Log position | **GTID** | **LSN** |

GTID/LSN is what you use to ask "has this replica got my write yet".

::::deep[Binlog and WAL details]
- MySQL: the I/O thread receives the binlog into the relay log, the applier replays it. `ROW` logs row changes, not SQL text, so `NOW()` or `UUID()` can't produce different values on the replica. Since 8.0.27 the applier is parallel (`replica_parallel_workers` defaults to 4).
- PostgreSQL: walsender on the primary, walreceiver on the standby. A GTID is a global transaction id; an LSN is a byte position in the WAL.
::::

### 2.1. Asynchronous, semi-synchronous, synchronous

**Key idea:** the more the primary waits for replicas, the less a failover can lose, but commits get slower and can stall.

| Mode | Commit returns when | Data loss | Cost |
| --- | --- | --- | --- |
| Asynchronous | Primary wrote its log | Possible | No extra latency |
| MySQL semi-sync | One replica **received** it | No | One extra RTT |
| PG `synchronous_commit = on` | Standby **flushed** it | No | Losing the standby stalls writes |
| PG `remote_apply` | Standby **applied** it | No, reads see it at once | Slowest |

:::pitfall[Semi-sync doesn't mean the replica can read the new data]{level=senior}
MySQL semi-sync only waits until a replica has **received** the log, not replayed it: "commit OK" then a replica read can still show old data. It reduces data loss at failover, not lag; only `remote_apply` gives both.
:::

::::deep[Full table of replication modes]
| Mode | Commit returns when | Data loss if the primary dies | Cost |
| --- | --- | --- | --- |
| Asynchronous (default) | the primary has written its own log | transactions no replica received yet can be lost | no extra latency |
| MySQL semi-sync (`AFTER_SYNC`) | at least one replica confirms it **received** the log into its relay log | transactions acknowledged to clients aren't lost | one extra RTT; past `rpl_semi_sync_source_timeout` it falls back to async |
| PostgreSQL `synchronous_commit = on` + `synchronous_standby_names` | the synchronous standby has **flushed** the WAL | none | RTT + the standby's fsync; losing the sync standby stalls writes |
| PostgreSQL `remote_apply` | the synchronous standby has **applied** it | none, and reads on that standby see it immediately | slowest |
::::

## 3. Replication lag and the bugs it causes

**Key idea:** lag is usually under a second but can reach minutes; bugs appear wherever code assumes "I just wrote it, so I can read it".

| Bug | Example |
| --- | --- |
| Losing your own write | Edit a profile, the redirect reads a replica, shows the old name |
| Time going backwards | Two refreshes hit two replicas with different lag; a comment disappears |
| Wrong decisions | Check email/stock on a replica, then write to the primary; two requests both pass |

| Cause of lag | Why |
| --- | --- |
| One transaction updating millions of rows | The replica replays it as one block |
| Large non-online DDL | Blocks the applier |
| Long queries on a hot standby | Conflict with incoming WAL |
| A replica weaker than the primary | The applier can't keep up with the write rate |

::::deep[Lag from long queries, and measuring lag]
- Normal lag is milliseconds to under a second; a big transaction grows lag by exactly its replay time. A user who sees the old name often edits it again.
- PostgreSQL: the standby waits up to `max_standby_streaming_delay` (30 seconds by default) and then cancels the query. With `hot_standby_feedback` it doesn't cancel, but the primary keeps dead tuples longer (table bloat).

MySQL 8:

```sql
-- on the replica
SHOW REPLICA STATUS\G
-- Seconds_Behind_Source: estimated from the timestamp of the event being replayed, NULL when threads are stopped
-- Retrieved_Gtid_Set / Executed_Gtid_Set: how far it has received and executed
```

`Seconds_Behind_Source` reports 0 when the I/O thread is stuck (the replica receives nothing, so it thinks it's caught up). Measure more reliably with a heartbeat table: the primary writes `NOW(6)` every second (pt-heartbeat) and the replica subtracts it from the current time.

PostgreSQL:

```sql
-- on the primary: how far behind each standby is, in bytes and in time
SELECT application_name, state,
       pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_lag_bytes,
       write_lag, flush_lag, replay_lag
FROM pg_stat_replication;

-- on the standby
SELECT pg_last_wal_replay_lsn(), now() - pg_last_xact_replay_timestamp() AS lag;
```

`now() - pg_last_xact_replay_timestamp()` keeps growing when the primary has no writes, even if the standby isn't really behind; read it together with lag in bytes.
::::

## 4. Keeping read-your-writes

**Key idea:** reading the primary after a write is simplest; carrying the LSN/GTID with the request is most precise.

| Approach | Trade-off |
| --- | --- |
| Read the primary within the same flow | Correct, easy; often forgotten on the next screen |
| Pin to the primary for a while (`pin_primary_until`) | No query changes; wrong when lag exceeds p99 |
| Carry the write's LSN/GTID | Exact; must track replicas |
| Eventual consistency | Cheapest; only for feeds, stats |

**Monotonic reads** (no time going backwards): bind each user to a fixed replica (hash of the user id).

:::pitfall[Reading a replica to decide a write]{level=senior}
`if (userRepo.existsByEmail(email))` on a replica, then `save()` to the primary: two sign-ups with the same email both pass. A read that leads to a write must run in **the same write transaction** on the primary, plus a `UNIQUE` constraint or a database lock.
:::

::::deep[The four approaches in detail, and waiting for a replica]
| Approach | How | Pros | Cons |
| --- | --- | --- | --- |
| Read the primary within the same flow | After writing, return the written data, or re-read on the primary connection | Correct, easy | Easy to forget on the next screen |
| Pin to the primary for a while | After a write set a cookie/Redis key `pin_primary_until = now + 5s`; reads in that window go to the primary | No query changes | Pick the seconds from lag p99; wrong when lag exceeds it |
| Carry the write's LSN/GTID | Store the LSN after the write; only send reads to replicas with `replay_lsn ≥ LSN`, else the primary or wait | Exact | Must capture the LSN after commit and track replicas |
| Accept eventual consistency | Always read replicas | Cheapest | Only for feeds, stats, public pages |

- MySQL has `WAIT_FOR_EXECUTED_GTID_SET(gtid_set, timeout)` to make a replica wait for a transaction; on PostgreSQL compare `pg_last_wal_replay_lsn()` with the LSN you need.
- Monotonic reads: a fixed replica instead of a random one per request.
- Reads that decide writes also include balances, stock, order status; `UNIQUE`/locks stop real races, since the bug happens inside the lag window.
::::

## 5. Routing reads and writes in Spring Boot

**Key idea:** `readOnly = true` transactions go to a replica, everything else to the primary; wrap in `LazyConnectionDataSourceProxy` so the read-only flag takes effect in time.

- Route at the `DataSource` level: `AbstractRoutingDataSource.determineCurrentLookupKey()` runs when a **connection is acquired**; `JpaTransactionManager` takes it at transaction start, so a lazy proxy delays acquisition until the first SQL statement.
- Default to the primary; read replicas only when stale data is acceptable.

:::tradeoff[Routing in the application or in an SQL proxy]{level=senior}
| | In the application (routing DataSource) | Proxy (ProxySQL, Pgpool-II, a cloud reader endpoint) |
| --- | --- | --- |
| Gains | Knows business context, testable, no extra hop | No code changes, topology in one place, can drop lagging replicas |
| Costs | Every service does it; two pools double connections | One more component to make HA; doesn't know "this user just wrote" |

Common setup: a proxy for coarse routing, the application deciding when the primary is mandatory.
:::

::::deep[A complete routing DataSource configuration]
Outside the application: an SQL-aware proxy (ProxySQL, MySQL Router, Pgpool-II) or a managed reader endpoint (Aurora reader endpoint). Less code, but read-your-writes still lives in the application.

```java
public class ReadWriteRoutingDataSource extends AbstractRoutingDataSource {
    @Override
    protected Object determineCurrentLookupKey() {
        boolean readOnly = TransactionSynchronizationManager.isCurrentTransactionReadOnly();
        boolean pinned = PrimaryPin.isPinned();            // ThreadLocal set by a filter from a cookie/Redis
        return (readOnly && !pinned) ? "replica" : "primary";
    }
}

@Configuration
class DataSourceConfig {
    @Bean
    @ConfigurationProperties("app.datasource.primary")
    HikariDataSource primaryDataSource() { return new HikariDataSource(); }

    @Bean
    @ConfigurationProperties("app.datasource.replica")
    HikariDataSource replicaDataSource() { return new HikariDataSource(); }

    @Bean
    @Primary
    DataSource dataSource(HikariDataSource primaryDataSource, HikariDataSource replicaDataSource) {
        ReadWriteRoutingDataSource routing = new ReadWriteRoutingDataSource();
        routing.setTargetDataSources(Map.of("primary", primaryDataSource, "replica", replicaDataSource));
        routing.setDefaultTargetDataSource(primaryDataSource);
        routing.afterPropertiesSet();
        return new LazyConnectionDataSourceProxy(routing);   // required, see above
    }
}

@Service
class ProfileService {
    @Transactional(readOnly = true)      // goes to a replica
    public ProfileView view(long id) { ... }

    @Transactional                        // goes to the primary
    public ProfileView update(long id, UpdateProfile cmd) {
        ...
        PrimaryPin.pinFor(Duration.ofSeconds(5));   // this user's following reads go to the primary
        return ProfileView.from(saved);              // return the written data directly
    }
}
```

Two things to remember: a nested `REQUIRED` transaction reuses the outer transaction's connection, so a `readOnly` method called from inside a write transaction still goes to the primary (which is what you want). Give the replica a database user with only `SELECT`, so a routing mistake fails loudly instead of writing to a replica (MySQL sets `super_read_only=ON` on replicas).
::::

## 6. Failover: when the primary dies

**Key idea:** the hard part isn't the promotion; it's losing no data and never having two primaries accept writes.

| # | Step | Note |
| --- | --- | --- |
| 1 | Detect | Several components agree |
| 2 | Pick a candidate | Latest GTID/LSN; async can **lose** transactions |
| 3 | Fence | Take writes away from the old primary first; skip it and get **split-brain** |
| 4 | Redirect clients | DNS, virtual IP, proxy |
| 5 | Bring the old primary back | As a replica via `pg_rewind` or a rebuild |

:::pitfall[A replica is not a backup]{level=mid}
A `DELETE` without `WHERE` or a `DROP TABLE` reaches the replica within milliseconds. A backup is a snapshot plus logs to restore to a specific second (point-in-time recovery).
:::

::::deep[Failover details, delayed replicas and multi-primary]
- Detect: don't trust one health check, because a flaky network looks a lot like a dead primary.
- Transactions that reached no replica are lost: RPO > 0.
- Fencing: power off, remove the IP, revoke the lease before opening writes on the new primary. Split-brain: two primaries accepting writes, data forking in two.
- Redirect: connection pools must drop old connections; the JVM also caches DNS (`networkaddress.cache.ttl`).
- The old primary needs a rebuild because it may hold transactions that never reached the new primary.
- Tools: Patroni (PostgreSQL, holds a leader lock in etcd/Consul), Orchestrator or MySQL Group Replication / InnoDB Cluster, managed services (RDS Multi-AZ, Aurora, Cloud SQL).
- A deliberately delayed replica (MySQL `SOURCE_DELAY`, PostgreSQL `recovery_min_apply_delay = '1h'`) buys time to stop the damage, but still doesn't replace backups.

Multi-primary (multi-master) allows writes on several nodes, usually to write in several regions. Two nodes changing the same row is a **write conflict**:

- **Last-write-wins** by timestamp: simple, but silently drops a write, and clock skew gets the order wrong.
- **Certification** (Galera, MySQL Group Replication in multi-primary mode): at commit the transaction is checked for conflicts with other nodes; the loser rolls back and the application must retry. Commit latency includes a consensus round.
- **Partition write ownership by key** (each region owns a set of users): effectively sharding by region, avoiding conflicts by design.

Most business systems choose one primary plus replicas, and move to sharding or a distributed database (CockroachDB, Spanner, Aurora DSQL) only when they truly must write in several places. See [choosing a database](/en/posts/chon-database-sql-nosql-newsql).
::::

## Exercises

### Exercise 1: Routing reads by LSN

Write a `ReadRouter` that keeps the LSN of each user's last write. `routeRead(user, replicas)` returns a replica that has replayed at least that LSN, otherwise `primary`. Test with: alice writes at LSN 10 and 30, bob at LSN 20; two replicas at LSN 25 and 30; then the case where both replicas are only at 25 and 28.

::::deep[Solution to Exercise 1]
```java
import java.util.*;

public class ReadRouter {
    record Replica(String name, long replayedLsn) {}

    // Each user's last write LSN (in real life: a session/cookie or Redis)
    private final Map<String, Long> lastWriteLsn = new HashMap<>();
    private long primaryLsn = 0;

    long write(String user) {
        primaryLsn += 10;                 // each write moves the WAL/binlog forward
        lastWriteLsn.put(user, primaryLsn);
        return primaryLsn;
    }

    /** Read from a replica that has replayed at least the user's last write LSN; otherwise the primary. */
    String routeRead(String user, List<Replica> replicas) {
        long need = lastWriteLsn.getOrDefault(user, 0L);
        return replicas.stream()
                .filter(r -> r.replayedLsn() >= need)
                .max(Comparator.comparingLong(Replica::replayedLsn))
                .map(Replica::name)
                .orElse("primary");
    }

    public static void main(String[] args) {
        ReadRouter router = new ReadRouter();
        router.write("alice");                 // LSN 10
        router.write("bob");                   // LSN 20
        long a = router.write("alice");        // LSN 30
        List<Replica> replicas = List.of(new Replica("replica-1", 25), new Replica("replica-2", 30));
        System.out.println("alice (needs " + a + ") -> " + router.routeRead("alice", replicas));
        System.out.println("bob (needs 20) -> " + router.routeRead("bob", replicas));
        System.out.println("carol (no writes) -> " + router.routeRead("carol", replicas));
        List<Replica> lagging = List.of(new Replica("replica-1", 25), new Replica("replica-2", 28));
        System.out.println("alice, both replicas lagging -> " + router.routeRead("alice", lagging));
    }
}
```

Run with `java ReadRouter.java` (JDK 21):

```
alice (needs 30) -> replica-2
bob (needs 20) -> replica-2
carol (no writes) -> replica-2
alice, both replicas lagging -> primary
```

For real: capture the LSN with `SELECT pg_current_wal_lsn()` (PostgreSQL) or `@@gtid_executed` (MySQL) right after commit, store it in a signed cookie or Redis per user; a job polls each replica's `replayedLsn` every second. `max` keeps it readable; in production pick randomly among eligible replicas to spread load, or by user-id hash to keep monotonic reads.
::::

### Exercise 2: Pick a strategy for three screens

An e-commerce system has a primary + 2 replicas with lag p99 of 800 ms. Choose where to read for three screens:

- (a) "my orders" right after placing an order;
- (b) the public product list;
- (c) an API that checks a coupon still has uses left before applying it to an order.

::::deep[Solution to Exercise 2]
- **(a)** Read-your-writes is required. Pin the user to the primary for 3–5 seconds after ordering (a few times lag p99), or return the order data in the place-order response so the next screen needn't re-read. A monotonic hash alone isn't enough, since it doesn't guarantee the replica has the write.
- **(b)** Replicas, even a cache/CDN for tens of seconds: one-second-old data goes unnoticed.
- **(c)** This is "read to decide a write": read and decrement on the primary in the same transaction (`UPDATE coupon SET used = used + 1 WHERE code = ? AND used < max_uses`, check the affected row count). A replica is wrong here even with zero lag, because two parallel requests would both see uses left.
::::

## Remember

- [ ] Replicas scale reads, not writes.
- [ ] Semi-sync reduces data loss at failover; it doesn't fix replication lag.
- [ ] Three lag bugs: losing your own write, time going backwards, wrong decisions.
- [ ] A read that decides a write always goes to the primary, plus `UNIQUE` or a lock.
- [ ] A routing DataSource needs `LazyConnectionDataSourceProxy`.
- [ ] Failover needs fencing to prevent split-brain; a replica is not a backup.

## Useful phrases for interviews

- "Replicas scale reads, not writes; every replica replays every write."
- "With asynchronous replication, failover can lose the last few commits, so our RPO isn't zero."
- "Semi-sync only waits for the replica to receive the transaction, not to apply it."
- "We pin the user to the primary for a few seconds after a write to keep read-your-writes."
- "Any read that decides a write has to run on the primary, in the same transaction."
- "The routing DataSource needs a lazy connection proxy, otherwise the connection is taken before the read-only flag is known."
- "Fencing the old primary is what prevents split-brain."
- "A replica isn't a backup; deletes replicate in milliseconds."

---

Self-compiled notes from official documentation and hands-on practice.
