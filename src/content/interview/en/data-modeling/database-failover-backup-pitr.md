---
title: "How do you fail over correctly when the primary dies, and why don't replicas replace backups + PITR?"
level: senior
access: pro
order: 530
subtopic: replication-ha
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
---

## Short answer

**Correct failover** = confirm death by quorum, **fence** the old primary, promote the most up-to-date replica, redirect clients. **A replica is not a backup**: it copies mistakes too; a backup is **full + log** to restore with **PITR**.

```mermaid
flowchart TD
  D["Quorum confirms<br/>primary dead"] --> F["Fence old primary"]
  F --> P["Promote freshest<br/>replica"]
  P --> C["Redirect clients"]
  C --> R["Old primary<br/>becomes replica"]
```

**3 points to say:**

1. Failover risks: async replication can **lose writes** (RPO > 0) and **split-brain**, hence **fencing**.
2. **Replicas copy mistakes** (a wrong `DELETE`); a backup = **periodic full + continuous log**, restored to an exact moment (**PITR**).
3. **RPO/RTO** drive the backup design; a backup never **test-restored** is not a backup.

## 1. What are the failover steps?

1. **Detect with a quorum**, not a single health check: Patroni + etcd, Orchestrator, a managed service.
2. **Pick the most up-to-date replica**.
3. **Fence** before the new primary takes writes: power off (STONITH), revoke the etcd lease, remove the VIP. The old primary may just be network-isolated and still accepting writes.
4. **Promote** and **move clients**.
5. **Rebuild** the old primary as a replica.

## 2. What makes moving clients hard?

- **DNS TTLs** and the JVM DNS cache (`networkaddress.cache.ttl`).
- **Pools holding old connections** to the dead primary.
- Use a stable endpoint (proxy/VIP) and a sensible `maxLifetime`.

## 3. Why is a replica not a backup?

A `DELETE` without `WHERE` reaches the replica **within milliseconds**. Real backups:

| Database | How |
|---|---|
| PostgreSQL | `pg_basebackup` or pgBackRest + WAL archive; restore and set `recovery_target_time` just before the incident |
| MySQL | XtraBackup + `mysqlbinlog --stop-datetime` |

## 4. What do RPO and RTO decide?

- **RPO** (how much data you can lose): how often logs are shipped off; RPO = 0 needs semi-sync/sync replicas.
- **RTO** (how long recovery may take): full-backup size, replay speed; sometimes disk snapshots or a delayed replica.

## Follow-up questions

- **What are your RPO/RTO?** Give numbers and how you measure them; rehearse failover regularly.
- **How do you guard against ransomware and accidental deletes?** Backups in another account/region, immutable (object lock); a delayed replica (1 hour behind) is a quick safety net, not a backup.
- **Trap:** "Two replicas make the data safe." Replicas don't protect against user mistakes.

::::deep[Binlog formats and PostgreSQL's two replication types]
MySQL binlog has three formats: STATEMENT (compact but wrong for non-deterministic statements like `UUID()`, `UPDATE ... LIMIT`), ROW (always correct, the basis for CDC; default since 5.7.7), MIXED. PostgreSQL physical streaming ships page-level WAL: an exact copy of the whole cluster, same major version required. Logical replication ships row changes for selected tables and works across versions, so it's used for low-downtime upgrades.
::::
