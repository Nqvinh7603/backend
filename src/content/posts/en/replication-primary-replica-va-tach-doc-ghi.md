---
title: "Primary–replica replication and read/write splitting: replication lag, read-your-writes and failover"
description: "Primary–replica on MySQL and PostgreSQL: async, semi-sync and sync; replication-lag bugs, four ways to keep read-your-writes, read/write routing in Spring Boot, and failover without split-brain."
date: 2026-11-19
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [replication, read-replica, replication-lag, failover, read-your-writes]
---

:::summary
```mermaid
flowchart LR
  App["Application"] -->|"writes"| P[("Primary")]
  App -->|"normal reads"| R1[("Replica 1")]
  App -->|"reads right after a write"| P
  P -->|"binlog / WAL, asynchronous"| R1
  F{"Primary dead?"} -->|"promote"| R1
  F -.->|"fencing"| P
```

- The primary takes every write and ships its change log (MySQL binlog, PostgreSQL WAL) for replicas to replay. Replicas scale **reads**, not **writes**.
- **Asynchronous** by default: commits return before replicas receive them, so replicas lag (replication lag) and failover can lose the last transactions.
- Read-your-writes: read the primary right after writing, pin the user to the primary for a few seconds, or carry the write's LSN/GTID with the request.
- Spring Boot: `AbstractRoutingDataSource` + `LazyConnectionDataSourceProxy`, choosing a replica for `@Transactional(readOnly = true)`.
- Trap number one: "reading to decide a write" (balances, stock, duplicate emails) must read the primary. And a replica isn't a backup.

**Read on if:** you're about to split reads and writes to offload a database.
:::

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

## 1. The problem

Two replicas are added and every `@Transactional(readOnly = true)` goes to them. The next day: a user changes their name and the redirect page shows the old one; two sign-ups with the same email both succeed because the duplicate check read a replica.

## 2. Key idea

The primary is the teacher writing on the board, replicas are students copying it: reading their notebooks is fast and many can read at once, but a notebook sometimes lags the board by a few lines. Web traffic is 90–95% reads, so two replicas nearly triple read capacity. If **writes** are the bottleneck it's useless: every replica replays every write.

| Mode | Commit returns when | Data loss on failover | Cost |
| --- | --- | --- | --- |
| **Asynchronous** (default) | the primary has written its log | possible | no extra latency |
| MySQL semi-sync | one replica **has received** it | none while it holds (falls back to async after a timeout) | one extra RTT; reads can still be stale |
| PG `remote_apply` | the standby **has applied** it | none, reads see it immediately | slowest |

**Lag** is usually under a second but reaches minutes with transactions updating millions of rows or large DDL.

### 2.1 How do you keep read-your-writes?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Read the primary (or return the data just written) | right after a write, in the same business flow | read-heavy public pages |
| Pin the user to the primary for a few seconds | you don't want to change queries; pick seconds > a few × p99 lag | lag often exceeds your choice |
| Carry the write's LSN/GTID | you need precision; only route to replicas that have replayed that far | you can't track replica positions |

**Reading to decide a write** (duplicate email, stock, balance) must run inside the write transaction on the primary, with `UNIQUE` or a lock: a replica is wrong even at zero lag, because two parallel requests both see "not there".

## 3. In Java

```java
public class ReadWriteRoutingDataSource extends AbstractRoutingDataSource {
    @Override
    protected Object determineCurrentLookupKey() {
        boolean readOnly = TransactionSynchronizationManager.isCurrentTransactionReadOnly();
        boolean pinned = PrimaryPin.isPinned();            // ThreadLocal set by a filter from cookie/Redis
        return (readOnly && !pinned) ? "replica" : "primary";
    }
}

@Bean @Primary
DataSource dataSource(HikariDataSource primaryDataSource, HikariDataSource replicaDataSource) {
    var routing = new ReadWriteRoutingDataSource();
    routing.setTargetDataSources(Map.of("primary", primaryDataSource, "replica", replicaDataSource));
    routing.setDefaultTargetDataSource(primaryDataSource);
    routing.afterPropertiesSet();
    return new LazyConnectionDataSourceProxy(routing);    // required: defers getting the connection
}
// update(): ... PrimaryPin.pinFor(Duration.ofSeconds(5)); return ProfileView.from(saved);
```

`JpaTransactionManager` grabs a connection at the start of the transaction, before the `readOnly` flag is set; the lazy proxy defers it until the first SQL statement.

