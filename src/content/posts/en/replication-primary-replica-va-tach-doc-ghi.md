---
title: "Primary–replica replication and read/write splitting: replication lag, read-your-writes and failover"
description: "How primary–replica (master–slave) replication works on MySQL and PostgreSQL, asynchronous versus semi-synchronous versus synchronous, the bugs replication lag causes, four ways to keep read-your-writes, routing reads and writes in Spring Boot with AbstractRoutingDataSource, and failover without data loss or split-brain."
date: 2026-11-19
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [replication, read-replica, replication-lag, failover, read-your-writes]
---

Read-heavy systems usually add read replicas long before they think about sharding. This post explains how replication works, why reading from a replica produces "I just saved it and it's gone" bugs, and how to route reads and writes and fail over correctly. Read the post on [CAP, PACELC and scalability](/en/posts/nguyen-tac-scalability-performance-availability) first.

:::summary
- The primary takes every write and ships its change log (MySQL's binlog, PostgreSQL's WAL) to replicas, which replay it. Replicas serve reads.
- The default is **asynchronous**: commit returns before any replica has it, so replicas lag behind and failover can lose the last few transactions.
- Replicas scale **reads**, not **writes**: every write still lands on one primary.
- Read-your-writes: read the primary right after a write, pin the user to the primary for a few seconds, or carry the write's LSN/GTID with the request.
- Spring Boot: `AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy`, picking a replica when `@Transactional(readOnly = true)`.
- #1 trap: checking a condition on a replica, then writing to the primary (balance, stock, duplicate email). Every "read to decide a write" must read the primary.
- A replica is not a backup: `DROP TABLE` replicates too, instantly.

**Picture it:** the primary is the teacher writing on the board and replicas are students copying it; reading a student's notebook is fast and lots of people can do it, but the notebook is sometimes a few lines behind the board.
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

**Key idea:** replicas do three jobs: share the read load, keep a copy on another machine for failover, and run heavy queries (reports, backups) away from the primary. They don't help when writes are the bottleneck.

- A typical web app is 90–95% reads, 5–10% writes. One primary with two replicas roughly triples read capacity.
- Adding a replica is far cheaper than sharding: no schema or query changes, you only change where `SELECT`s go.
- If writes are the bottleneck (primary CPU or I/O from INSERT/UPDATE), replicas don't help, because every replica also replays **every** write. That's when you reach for [sharding](/en/posts/sharding-chon-shard-key-va-resharding).

| Model | Where writes go | Where reads go | Consistency | Use when |
| --- | --- | --- | --- | --- |
| Single database | 1 | 1 | strong | it still copes |
| Primary + replicas | 1 | N | strong on primary, replicas lag | read-heavy |
| Multi-primary | N | N | conflicts must be resolved | writes in several regions, complexity accepted |
| Sharding (+ replicas per shard) | N (one place per key) | N | strong within a shard | data or writes outgrow one machine |

## 2. How replication works

**Key idea:** the primary writes every change into a sequential log; replicas pull that log and replay it in order. MySQL and PostgreSQL differ in the kind of log and how it's replayed.

- **MySQL**: every committed transaction goes into the **binlog**. The replica's I/O thread receives it into a **relay log**, and the applier replays it. The default `binlog_format=ROW` logs row changes, not SQL text, so `NOW()` or `UUID()` can't produce different values on the replica. Since 8.0.27 the applier is parallel (`replica_parallel_workers` defaults to 4).
- **PostgreSQL**: a replica (standby) receives **WAL** via streaming replication (walsender on the primary, walreceiver on the standby) and applies it at the page level. A standby you can query is a hot standby.
- Positions in the log have names: MySQL uses **GTIDs** (a global transaction id), PostgreSQL uses **LSNs** (a byte position in the WAL). This is what you use to ask "has this replica got my write yet".

### 2.1. Asynchronous, semi-synchronous, synchronous

**Key idea:** the more the primary waits for replicas, the less data a failover can lose, but every commit gets slower and more likely to stall when a replica has trouble.

| Mode | Commit returns when | Data loss if the primary dies | Cost |
| --- | --- | --- | --- |
| Asynchronous (default) | the primary has written its own log | transactions no replica received yet can be lost | no extra latency |
| MySQL semi-sync (`AFTER_SYNC`) | at least one replica confirms it **received** the log into its relay log | transactions acknowledged to clients aren't lost | one extra RTT; past `rpl_semi_sync_source_timeout` it falls back to async |
| PostgreSQL `synchronous_commit = on` + `synchronous_standby_names` | the synchronous standby has **flushed** the WAL | none | RTT + the standby's fsync; losing the sync standby stalls writes |
| PostgreSQL `remote_apply` | the synchronous standby has **applied** it | none, and reads on that standby see it immediately | slowest |

