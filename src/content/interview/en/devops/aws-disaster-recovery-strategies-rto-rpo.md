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

RTO is how long until you're running again; RPO is how much data you may lose. Pick the cheapest strategy that still meets both numbers.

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

## 1. Choosing a DR strategy by RPO and RTO

Lose the region at 13:00 with the last snapshot at 2:00, and 11 hours of orders are gone. If that is acceptable, backup & restore is enough: AWS Backup copies to another region and Terraform rebuilds the system.

If you may lose only a minute of data, the DB has to replicate continuously, through an RDS cross-region read replica or Aurora Global Database, with S3 Cross-Region Replication for files. The app is off: this is pilot light, for an RTO around 30 minutes.

To be back within minutes, keep a small ASG running in the second region (warm standby). Multi-site runs two full regions at once, worth it only when almost no downtime is allowed.

## 2. Failing over to the second region

Promote the replica to primary and note the time, to reconcile writes that never made it across. Scale the app up, then move traffic with Route 53 failover routing, triggered by a health check or by the on-call person following a runbook.

No step should need an API in the region that is down.

## 3. Problems a DR drill usually finds

- The backup won't restore, or the second region lacks the KMS access to decrypt it.
- Quotas in the second region are too low to launch enough machines.
- Secrets, AMIs and ECR images exist only in the primary region.

## Follow-up questions

- **Is Multi-AZ DR?** No, it covers losing one AZ, not a whole region.
- **What about data deleted by mistake?** The replica copies the delete too; you need point-in-time restore.
- **Trap:** Picking multi-site for an internal system means paying about double for an RTO nobody needs.
