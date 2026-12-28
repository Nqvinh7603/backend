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
  why: "Replicas copy the bad `DELETE` within milliseconds, so you cannot recover from them. Only a full backup plus continuous log can restore to the exact moment before the incident."
  wrong:
    - "The replica replayed the `DELETE` almost at once, so its data is gone too."
    - "A healthy replica lags by milliseconds to seconds; only a deliberately delayed replica would still have the data."
    - "A committed transaction can no longer be rolled back; that is what durability means."
---

## Short answer

Failover: several nodes confirm the primary is dead, the old primary is blocked (fencing), the freshest replica is promoted, clients are redirected. Replicas also copy a mistaken delete, so they can't replace backups.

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

## 1. Fence the old primary before promoting a replica

A health check calls the primary and times out. The primary may be dead, or it may only have lost its network and still be accepting writes. Promote a replica now and you risk two primaries (split-brain). The right order is:

1. Several nodes agree that the primary is dead, for example Patroni with etcd or a managed service.
2. Power off the old primary or revoke its write access.
3. Promote the freshest replica and redirect clients to it.

With asynchronous replication, the last few writes may be lost.

## 2. PITR restores to just before a mistaken DELETE

At 10:00 someone runs a `DELETE` without its `WHERE`. The replica receives it within milliseconds, so the data is gone there too. You have to restore the latest full copy and replay the log up to just before 10:00, which is PITR (point-in-time recovery).

PostgreSQL uses pgBackRest and a WAL archive with `recovery_target_time`; MySQL uses XtraBackup and `mysqlbinlog --stop-datetime`.

## 3. RPO and RTO set the backup schedule

RPO is how much data you may lose: ship the log every 5 minutes and you can lose up to about 5 minutes. RTO is how long you may be down, including the restore and the log replay. For a shorter RTO, take full copies more often.

## Follow-up questions

- **How do you protect backups from ransomware?** Keep them in another account and turn on object lock so nobody can delete them.
- **Can a replica deliberately kept 1 hour behind replace backups?** No. If you notice after more than an hour, the mistake has been copied too.
- **Trap:** Skipping backups because there are two replicas. Replicas help when a machine fails, but both of them will replay a mistaken delete.
