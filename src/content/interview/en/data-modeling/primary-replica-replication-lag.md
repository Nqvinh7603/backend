---
title: "What is primary–replica replication, and what bugs does replication lag cause?"
level: junior
access: pro
order: 510
subtopic: replication-ha
tags: [replication, replica-lag]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [read-your-writes-replica-routing-spring, database-failover-backup-pitr, partition-vs-sharding]
quiz:
  question: "A user changes their display name and gets success, but the profile page (read from a replica) shows the old name for a few seconds. Why?"
  options:
    - "The primary has not committed even though it reported success"
    - "Replication lag: the replica has not yet replayed the change from the primary"
    - "Semi-sync is off; with semi-sync, replica reads always see fresh data"
    - "The query cache on the primary still holds the old row"
  answer: 1
  why: "Replicas replay the log some time after the primary, and reads meanwhile see old data. Semi-sync only ensures the log reached the replica, not that it was applied, so it does not remove read lag."
---

## Short answer

The **primary** takes every write and ships its log (binlog/WAL) to **replicas**, which replay it and serve reads. **Replication lag** is that delay; while lagging, replica reads **see stale data**.

```mermaid
sequenceDiagram
  participant U as User
  participant P as Primary
  participant R as Replica
  U->>P: UPDATE new name, commit
  P-->>R: binlog/WAL, delayed
  U->>R: SELECT name
  R-->>U: old name
```

**3 points to say:**

1. The primary writes, replicas replay the log to **scale reads**, stand by for **failover**, and run reports/backups.
2. **Async** can lose writes on failover; **semi-sync** doesn't lose acknowledged commits (unless a timeout falls back to async) but adds one RTT, and **doesn't remove read lag**.
3. **Big batches** are the usual culprit: split them, pause when lag is high.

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

## Follow-up questions

- **How do you make sure users see their own writes?** Read-your-writes: return the written data, pin to the primary, or track LSN/GTID.
- **How do you monitor lag?** As an SLO (p99) with alerts; read routing must drop replicas lagging past a threshold.
- **Which pages should always read the primary?** Money flows and state that drives an immediate decision (payment, cart, balance); news pages, listings and reports can read replicas.
- **Trap:** "More replicas scale writes." Every replica replays every write, so write load doesn't drop.
