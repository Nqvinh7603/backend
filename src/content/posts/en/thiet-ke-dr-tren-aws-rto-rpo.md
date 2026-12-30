---
status: hidden
title: "Designing DR on AWS: RTO, RPO and the 4 strategies"
description: "An online shop deletes its orders table by mistake, spends 4 hours restoring and loses 18 hours of orders. How to get the two numbers RTO and RPO out of the business, pick one of four levels of standby on AWS that fits the budget, and what stops a region failover from working."
date: 2026-12-11
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [aws, disaster-recovery, availability, rto, rpo]
---

:::summary
Before choosing any service, ask the business two things: how long can we be down, and how many minutes of data can we lose. With those two numbers and a budget, pick the cheapest level that still meets them. Multi-AZ doesn't help when someone deletes data or a whole region is gone, and a standby that has never been rehearsed shouldn't be counted.
:::

An online shop runs in the Singapore region on RDS with Multi-AZ. Automated backups are off, and once a day somebody clicks to take a snapshot. One afternoon someone deletes the orders table by mistake, and Multi-AZ copies the delete to the standby at once. Restoring the snapshot takes 4 hours, and 18 hours of orders are gone for good. Turn on automated backups before discussing a second region, because only they can take you back to the minute before the delete.

## Ask for RTO and RPO before choosing AWS services

**Settle two numbers with whoever is responsible first: how long you can be down, and how much data you can lose.**

| | Question | In the accident above |
| --- | --- | --- |
| RTO | How long can we be down? | 4 hours |
| RPO | How many minutes of data can we lose? | 18 hours |

Everyone says "we can't lose anything" until they see the price. Once it is settled, write it down and have someone sign it.

## Four DR strategies on AWS, from cheap to expensive

**Pick the cheapest level that still meets the agreed RTO and RPO. Most mid-sized shops should start with pilot light.**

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

| Strategy | Ready in the second region | Back after | Data lost |
| --- | --- | --- | --- |
| Backup and restore | AWS Backup copies, rebuilt with Terraform | Hours | Since the last backup |
| Pilot light | A read replica or Aurora Global Database, app off | Tens of minutes | Seconds to minutes |
| Warm standby | The same, with a few app instances running | Minutes | Same as pilot light |
| Multi-site | Both regions serve customers | Near 0 | Near 0, but it needs a rule for when both sides write the same order |

For an internal tool, backup and restore is enough. Multi-site costs nearly twice as much, so choose it only when the losses from downtime are greater than that.

## A region failover runbook for pilot light

**Write down each step of the region failover beforehand, because during an outage everyone is in a hurry and steps get missed.**

```text
# Pilot light: ap-southeast-1 is down, move to ap-southeast-2
1. Confirm a region-level outage (AWS Health, several AZs failing)  # don't fail over for one AZ
2. Promote the read replica in ap-southeast-2 to primary           # note the time, reconcile later
3. terraform apply -var="dr_active=true" in envs/dr                 # raise ECS tasks from 0; the ALB already exists
4. Check /actuator/health, run an order-placing smoke test
5. Check that Route 53 now points to the second region's ALB (dig)  # health checks switch it, low TTL set in advance
6. Tell customers, watch errors and latency for the first hour
```

- Step 5 doesn't edit DNS by hand, because the Route 53 API runs in us-east-1 and may be unreachable in a big outage. A failover record with a health check still switches by itself, as long as the load balancer in the second region already exists.
- Don't keep the Terraform state bucket in Singapore. When Singapore is down, step 3 can't run.

## Common failures when failing over to the second region

**Rehearse every quarter, because what is missing in the second region only shows up when you actually run it.**

Often missing: the image was never copied to ECR there, a secret doesn't exist, a KMS key can't be used, the EC2 quota only allows a few machines. In the rehearsal, time it and write the measured number next to the signed one.

It is more dangerous when Singapore comes back while you are already writing to the new region. Two databases taking writes are very hard to merge:

1. Block writes on the old one before you promote the new one.
2. To go back, rebuild the old one as a replica of the new one, wait for it to catch up, and switch at an agreed hour.
3. Reconcile by hand the orders that hadn't been copied.

More questions on this topic are on the [DR interview page](https://steelreed.com/en/interview/devops/aws-disaster-recovery-strategies-rto-rpo/).

## Exercises

### Exercise 1: Choose a DR strategy from RTO, RPO and budget

A medical booking system needs an RTO of 1 hour and an RPO of 5 minutes, and DR may add at most 20% to today's cost. An AI offers two designs: (A) multi-site with both regions active; (B) an RDS snapshot every 4 hours, copied to another region. Which do you choose?

::::deep[Solution to Exercise 1]
Neither. (A) meets both numbers but costs nearly twice as much, and you also have to solve two regions accepting the same appointment. (B) is cheap but can lose up to 4 hours of data when only 5 minutes are allowed.

A pilot light fits: Aurora Global Database or an RDS cross-region replica keeps the data seconds to minutes behind, and Terraform brings the app up within the hour. Check that the second database fits inside the 20%, and monitor the replica's lag, with an alert when it goes past 5 minutes.

If the RTO later shrinks to a few minutes, keep the app running in the second region, which makes it a warm standby.
::::

## Useful phrases for interviews

- "Our RTO is one hour and our RPO is five minutes."
- "An RPO of minutes needs continuous replication, not snapshots."
- "We run a pilot light in a second region and rebuild the app with Terraform."
- "Failover is a replica promotion; Route 53 health checks move the traffic."
- "We run a DR game day every quarter."
