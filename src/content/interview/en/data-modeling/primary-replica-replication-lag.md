---
title: "What is primary–replica replication, and what bugs does replication lag cause?"
level: junior
access: pro
order: 410
subtopic: replication-ha
tags: [replication, replica-lag]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [read-your-writes-replica-routing-spring, database-failover-backup-pitr, partition-vs-sharding]
---

## Short answer

The **primary** takes every write and ships its change log (binlog/WAL) to **replicas**, which replay it and serve reads. The goals: **scale reads**, have copies for **failover**, run reports/backups without touching the primary. **Replication lag** is the delay between a commit on the primary and the replica finishing the replay; during it, replica reads **see stale data**.

## 1. What bugs does lag cause?

- A user changes their avatar (written to the primary), the profile page right after reads a replica and **still shows the old one**; the user thinks it failed and retries.
- After creating an order, the detail page **returns 404**.

## 2. How do asynchronous and semi-synchronous differ?

| Mode | Commit returns when | Gain | Cost |
|---|---|---|---|
| Asynchronous (MySQL default, PostgreSQL streaming) | The primary has written it | Fast | Failover may lose the last few transactions |
| Semi-sync (MySQL) | At least one replica confirms it **received** the log | No loss of acknowledged transactions | One extra RTT per commit |

- Past `rpl_semi_sync_source_timeout`, MySQL **falls back to asynchronous**.
- PostgreSQL's equivalent: `synchronous_standby_names` + `synchronous_commit`.
- Semi-sync **doesn't remove read lag**: it waits for receipt, not replay.

## 3. What makes lag grow?

- **Big transactions** (deleting millions of rows, `ALTER TABLE`): the replica replays the whole block.
- **A single-threaded applier**, replicas weaker than the primary.
- **Long queries on a standby** blocking replay.

Lag jumping from 200 ms to 10 minutes at 2 a.m. is almost certainly **a batch job**: check the cron schedule, `SHOW REPLICA STATUS` or `pg_stat_replication.replay_lag`, then split the job into batches of a few thousand rows that pause when lag crosses a threshold.

## Summary

- The primary writes; replicas replay the log and serve reads.
- Lag = the window where replica reads are stale.
- Async can lose writes on failover; semi-sync doesn't but is slower.
- Semi-sync doesn't eliminate read lag.
- Big batches are the usual culprit; split them, pause when lag is high.

## Follow-up questions

- **How do you make sure users see their own writes?** Read-your-writes: return the written data, pin to the primary, or track LSN/GTID.
- **How do you monitor lag?** As an SLO (p99) with alerts; read routing must drop replicas lagging past a threshold.
- **Which pages should always read the primary?** Money flows and state that drives an immediate decision (payment, cart, balance); news pages, listings and reports can read replicas.
- **Trap:** "More replicas scale writes." Every replica replays every write, so write load doesn't drop.
