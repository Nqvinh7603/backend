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

An online shop runs in the Singapore region. The database is RDS with Multi-AZ, and once a day somebody clicks to take a snapshot. Automated backups are off. One afternoon someone deletes the orders table by mistake. Multi-AZ copies the delete to the standby at once. Restoring the snapshot takes 4 hours, and the 18 hours of orders since that snapshot are gone for good. Until that day nobody had ever tried a restore.

Any copy that follows in real time copies the mistakes as well. Multi-AZ protects you when a data centre fails. For a wrong delete you need RDS automated backups, which can take you back to the minute before it ran. Turn them on now, before discussing a second region.

## Ask for RTO and RPO before choosing AWS services

Then the boss asks "what if all of Singapore goes down". Don't answer with the name of a service yet. Ask two things back. How long can we be down: that number is the RTO. How many minutes of data can we lose: that number is the RPO. In the accident above the real RTO was 4 hours and the RPO 18 hours, only nobody had ever agreed to them.

Everyone will say "we can't lose anything". Put a price next to it and the answer becomes much more realistic. Once it is settled, write it down and have someone sign it.

## Four DR strategies on AWS, from cheap to expensive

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

The cheapest is backup and restore. AWS Backup copies to another region, and when something happens you rebuild everything with Terraform. It takes hours, and you lose whatever came after the last backup. For an internal tool that is enough.

Pilot light keeps the hardest part ready, which is the data: a read replica in the other region, or Aurora Global Database. The app is off and only started when needed. You lose seconds to minutes of data and are back within tens of minutes, and most of the extra cost is the second database. For most mid-sized shops I would start here.

Warm standby is a pilot light with a few app instances already running, so moving over is only a matter of adding more, which takes minutes. The most expensive is multi-site, with both regions serving customers. It costs nearly twice as much, and when both regions write the same order you need a rule for which version is correct. Choose it only when the losses from downtime are greater than that cost.

## A region failover runbook for pilot light

During an outage everyone is in a hurry and steps get missed, so each step of the region failover has to be written in a runbook beforehand:

```text
# Pilot light: ap-southeast-1 is down, move to ap-southeast-2
1. Confirm a region-level outage (AWS Health, several AZs failing)  # don't fail over for one AZ
2. Promote the read replica in ap-southeast-2 to primary           # note the time, reconcile later
3. terraform apply -var="dr_active=true" in envs/dr                 # raise ECS tasks from 0; the ALB already exists
4. Check /actuator/health, run an order-placing smoke test
5. Check that Route 53 now points to the second region's ALB (dig)  # health checks switch it, low TTL set in advance
6. Tell customers, watch errors and latency for the first hour
```

In step 5, on purpose, nobody edits DNS by hand. The API that changes Route 53 records runs in us-east-1 and may be unreachable during a big outage. A failover record with a health check is set up beforehand, and switching by health check keeps working when that API is down. For the same reason the load balancer in the second region has to exist already, so the record has something to point to.

Watch the Terraform state too. If the state bucket is in Singapore, then when Singapore is down, step 3 can't run.

## Common failures when failing over to the second region

What's missing in the second region is often tiny: the image was never copied to ECR there, a secret doesn't exist, a KMS key can't be used, or the account's EC2 quota in that region only allows a few machines. You won't see it on the diagram, only when you run it.

It is more dangerous when the Singapore region comes back while you are already writing to the new region. With two databases taking writes, the data diverges and is very hard to merge. Block writes on the old one before you promote the new one. Going back works the same way: rebuild the old one as a replica of the new one, wait for it to catch up, and switch at an agreed hour. Orders that hadn't been copied when the outage hit have to be reconciled by hand.

Rehearse once a quarter, time it, and write the measured number next to the signed one. The first attempt usually misses the target, and it is better to learn that in a rehearsal than in a real outage. More questions on this topic are on the [DR interview page](https://steelreed.com/en/interview/devops/aws-disaster-recovery-strategies-rto-rpo/).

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
