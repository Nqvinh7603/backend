---
status: hidden
title: "Disaster recovery on AWS: backup & restore, pilot light, warm standby or multi-site? How do you choose by RTO and RPO?"
level: senior
access: max
order: 1510
subtopic: aws-deep
tags: [aws, disaster-recovery, rto, rpo, availability]
posts: [thiet-ke-dr-tren-aws-rto-rpo]
related: [aws-multi-az-high-availability, aws-rds-multi-az-vs-read-replica, availability-99-5-to-99-95]
quiz:
  question: "Requirement: if a region dies, be back in 30 minutes, lose at most 1 minute of data, on a moderate budget. Best strategy?"
  options:
    - "Backup & restore: daily snapshots copied to another region"
    - "Pilot light: DB replicated continuously to a second region, app built on demand"
    - "Multi-site active/active across two regions"
    - "Multi-AZ inside one region is enough"
  answer: 1
  why: "A 1-minute RPO needs continuous replication; daily snapshots miss it. A 30-minute RTO leaves time to build the app with IaC in the second region, so you needn't pay for a second running copy. Multi-AZ doesn't survive a region loss."
  wrong:
    - "Daily snapshots can lose up to 24 hours of data, far from a 1-minute RPO; a restore also rarely fits in 30 minutes."
    - "It meets both RTO and RPO, but you pay for two full regions, overkill for a 30-minute target on a moderate budget."
    - "Multi-AZ survives the loss of one AZ. When the region goes, all its AZs go with it."
---

## Short answer

**RTO** is how long until you're running again; **RPO** is how many minutes of data you may lose. The four strategies run from cheap and slow to expensive and fast. Pick the **cheapest one that still meets** the RTO/RPO the business signed off.

| Strategy | What the second region has | Rough RTO / RPO |
|---|---|---|
| Backup & restore | backups only | hours / hours |
| Pilot light | replicated DB, app off | tens of minutes / minutes |
| Warm standby | a small running copy | minutes / seconds |
| Multi-site | full copy taking traffic | near 0 / near 0 |

**3 points to say:**

1. The business sets RTO and RPO first.
2. The cheapest option that meets them.
3. No drill, no DR.

## 1. When does each fit?

Like backup power: a box of candles (backup), a generator not yet started (pilot light), a generator idling (warm standby), two live grids (multi-site).

- **Backup & restore**: AWS Backup copies to another region, rebuild with Terraform.
- **Pilot light**: an RDS cross-region read replica or Aurora Global Database, S3 Cross-Region Replication.
- **Warm standby**: an ASG in the second region at a small min, scaled up after failover.

## 2. How does failover work?

- Route 53 **failover routing** with health checks, or a person following a runbook.
- Promote the replica to primary; note the time to reconcile lost writes.
- Don't depend on the failing region's control APIs: prepare everything in the second region ahead.

## 3. Traps that break DR

- Never test-restored: broken backups or missing KMS access in the second region.
- Low quotas in the second region, so no capacity when needed.
- Secrets, AMIs and ECR images only in the primary region.

## Follow-up questions

- **Is Multi-AZ DR?** No; it survives one AZ, not a region loss or an accidental delete.
- **What about deleted data?** Replication copies mistakes too; you need point-in-time restore and locked backups.
- **Trap:** multi-site for an internal system, paying double for an RTO nobody needs.
