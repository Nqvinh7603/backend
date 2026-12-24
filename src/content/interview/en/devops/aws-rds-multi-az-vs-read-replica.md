---
status: hidden
title: "How is RDS different from running Postgres yourself on EC2? Multi-AZ vs read replica?"
level: mid
access: pro
order: 1300
subtopic: aws
tags: [aws, rds, database, high-availability]
related: [db-migration-during-rolling-deploy]
quiz:
  question: "The RDS primary dies from a hardware fault and you want the app to switch to another machine within minutes by itself. Which setup does that?"
  options:
    - "One read replica, because it always has the latest data"
    - "Multi-AZ: a synchronous standby in another AZ with automatic failover"
    - "A nightly snapshot restored by hand"
    - "A bigger instance type for the primary"
  answer: 1
  why: "Multi-AZ writes synchronously to a standby in another AZ and fails over by switching the DNS endpoint. A read replica is asynchronous, so it lags and does not replace the primary by itself."
  wrong:
    - "A read replica is asynchronous, so it can lag, and it replaces the primary only after a manual promote."
    - "A manual restore takes long, is not automatic, and loses everything written after the snapshot."
    - "A bigger machine is still one machine: when its hardware fails, there is nothing to switch to."
---

## Short answer

RDS is a database that AWS operates: backups, patching and failover come built in, and you only care about schema and queries. **Multi-AZ** is for fault tolerance, a **read replica** is for spreading reads.

```mermaid
flowchart LR
  A["App"] --> P["Primary (AZ-a)"]
  P -->|"synchronous"| S["Standby (AZ-b)"]
  P -->|"asynchronous"| R["Read replica"]
  A -.->|"read queries"| R
```

**3 points to say:**

1. Multi-AZ gives HA, a replica gives more reads.
2. The standby of Multi-AZ instance takes no queries.
3. A replica lags, so reads may be stale.

## 1. RDS or self-managed on EC2?

- Self-managed: full control of OS and extensions, but you handle backups, patching, failover and monitoring.
- RDS: no SSH to the machine and extensions come from an allowed list, in exchange for far less operations work.
- Small teams usually pick RDS (or Aurora).

## 2. Multi-AZ vs read replica

| | Multi-AZ | Read replica |
|---|---|---|
| Purpose | fault tolerance | more read capacity |
| Replication | synchronous | asynchronous, with lag |
| Failover | automatic | manual promotion |

## 3. Using a replica in Spring Boot

Split two datasources: write to the primary, and send reports and search to the replica. Never read from the replica right after a write.

## Follow-up questions

- **How long does failover take?** Usually one to two minutes; the DNS endpoint switches, so the app must retry and the pool must reconnect.
- **How does restore work?** Point-in-time restore creates a new instance; it does not overwrite the old one. A wrong `DELETE` needs it too: the standby and replicas copy the mistake.
- **How is a Multi-AZ DB cluster different?** One writer and two readable standbys, with faster failover. A Multi-AZ instance has a standby you can't read from.
- **Trap:** "A replica means we have HA." A replica does not replace the primary by itself; HA is Multi-AZ's job.
