---
status: hidden
title: "How do you fail over correctly when the primary dies, and why don't replicas replace backups + PITR?"
level: senior
access: pro
order: 530
subtopic: replication-ha
tier: extended
tags: [failover, backup, pitr, replication]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, read-your-writes-replica-routing-spring, acid-vs-base-cap-database]
quiz:
  question: "At 10:00 someone accidentally runs `DELETE FROM orders` with no `WHERE`. You have 2 healthy replicas. How do you recover?"
  options:
    - "Promote a replica to primary, since the replica still has the data"
    - "Copy data from the slowest replica, since replicas always lag by hours"
    - "Restore the full backup and replay the log up to just before 10:00 (PITR)"
    - "Roll back that transaction on the primary even though it committed"
  answer: 2
  why: "Replicas copy the bad `DELETE` within milliseconds, so they cannot save you. Only a full backup plus continuous log can restore to the exact moment before the incident."
  wrong:
    - "The replica replayed the `DELETE` almost at once, so its data is gone too."
    - "A healthy replica lags by milliseconds to seconds; only a deliberately delayed replica would still have the data."
    - "A committed transaction can no longer be rolled back; that is what durability means."
---

## Short answer

**Correct failover**: several nodes confirm the primary is dead, **fully block the old primary** (fencing), promote the freshest replica, redirect clients. **A replica is not a backup** because it copies mistakes too.

```mermaid
flowchart TD
  D["Quorum confirms<br/>primary dead"] --> F["Fence old primary"]
  F --> P["Promote freshest<br/>replica"]
  P --> C["Redirect clients"]
  C --> R["Old primary<br/>becomes replica"]
```

**3 points to say:**

1. Block the old primary first.
2. Backup = full copy + continuous log.
3. An untested restore isn't a backup.

## 1. What are the failover steps?

Like swapping drivers in a moving car: be sure the old driver has let go of the wheel before the new one takes it, or two people steer.
1. **Several nodes confirm** the primary is dead (Patroni + etcd, a managed service), not one health check.
2. **Fencing**: power off or revoke write access of the old primary; it may only have lost network and still accept writes (**split-brain**, two primaries).
3. Promote the freshest replica and redirect clients through a stable endpoint.

Asynchronous replication can **lose the last few writes**.

## 2. Why isn't a replica a backup?

A `DELETE` without `WHERE` reaches the replica **in milliseconds**. A real backup is **a periodic full copy + continuous log**; you restore the full copy and replay the log up to just before the incident (**PITR**, point-in-time recovery).
- PostgreSQL: pgBackRest + WAL archive, `recovery_target_time`.
- MySQL: XtraBackup + `mysqlbinlog --stop-datetime`.

## 3. What do RPO and RTO decide?

- **RPO**: how much data you may lose; it decides how often the log is shipped out.
- **RTO**: how long you may be down; it decides full-copy size and replay speed.

## Follow-up questions

- **Protecting against ransomware?** Backups in another account/region, immutable (object lock).
- **Does a delayed replica (1 hour behind) replace backups?** No, it's only a quick safety net.
- **Trap:** "Two replicas keep our data safe." Replicas don't protect against user mistakes.