:::pitfall[Semi-sync doesn't mean the replica can read the new data]{level=senior}
MySQL semi-sync only waits until a replica has **received** the log, not replayed it. The client gets "commit OK", reads from that replica straight away and can still see old data. It reduces data-loss risk at failover; it doesn't fix replication lag. Only PostgreSQL `remote_apply` gives you both, at the price of write latency.
:::

## 3. Replication lag and the bugs it causes

**Key idea:** normal lag is milliseconds to under a second, but it can jump to minutes during a big transaction, a DDL, or a long query on a replica. Bugs appear wherever code silently assumes "I just wrote it, so I can read it".

Three classic bugs:

- **Losing your own write**: a user edits their profile, the redirect reads from a replica and shows the old name. The user edits it again.
- **Time going backwards**: two refreshes hit two replicas with different lag; a comment you just saw disappears.
- **Wrong decisions**: checking "does this email exist" or "is there stock" on a replica, seeing no, then writing to the primary. Two parallel requests both pass.

Common causes of lag:

- One transaction updating millions of rows: the replica replays it as one block and lag grows by exactly that long.
- Large non-online DDL (adding a column, building an index): blocks the applier.
- Long queries on a PostgreSQL hot standby conflict with incoming WAL: the standby waits up to `max_standby_streaming_delay` (30 seconds by default) and then cancels the query. With `hot_standby_feedback` it doesn't cancel, but the primary keeps dead tuples longer (table bloat).
- A replica weaker than the primary, or an applier that can't keep up with the write rate.

::::deep[Measuring replication lag on MySQL and PostgreSQL]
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

**Key idea:** choose by how exact you need to be: reading the primary right after a write is simplest; carrying the log position (LSN/GTID) with the request is most precise; accept stale data only on screens nobody compares.

| Approach | How | Pros | Cons |
| --- | --- | --- | --- |
| Read the primary within the same flow | After writing, return the written data, or re-read on the primary connection | Correct, easy | Easy to forget on the next screen |
| Pin to the primary for a while | After a write set a cookie/Redis key `pin_primary_until = now + 5s`; reads in that window go to the primary | No query changes | Pick the seconds from lag p99; wrong when lag exceeds it |
| Carry the write's LSN/GTID | Store the LSN after the write; only send reads to replicas with `replay_lsn ≥ LSN`, else the primary or wait | Exact | Must capture the LSN after commit and track replicas |
| Accept eventual consistency | Always read replicas | Cheapest | Only for feeds, stats, public pages |

- **Monotonic reads** (no time going backwards): bind each user to a fixed replica (hash of the user id) instead of a random one per request.
- MySQL has `WAIT_FOR_EXECUTED_GTID_SET(gtid_set, timeout)` to make a replica wait for a transaction; on PostgreSQL compare `pg_last_wal_replay_lsn()` with the LSN you need.

:::pitfall[Reading a replica to decide a write]{level=senior}
`if (userRepo.existsByEmail(email))` runs on a replica, then `save()` goes to the primary: two sign-ups with the same email inside the lag window both pass. Same for balances, stock, order status. Rule: any read that leads to a write must run in **the same write transaction** on the primary, and you still need a `UNIQUE` constraint or a database lock to stop real races.
:::

## 5. Routing reads and writes in Spring Boot

**Key idea:** route at the `DataSource` level: `readOnly = true` transactions go to a replica, everything else to the primary. Wrap it in `LazyConnectionDataSourceProxy`, or the connection is taken before Spring has marked the transaction read-only.

- `AbstractRoutingDataSource.determineCurrentLookupKey()` is called when a **connection is acquired**. With `JpaTransactionManager` the connection is taken as soon as the transaction starts, before the read-only flag matters for routing; the lazy proxy delays acquisition until the first SQL statement.
- Default to the primary. Mark reads for a replica only when stale data is definitely acceptable.
- Outside the application: an SQL-aware proxy (ProxySQL, MySQL Router, Pgpool-II) or a managed reader endpoint (Aurora reader endpoint). Less code, but the proxy doesn't know "this user just wrote".

::::deep[A complete routing DataSource configuration]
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

:::tradeoff[Routing in the application or in an SQL proxy]{level=senior}
- **In the application** (routing DataSource): knows the business context (just wrote, reading to decide), testable, no extra hop. But every service does it itself, and two connection pools double the connection count.
- **Proxy** (ProxySQL, Pgpool-II, a cloud reader endpoint): no code changes, topology changes in one place, can drop replicas that lag too much. But it's one more component to make highly available, and it doesn't know "this user just wrote", so read-your-writes still lives in the application.
- Common setup: a proxy or reader endpoint for coarse routing, the application deciding when the primary is mandatory.
:::

## 6. Failover: when the primary dies

**Key idea:** failover means picking the most up-to-date replica, promoting it, stopping the old primary from writing (fencing), then moving clients to the new address. The hard part isn't the promotion; it's losing no data and never having two primaries accept writes.

1. **Detect**: several components agree the primary is dead (don't trust one health check), because a flaky network looks a lot like a dead primary.
2. **Pick a candidate**: the replica with the latest GTID/LSN. With async replication, transactions that reached no replica are **lost** (RPO > 0).
3. **Fence**: take write ability away from the old primary (power it off, remove its IP, revoke its lease) before opening writes on the new one. Skip this and you get **split-brain**: two primaries accepting writes, data forking in two.
4. **Redirect clients**: DNS, a virtual IP, or a proxy. Connection pools must drop old connections; the JVM also caches DNS (`networkaddress.cache.ttl`).
5. **Bring the old primary back** as a replica: PostgreSQL uses `pg_rewind` or a full rebuild, because it may hold transactions that never reached the new primary.

Tools: Patroni (PostgreSQL, holds a leader lock in etcd/Consul), Orchestrator or MySQL Group Replication / InnoDB Cluster, managed services (RDS Multi-AZ, Aurora, Cloud SQL).

:::pitfall[A replica is not a backup]{level=mid}
A replica copies your mistakes too: a `DELETE` without `WHERE` or a `DROP TABLE` reaches it within milliseconds. A backup is a point-in-time snapshot plus logs to restore to a specific second (point-in-time recovery). A deliberately delayed replica (MySQL `SOURCE_DELAY`, PostgreSQL `recovery_min_apply_delay = '1h'`) buys time to stop the damage, but still doesn't replace backups.
:::

::::deep[Multi-primary: why it's rarely the first choice]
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

An e-commerce system has a primary + 2 replicas with lag p99 of 800 ms. Choose where to read for: (a) "my orders" right after placing an order, (b) the public product list, (c) an API that checks a coupon still has uses left before applying it to an order.

::::deep[Solution to Exercise 2]
- **(a)** Read-your-writes is required: pin the user to the primary for 3–5 seconds after ordering (a few times lag p99), or return the order data in the place-order response so the next screen needn't re-read. A monotonic hash alone isn't enough, since it doesn't guarantee the replica has the write.
- **(b)** Replicas, even a cache/CDN for tens of seconds: one-second-old data goes unnoticed.
- **(c)** This is "read to decide a write": read and decrement on the primary in the same transaction (`UPDATE coupon SET used = used + 1 WHERE code = ? AND used < max_uses`, check the affected row count). A replica is wrong here even with zero lag, because two parallel requests would both see uses left.
::::

## Remember

- Can you explain why replicas scale reads but not writes?
- Can you tell async, semi-sync and sync apart by two questions: is data lost at failover, and does a replica read see it immediately?
- Can you name three replication-lag bugs and how to keep read-your-writes for each screen?
- Do you know why a routing DataSource needs `LazyConnectionDataSourceProxy`?
- Can you walk through the failover steps and explain how fencing prevents split-brain?

## Interview questions

### Junior

:::interview[What is master–slave (primary–replica), and what is it for?]{level=junior}
**One primary database takes every write and copies changes to replicas; replicas serve reads. It raises read capacity, gives you a copy for failover, and lets reports or backups run without touching the primary.**

Today it's usually called primary–replica (or leader–follower). Replicas don't accept writes; scaling writes needs sharding.
:::

:::interview[What is replication lag? Give an example bug.]{level=junior}
**It's the delay between the primary committing and a replica finishing replaying that change; meanwhile reads on the replica see old data.**

Example: a user changes their avatar, the profile page reads from a replica and still shows the old picture, so the user thinks the save failed and tries again.
:::

### Mid

:::interview[How do you guarantee read-your-writes when reading from replicas?]{level=mid}
**Either send the user's requests right after a write to the primary (pin for a few seconds), or carry the write's LSN/GTID with the request and only read from a replica that has replayed it.**

- Simplest: return the written data in the response so the next screen doesn't re-read.
- Time-based pinning must exceed lag p99 and is wrong when lag is abnormal.
- LSN-based is exact but requires tracking each replica's position.
- To stop "time going backwards", bind each user to a fixed replica.
:::

:::interview[How do asynchronous and semi-synchronous replication differ?]{level=mid}
**Async: commit returns once the primary has written it and replicas get it later, so failover can lose the last transactions. Semi-sync (MySQL): commit waits for at least one replica to confirm it received the log, so acknowledged transactions survive failover.**

Semi-sync adds one RTT per commit and falls back to async when replicas don't answer within `rpl_semi_sync_source_timeout`. It doesn't make replicas show new data immediately: it waits for receipt, not replay.
:::

:::interview[How do you set up Spring Boot to read from replicas and write to the primary? What usually goes wrong?]{level=mid}
**An `AbstractRoutingDataSource` picks a key from `TransactionSynchronizationManager.isCurrentTransactionReadOnly()`, wrapped in a `LazyConnectionDataSourceProxy`, with `@Transactional(readOnly = true)` on read methods.**

What goes wrong: no lazy proxy, so everything goes to the primary (the connection is taken before read-only is known); missing `@Transactional`, so routing never kicks in; marking `readOnly` on a read that decides a write; a replica user with write rights, so routing mistakes go unnoticed.
:::

### Senior

:::interview[The primary dies. Describe a correct failover and its risks.]{level=senior}
**Confirm the primary is dead from several sources, pick the most up-to-date replica, fence the old primary, promote, redirect clients, then rebuild the old primary as a replica. The main risks are losing unreplicated transactions and split-brain.**

- With async, RPO > 0: transactions committed on the old primary that reached no replica are gone. RPO = 0 needs semi-sync / sync.
- Split-brain: the old primary is only network-isolated and still accepts writes. Fencing (power off, revoke its lease in etcd, remove its IP) must finish before the new primary takes writes.
- Clients: DNS TTL, the JVM DNS cache, pools holding old connections. Verify with regular failover drills.
- The old primary may hold "future" transactions the new primary never saw: `pg_rewind` or rebuild it; don't just let it rejoin.
:::

:::interview[Replica lag jumps from 200 ms to 10 minutes at 2 a.m. every night. What do you investigate?]{level=senior}
**Suspect a scheduled bulk write: one transaction updating millions of rows (or a DDL) that the replica must replay as one block. Confirm with logs/metrics, then break the job up.**

- Line the time up with cron/batch jobs: purging old data, rebuilding summary tables, `ALTER TABLE`.
- MySQL: `SHOW REPLICA STATUS` (which transaction the applier is on), large events in the binlog; PostgreSQL: `pg_stat_replication.replay_lag`, long queries on the standby being waited on.
- Fix: batches of a few thousand rows per transaction with pauses, watching lag and pausing automatically above a threshold; online schema change tools (gh-ost, pt-online-schema-change).
- Until it's fixed: route reads to the primary when lag passes a threshold rather than serving 10-minute-old data.
:::

:::interview[When does adding replicas not help, and what do you do instead?]{level=senior}
**When writes are the bottleneck, when data outgrows one machine, or when reads are slow because of a missing index. Replicas replay every write, so they don't reduce write load.**

- Slow queries: fix the query/index first; copying a bad query to five machines gives five bad queries.
- Repeated reads: cache.
- Write bottleneck: batch writes, push non-urgent work through a queue, move hot write tables to a better-suited store, and finally shard.
- Heavy analytical reads: ship data to an analytics (columnar) store via CDC instead of running them on replicas.
:::

:::interview[How do backups and point-in-time recovery work? What are RPO and RTO? Why isn't a replica a backup?]{level=senior}
**A backup is a periodic full copy plus continuous logs (binlog or WAL) so you can restore to an exact moment. RPO is how much data you can afford to lose; RTO is how long you can afford to be down.**

- PITR: restore the latest full copy, then replay the logs up to just before the incident (say, before a `DELETE` without a `WHERE`). PostgreSQL: `pg_basebackup` + WAL archiving, then set `recovery_target_time`. MySQL: XtraBackup or a dump + `mysqlbinlog --stop-datetime`.
- RPO decides how often logs must be shipped off the server; RTO decides the full-copy size and replay speed, sometimes calling for disk snapshots or a delayed replica.
- A replica faithfully copies mistakes too: a `DROP TABLE` or a bug that deletes data reaches the replica within milliseconds. Backups must be independent (another account/region, immutable) and keep history.
- A backup you've never restored isn't really a backup yet: rehearse restores regularly and measure the real RTO.
:::

:::interview[What binlog formats are there? How do PostgreSQL physical streaming and logical replication differ?]{level=senior}
**STATEMENT logs the SQL text, ROW logs the values of each changed row, MIXED uses STATEMENT and switches to ROW for unsafe statements; MySQL 8 defaults to ROW.**

- STATEMENT is compact but can produce different results on the replica for non-deterministic statements (`UUID()`, `UPDATE ... LIMIT` without `ORDER BY`). ROW is always correct and is what CDC tools such as Debezium build on, but the binlog gets big when one statement changes a million rows (reduce it with `binlog_row_image=MINIMAL`). Since 8.0.34 `binlog_format` is deprecated, heading towards ROW only.
- PostgreSQL physical streaming ships WAL at the page-byte level: the replica is an exact copy of the whole cluster, read-only, same major version.
- Logical replication decodes WAL into row changes via publications/subscriptions: you can pick tables, cross major versions (handy for low-downtime upgrades), and the subscriber can take writes; but it doesn't copy DDL or sequence values.
:::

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
