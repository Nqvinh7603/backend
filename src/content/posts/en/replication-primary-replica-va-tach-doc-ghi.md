---
title: "Primary–replica replication and read/write splitting: replication lag, read-your-writes and failover"
description: "You change your name, reload, and still see the old one, because the page read from a copy that hadn't caught up. When a replica is fine, when you must ask the primary, how to set it up in Spring, and what happens when the primary dies."
date: 2026-11-19
area: system-design
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [replication, read-replica, replication-lag, failover, read-your-writes]
---

:::summary
Replicas share the read load, do nothing for the write load, and are always slightly behind the primary. Someone who has just written should read the primary, or a replica that has caught up with that write. Reading in order to decide whether to write always belongs on the primary.
:::

::::sheet
### Replicas share the primary's read load
The **primary** takes every write, and a **replica** is a copy that serves reads. A typical web app is 90–95% reads, so adding two replicas nearly triples its read capacity.

- Read load is spread without schema changes
- A copy on another machine is ready for failover
- Reports and backups stay off the primary
- If writes are the bottleneck, you need sharding

### The primary sends WAL or binlog to replicas
The primary writes changes to a sequential log, and replicas pull it and apply it in order. A log position is identified by a GTID (MySQL) or an LSN (PostgreSQL).

```mermaid
flowchart TD
  A["App writes"] --> P["Primary commits"]
  P --> L["binlog or WAL"]
  L -->|"asynchronous"| R["Replica replays"]
  R --> Q["App reads normally"]
```

### Synchronous and asynchronous replication
When the primary waits for replicas, a failover loses less data. In return, commits are slower and can hang when a replica fails.

| Mode | Commit returns when | Data loss |
| --- | --- | --- |
| Asynchronous | Primary wrote its log | Possible |
| MySQL semi-sync | One replica received the log | Unlikely |
| PG `remote_apply` | Standby applied it | Unlikely, visible at once |

### Replication lag and read-your-writes
**Replication lag** is usually under a second but can reach minutes. **Read-your-writes** means that people who have just written must see their own change.

| Option | Trade-off |
| --- | --- |
| Read the primary after writing | Easy, but often forgotten on the next screen |
| Pin to the primary for 5 s | Wrong when lag is longer than 5 s |
| Wait for a replica to reach the LSN/GTID | Exact, must remember the write's position |

### Read/write routing in Spring Boot
Transactions with `readOnly = true` go to a replica, the rest to the primary. Wrap the routing in `LazyConnectionDataSourceProxy`, because Spring takes the connection before the read-only flag is set.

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
Stop the old primary from writing (fencing), promote the replica with the newest log, then point clients at it. Without fencing you can end up with two primaries accepting writes, which is called split-brain.

- Several components confirm that the primary is dead
- Transactions that reached no replica are lost
- The old primary rejoins as a replica via `pg_rewind`

### Remember
- Replicas add read capacity, not write capacity.
- Semi-sync doesn't remove replication lag.
- Read the primary by default, and a replica only where stale data is fine.
- A replica can't replace a backup, because `DROP TABLE` replicates too.
### Interview points
- How do you keep read-your-writes? → Read the primary after a write, or wait for the LSN/GTID.
- How do async and semi-sync differ? → Semi-sync waits for one replica to receive the log.
- When do more replicas not help? → When writes are the bottleneck; then you need sharding.
### Common mistakes
- Checking duplicate email or stock on a replica, then writing to the primary.
- Forgetting `LazyConnectionDataSourceProxy`, so every transaction still hits the primary.
- Failing over without fencing, leaving two primaries accepting writes.
::::

A team adds two replicas and sends every `@Transactional(readOnly = true)` method to them. The main database gets much lighter. The next day there are two bug reports. Someone changed their name, the page reloaded with the old one, and pressing F5 fixed it. And there are two accounts with the same email, although the code checks before creating one.

Both involve reading from a replica, but they need two different fixes.

## Replication lag: replicas are always behind the primary

The primary takes every write and records it in a sequential log (WAL in PostgreSQL, binlog in MySQL). Replicas pull the log and apply it in the same order. By default the primary reports a commit right away without waiting for them. The delay between the commit and the data arriving on a replica is called replication lag. It's usually under a second, but one `UPDATE` over a few million rows can push it to minutes.

You can make the primary wait. MySQL semi-sync waits until one replica has received the log, so losing data when the primary dies becomes unlikely. Receiving the log is not the same as applying it, though, so the person who changed their name may still see the old one. PostgreSQL with `synchronous_commit = remote_apply` waits until the standby has applied it, and every commit gets slower for it.

Every replica has to apply every write, so adding replicas does nothing when writes are your bottleneck.

## Read-your-writes: read the primary right after a write

