---
title: "How do you design a system that survives one AZ going down on AWS? What breaks when an AZ fails?"
level: senior
access: max
order: 1400
subtopic: aws-ops
tags: [aws, high-availability, multi-az]
related: [aws-rds-multi-az-vs-read-replica, aws-vpc-subnet-security-group]
quiz:
  question: "A system runs in 2 AZs, each at about 70% capacity. One AZ goes down. What happens?"
  options:
    - "The remaining AZ must carry 140% of the load and is overloaded"
    - "Everything carries on normally because it is Multi-AZ"
    - "The ALB instantly doubles the instance count"
    - "RDS automatically moves to another region"
  answer: 0
  why: "Multi-AZ is not enough: you must also reserve capacity. With 2 AZs, each should stay under 50% of its capacity. The ASG needs time to add instances, and RDS does not move region by itself."
  wrong:
    - "Multi-AZ only guarantees somewhere left to run; 70% plus 70% is more than one AZ can take."
    - "An ALB only spreads requests, it creates no instances; adding them is the Auto Scaling group's job and takes minutes."
    - "RDS Multi-AZ fails over to a standby in another AZ of the same region, never to another region by itself."
---

## Short answer

An AZ is a separate cluster of data centers inside a region. Run every tier in at least two AZs and losing one still leaves the system running.

```mermaid
flowchart TD
  L["ALB"] --> A["AZ-a: App + RDS primary"]
  L --> B["AZ-b: App + RDS standby"]
```

**3 points to say:**

1. ALB, ASG or ECS, and RDS all span several AZs.
2. Reserve enough capacity for losing one AZ.
3. Anything in a single AZ is a single point of failure.

## 1. Tier by tier

- ALB and ASG or ECS: subnets in several AZs.
- RDS Multi-AZ fails over. S3 and DynamoDB already span AZs.
- ElastiCache needs a replica in another AZ.
- NAT gateway: one per AZ (or one regional NAT gateway), otherwise the surviving AZs lose internet access.

## 2. When one AZ fails

- Instances there are gone; the ALB stops sending traffic to them (health checks).
- The ASG launches replacements in the other AZs, which takes minutes. During an AZ outage everyone asks for capacity at once and it may not be there: running enough instances up front (static stability) is safer than counting on scaling.
- RDS fails over in about one to two minutes: brief errors, dropped connections, so the app must retry.
- Capacity: with 2 AZs each must carry 100% of the load; with 3 AZs each carries about 50%.

## 3. Beyond one AZ

A whole region going down is rare. Surviving it means multi-region, which is expensive and complex. Fix your RTO and RPO first.

## Follow-up questions

- **How do you test it?** Fault Injection Service, or regular RDS failover drills.
- **Does Multi-AZ cost more?** Yes: spare instances and cross-AZ data transfer.
- **Trap:** "We have an ASG, so we have HA" while the ASG is tied to one subnet. Lose that AZ and everything is gone.
