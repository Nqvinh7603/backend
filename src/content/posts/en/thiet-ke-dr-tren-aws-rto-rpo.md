---
status: hidden
title: "Designing DR on AWS: RTO, RPO and the 4 strategies"
description: "Choose a disaster recovery strategy on AWS by RTO and RPO: backup & restore, pilot light, warm standby and multi-site; the services behind each, failover with Route 53, and the reasons DR fails when you need it."
date: 2026-12-11
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [aws, disaster-recovery, availability, rto, rpo]
---

:::summary
```mermaid
flowchart TD
  B["Business: RTO, RPO, budget"] --> C{"RPO under a few minutes?"}
  C -->|"no"| BR["Backup & restore"]
  C -->|"yes"| R{"RTO under a few minutes?"}
  R -->|"no"| PL["Pilot light"]
  R -->|"yes"| W{"RTO near zero?"}
  W -->|"no"| WS["Warm standby"]
  W -->|"yes"| MS["Multi-site"]
```

- **RTO**: how long until you're running again. **RPO**: how many minutes of data you may lose.
- Four strategies, from cheap and slow (backup & restore) to expensive and fast (multi-site).
- Pick the **cheapest one that still meets** the numbers the business signed, not the fanciest.
- Multi-AZ survives one AZ; it is **not** DR for a region loss or an accidental delete.
- Untested DR is no DR: test-restore at least every quarter.

**Read on if:** your boss asks "what if the Singapore region goes down?" and you have no numbers to answer with.
:::

## 1. The problem

An online shop runs in one region with RDS Multi-AZ and one manual snapshot a day; automated backups (point-in-time recovery) are off. Someone deletes the orders table: Multi-AZ replicates the delete, restoring the snapshot takes 4 hours, and 18 hours of orders are lost. Nobody had ever tried a restore.

## 2. Key idea

DR is like a hospital's power-cut plan. A small clinic keeps candles; a big hospital keeps a generator running. The question isn't "which is best" but "how long an outage is acceptable, and what will we pay for that".

| Strategy | What the second region has | Rough RTO / RPO | Extra cost |
| --- | --- | --- | --- |
| Backup & restore | copied backups | hours / hours | lowest |
| Pilot light | replicated DB, app off | tens of minutes / minutes | second DB |
| Warm standby | a small running copy | minutes / seconds | DB + a few machines |
| Multi-site | full copy taking traffic | near 0 / near 0 | close to double |

### 2.1 Which services does each use?

- **Backup & restore**: AWS Backup copies to another region; Terraform rebuilds everything.
- **Pilot light**: an RDS cross-region read replica or Aurora Global Database; S3 Cross-Region Replication.
- **Warm standby**: add an ASG or ECS service in the second region at a small size.
- **Multi-site**: Route 53 latency routing, DynamoDB global tables or a write design that avoids conflicts.

### 2.2 How do you choose?

| Use when | Don't use when |
| --- | --- |
| Pilot light: RPO in minutes, RTO in tens of minutes, moderate budget | it's an internal tool that can wait half a day |
| Multi-site: every minute down costs a lot | the team can't yet handle duplicate writes across regions |

### 2.3 What do interviewers push on?

- **A failover that depends on the failed region**: editing DNS records by hand needs the Route 53 control plane, which runs in us-east-1. Prefer failover records with health checks set up in advance: they switch on the data plane, with no API call.
- **Split brain**: if the old region comes back still accepting writes, two primaries diverge. Fence the old one (stop the app, block writes) before you promote.
- **Failing back**: after a promote, the old primary is stale. Rebuild it as a replica of the new primary, let it catch up, switch in a planned window, and reconcile writes that never replicated.
- Trade-off: a tighter RPO means synchronous or near-synchronous replication, paid for in write latency and money.

## 3. A sample failover runbook

```text
# Pilot light: ap-southeast-1 is down, move to ap-southeast-2
1. Confirm a region-level outage (AWS Health, several AZs failing)  # don't fail over for one AZ
2. Promote the read replica in ap-southeast-2 to primary           # note the time, reconcile later
3. terraform apply -var="dr_active=true" in envs/dr                 # build ECS, ALB from code
4. Check /actuator/health, run an order-placing smoke test
5. Route 53: switch the failover record to the second region's ALB # low TTL set in advance
6. Tell customers, watch errors and latency for the first hour
```

Other platforms: GCP and Azure have the same four levels; service names differ, the thinking is identical.

## 4. Working with AI

**Delegate to AI:** drafting a runbook from an infrastructure diagram, generating Terraform for the second region, estimating each strategy's cost.

**Check yourself:**

- [ ] RTO and RPO are numbers the business signed, written down.
- [ ] A backup was test-restored into the second region this quarter, with the time measured.
- [ ] ECR images, secrets, AMIs and KMS keys all exist in the second region.
- [ ] EC2 and RDS quotas in the second region cover real load.

## 5. Exercises

### Exercise 1: Choose between two AI designs

A clinic booking system: RTO 1 hour, RPO 5 minutes, DR budget at most 20% of current cost. The AI proposes (A) multi-site active/active, or (B) RDS snapshots every 4 hours copied to another region. Which do you pick?

::::deep[Solution to Exercise 1]
- (A) meets the numbers but nearly doubles the cost, over budget; writing in two regions also needs appointment-conflict handling.
- (B) is cheap but its RPO is up to 4 hours, missing 5 minutes.
- Pick **pilot light**: Aurora Global Database or an RDS cross-region replica (RPO seconds to minutes), app rebuilt with Terraform within the 1-hour RTO. What would change the choice: an RTO of a few minutes moves you to warm standby.
::::

## Summary

- Fix RTO, RPO and budget first, then choose the strategy.
- Four levels: backup & restore, pilot light, warm standby, multi-site.
- Replication copies mistakes; accidental deletes need point-in-time restore.
- No drill, no DR.

## Useful phrases for interviews

- "Our RTO is one hour and our RPO is five minutes."
- "An RPO of minutes needs continuous replication, not snapshots."
- "We run a pilot light in a second region and rebuild the app with Terraform."
- "Failover is a replica promotion plus a Route 53 change."
- "We run a DR game day every quarter."

---

Self-compiled notes from official documentation and hands-on practice.
