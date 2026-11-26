---
title: "How do you fail over correctly when the primary dies, and why don't replicas replace backups + PITR?"
level: senior
access: pro
order: 1250
tags: [failover, backup, pitr, replication]
posts: [replication-primary-replica-va-tach-doc-ghi]
related: [primary-replica-replication-lag, read-your-writes-replica-routing-spring, acid-vs-base-cap-database]
---

## Short answer

A correct failover: confirm the primary is dead from several sources, pick the most up-to-date replica, fence the old primary, promote, move clients to the new primary, then rebuild the old primary as a replica. The main risks are losing unreplicated transactions (RPO > 0 with async) and split-brain. A replica is not a backup because it copies mistakes too: a `DELETE` without `WHERE` reaches the replica in milliseconds. A backup = periodic full copies + continuous logs (WAL/binlog) to restore to an exact moment (PITR).

## Deep dive

### Failover

- **Detection**: never rely on one health check; use a quorum (Patroni + etcd, Orchestrator, a managed service).
- **Fencing** before the new primary takes writes: power off (STONITH), revoke the etcd lease, remove the VIP. The old primary may merely be network-isolated and still accepting writes.
- **Clients**: DNS TTL, the JVM DNS cache (`networkaddress.cache.ttl`), pools holding connections to the dead primary. Use a stable endpoint (proxy/VIP) and a sensible `maxLifetime`.
- If you need RPO = 0, use semi-sync/sync replication; rehearse failovers regularly.

### Backup and PITR

- PostgreSQL: `pg_basebackup` (or pgBackRest) + WAL archiving, restore and set `recovery_target_time` just before the incident.
- MySQL: XtraBackup + `mysqlbinlog --stop-datetime`.
- **RPO** (acceptable data loss) drives how often logs are shipped off-host; **RTO** (acceptable time to recover) drives full-backup size, replay speed, and sometimes disk snapshots or a delayed replica.
- A backup that has never been test-restored is not a backup.

### Replication logs

MySQL binlog: STATEMENT (compact but wrong for non-deterministic statements like `UUID()`, `UPDATE ... LIMIT`), ROW (always correct, the basis of CDC; default since 8.0), MIXED. PostgreSQL physical streaming ships page-level WAL: an identical copy of the whole cluster, same major version; logical replication ships row changes for selected tables and works across versions — useful for low-downtime upgrades.

## Tips & follow-ups

- Follow-up: "What are your system's RPO/RTO?" — give concrete numbers and how you measure them.
- Senior point: store backups in another account/region, immutable (object lock), against ransomware and accidental deletion.
- A delayed replica (1 hour behind) is a fast safety net for human error, not a backup replacement.
- **Common misconception:** two replicas are enough to keep data safe.