```mermaid
flowchart LR
  App["Application"] -->|"writes"| P[("Primary")]
  App -->|"normal reads"| R1[("Replica 1")]
  App -->|"reads right after a write"| P
  P -->|"binlog / WAL, asynchronous"| R1
  F{"Primary dead?"} -->|"promote"| R1
  F -.->|"fencing"| P
```

The name bug has three fixes. The simplest is for the API to return the profile it just saved, so nothing needs reading again. When other pages show the name too, pin this user to the primary for a few seconds after each write, meaning all their reads in that window go to the primary. Choose a time several times longer than the p99 lag. I'd try this first because no query has to change, but it fails when lag is longer than the time you picked.

The most precise way is to remember the log position of the write and only read from a replica that has applied the log up to that point. You used to have to track each replica yourself. PostgreSQL 19 has a command for it, `WAIT FOR LSN '0/0306EE20'`, which you run on the standby: it waits until the data has arrived, and then you read. Set a `TIMEOUT`, because by default it waits forever.

## Preventing duplicate emails: UNIQUE on the primary

Neither pinning nor waiting fixes the duplicate accounts. Even with zero lag, two sign-up requests running side by side both read "no such email" and both write. A read that decides a write has to be in the same transaction as that write, on the primary, and the database must be able to stop the second write with a `UNIQUE` constraint, a conditional `UPDATE`, or a row lock. Stock, balances and remaining coupon uses all belong in this group.

## Read/write splitting in Spring Boot: AbstractRoutingDataSource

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
```

Leave out `LazyConnectionDataSourceProxy` on the last line and everything still runs, with no error, and every query still goes to the primary. The reason is that Spring takes a connection as soon as the transaction opens, before the `readOnly` flag is set. This wrapper waits until the first SQL statement.

If you don't need pinning, you can skip the routing class: since Spring 6.1.2 the same wrapper has `setReadOnlyDataSource(replica)`. Either way, turn on logging once and check that reads really go to the replica.

## Failover: fence the old primary, then promote a replica

When the primary dies, you have to promote the replica with the newest log. Before that, stop the old primary from writing, which is called fencing. Skip this step, and when the network comes back there are two primaries accepting writes, the data splits into two branches, and joining them is very hard. Patroni or your cloud's database service already does this whole sequence, so don't script it yourself. With asynchronous replication the last few transactions may be lost, so tell the business side in advance.

You still need backups after adding replicas. If someone runs a `DELETE` without `WHERE`, the replicas repeat it a few milliseconds later.

## Exercises

### Exercise 1: Choose primary or replica for three APIs

One primary, two replicas, p99 lag of 800 ms. (a) The "my orders" page right after placing an order. (b) The public product list. (c) An API that checks whether a coupon has uses left before applying it. The AI suggests that every `GET` reads a replica. What do you choose?

::::deep[Solution to Exercise 1]
(a) Pin the user to the primary for 3 to 5 seconds after ordering, or return the new order in the response.

(b) Read a replica, or even cache it for some tens of seconds.

(c) This is a read that decides a write. Take the use directly on the primary: `UPDATE coupon SET used = used + 1 WHERE code = ? AND used < max_uses`, then look at the number of rows changed. Reading a replica is wrong even with zero lag.
::::

### Exercise 2: PostgreSQL standby lag reaches 4 minutes every night

Every night at 1 a.m. the lag of a PostgreSQL standby climbs to 4 minutes and the transaction history page is missing data; by morning all is well. At the same hour a job runs `UPDATE ledger SET archived = true WHERE created_at < now() - interval '1 year'` in one transaction. Reports on the standby are also cancelled now and then with "canceling statement due to conflict with recovery". What is going on, and how do you fix it?

::::deep[Solution to Exercise 2]
The job changes millions of rows and produces WAL faster than the standby can apply it. Split it into batches of a few thousand rows with a pause in between, and stop to wait when lag passes a limit.

Reports are cancelled because a long query conflicts with WAL that needs applying. The standby waits at most `max_standby_streaming_delay` (30 seconds by default) and then cancels the query. Set up a separate standby for reports with a longer wait, or turn on `hot_standby_feedback` and accept that the primary keeps old rows longer, so tables grow.

For the history page, pin to the primary after a new transaction, or show "data up to..." when lag is high.
::::

## Useful phrases for interviews

- "Replicas scale reads, not writes; every replica replays every write."
- "With asynchronous replication, failover can lose the last few commits, so our RPO isn't zero."
- "Semi-sync only waits for the replica to receive the transaction, not to apply it."
- "We pin the user to the primary for a few seconds after a write to keep read-your-writes."
- "Any read that decides a write has to run on the primary, in the same transaction."
- "The routing DataSource needs a lazy connection proxy, otherwise the connection is taken before the read-only flag is known."
- "Fencing the old primary is what prevents split-brain."
- "A replica isn't a backup; deletes replicate in milliseconds."