::::deep[Measuring lag, failover, and why a replica isn't a backup]
- **Measuring lag in MySQL**: `SHOW REPLICA STATUS` → `Seconds_Behind_Source`, which can read 0 while the I/O thread is still behind the source (it only compares against events already received) and `NULL` when replication is stopped. Safer: a heartbeat table (pt-heartbeat) where the primary writes `NOW(6)` every second. **PostgreSQL**: `pg_stat_replication` on the primary (lag in bytes and time), `pg_last_wal_replay_lsn()` on the standby.
- **Failover**: detect (several components must agree) → pick the candidate with the newest GTID/LSN (async can lose transactions) → **fence** the old primary's write access first, or you get **split-brain** → redirect clients (DNS, VIP, proxy; mind the JVM DNS cache) → rebuild the old primary as a replica (`pg_rewind`). Tools: Patroni, Orchestrator, RDS Multi-AZ, Aurora.
- **A replica isn't a backup**: a `DELETE` without `WHERE` reaches replicas within milliseconds. A backup is a snapshot plus logs for restoring to a specific second.
- **Routing in a proxy** (ProxySQL, Pgpool-II, a cloud reader endpoint) needs no code changes but doesn't know "this user just wrote"; usually the proxy routes coarsely and the app decides when the primary is mandatory.
- **Multi-primary** must resolve write conflicts (last-write-wins silently loses data; certification forces retries); most systems choose one primary + replicas.
::::

## 4. Working with AI

**Delegate to AI:** the routing DataSource, the primary-pinning filter, Testcontainers tests with a real replica to observe lag.

**Check yourself:**

- [ ] `LazyConnectionDataSourceProxy` is in place; logs confirm `readOnly` really goes to a replica.
- [ ] Screens right after a write read the primary or use the data just written.
- [ ] Every "check then write" runs on the primary in one transaction, with `UNIQUE` or a lock.
- [ ] Lag alerts use a heartbeat, not just `Seconds_Behind_Source`.

## 5. Exercises

### Exercise 1: Choose where three screens read from

Primary + 2 replicas, p99 lag 800 ms. (a) "My orders" right after placing an order. (b) The public product list. (c) An API checking a coupon still has uses left before applying it. AI suggests "every GET reads a replica". What do you choose?

::::deep[Solution to Exercise 1]
- **(a)** Read-your-writes is mandatory: pin the user to the primary for 3–5 seconds after ordering (a few × p99 lag), or return the order in the place-order response.
- **(b)** A replica, even a cache/CDN for tens of seconds.
- **(c)** "Reading to decide a write": decrement on the primary in the same transaction: `UPDATE coupon SET used = used + 1 WHERE code = ? AND used < max_uses`, checking the row count. A replica is wrong even at zero lag.
::::

### Exercise 2: Read a minutes-of-lag incident

Every night at 1 a.m. PostgreSQL replica lag climbs to 4 minutes and "transaction history" shows missing data; by morning it's fine. At the same time a job runs `UPDATE ledger SET archived = true WHERE created_at < now() - interval '1 year'` as one transaction. Separately, reports on the standby are sometimes cancelled with "canceling statement due to conflict with recovery". Diagnose and fix.

::::deep[Solution to Exercise 2]
- **Lag**: a transaction updating millions of rows produces WAL faster than the standby's single replay process can apply it. Fix: batch the job (a few thousand rows per transaction, pauses between batches), watching lag and pausing above a threshold.
- **Cancelled reports**: long queries on a hot standby conflict with WAL being applied; the standby waits up to `max_standby_streaming_delay` (30 seconds) and then cancels. Choose: a dedicated reporting replica with a larger delay, or `hot_standby_feedback` (at the cost of the primary keeping dead tuples longer, so tables bloat).
- **History page**: pin to the primary after new transactions, or show "data as of ..." when lag exceeds a threshold.
::::

## Summary

- Replicas scale reads, not writes; asynchronous by default, so they lag.
- Read-your-writes: read the primary after writing, pin for a few seconds, or route by LSN/GTID.
- Reading to decide a write always happens on the primary, in the same transaction.
- Spring: a routing DataSource + `LazyConnectionDataSourceProxy`.
- Failover needs fencing; a replica isn't a backup.

Further reading: [Sharding: choosing a shard key and resharding](/en/posts/sharding-chon-shard-key-va-resharding).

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
