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

RDS is a database that AWS operates: backups, patching and failover are built in. Multi-AZ gives you a machine to take over when the primary dies; a read replica takes some of the read load.

```mermaid
flowchart LR
  A["App"] --> P["Primary (AZ-a)"]
  P -->|"synchronous"| S["Standby (AZ-b)"]
  P -->|"asynchronous"| R["Read replica"]
  A -.->|"read queries"| R
```

**3 points to say:**

1. Multi-AZ gives HA, a replica gives more reads.
2. The standby of a Multi-AZ instance takes no queries.
3. A replica lags, so reads may be stale.

## 1. RDS vs self-managed PostgreSQL on EC2

Postgres on EC2 runs right away; the work comes after that. You schedule backups and test restores, apply patches, build a standby, write the failover procedure and set up monitoring. In return you control the whole machine and can install any extension.

RDS takes most of that off your hands. You can't SSH in, and extensions come from an allowed list. A small team should pick RDS or Aurora, unless it depends on an extension RDS doesn't offer.

## 2. Failover: Multi-AZ vs read replica

With Multi-AZ, every commit is written synchronously to a standby in another AZ. If the primary fails, RDS points the endpoint's DNS at the standby by itself, usually within one to two minutes, and the app keeps the same connection string.

With only a read replica, someone has to promote it by hand. It receives data asynchronously, so the last few transactions may not have made it across.

## 3. Moving report queries to a read replica

In Spring Boot, define two datasources: writes go to the primary, reports and search read from the replica. Right after a write, read from the primary, because the replica may not have the row yet.

## Follow-up questions

- **What saves you from a wrong `DELETE`?** Point-in-time restore, which creates a new instance and leaves the old one alone. The standby and replicas have already copied the mistake.
- **What must the app do during failover?** Retry, and let the pool drop old connections and open new ones through the updated DNS.
- **How is a Multi-AZ DB cluster different?** It has one writer and two readable standbys, with faster failover.
- **Trap:** Feeling safe about HA because there is a replica. If the primary dies at midnight, the app stays down until someone wakes up and promotes it.
