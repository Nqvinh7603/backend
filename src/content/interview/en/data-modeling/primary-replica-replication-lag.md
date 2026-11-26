---
title: "What is primary–replica replication, and what bugs does replication lag cause?"
level: junior
access: pro
order: 1020
tags: [replication, replica-lag]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [read-your-writes-replica-routing-spring, database-failover-backup-pitr, partition-vs-sharding]
---

## Short answer

The primary takes every write and ships its change log (binlog/WAL) to replicas, which replay it and serve reads. The goals: scale reads, keep a copy for failover, and run reports/backups without hurting the primary. Replication lag is the gap between the primary committing and the replica finishing replay; during that gap reads from the replica return stale data.

## Deep dive

### The classic bug

A user changes their avatar, the write hits the primary; the profile page right after reads from a replica and still shows the old picture, so the user thinks saving failed and clicks again. Similarly: create an order, get redirected to its detail page, see a 404.

### Asynchronous vs semi-synchronous

- **Asynchronous** (MySQL default, PostgreSQL streaming): commit returns as soon as the primary has written. Fast, but a failover can lose the last few transactions not yet shipped.
- **Semi-synchronous** (MySQL semi-sync): commit waits until at least one replica acknowledges *receiving* the log. Acknowledged transactions are not lost, at the cost of one RTT per commit; after `rpl_semi_sync_source_timeout` it silently falls back to async. The PostgreSQL equivalent is `synchronous_standby_names` + `synchronous_commit`.
- Semi-sync does **not** remove read lag, because it waits for receipt, not replay.

### Why lag spikes

Large transactions (deleting millions of rows, `ALTER TABLE`) that the replica must replay as one block, a single-threaded applier, a replica weaker than the primary, or long queries on a standby blocking replay. Lag jumping from 200 ms to 10 minutes at 2 a.m. is almost certainly a batch job: correlate with cron, check `SHOW REPLICA STATUS` or `pg_stat_replication.replay_lag`, then split the job into batches of a few thousand rows that pause when lag crosses a threshold.

## Tips & follow-ups

- Follow-up: "How do you guarantee users see their own writes?" → read-your-writes.
- Use primary–replica (or leader–follower) rather than master–slave.
- Senior point: treat lag as an SLO (p99) with alerts; read routing should eject replicas that lag past a threshold.
- **Common misconception:** adding replicas scales writes — every replica replays every write, so write load does not drop.
