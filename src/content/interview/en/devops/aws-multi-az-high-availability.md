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

An AZ is a separate cluster of data centers inside a region. Run every tier in at least two AZs, with enough capacity left to carry the full load, and the system survives losing one.

```mermaid
flowchart TD
  L["ALB"] --> A["AZ-a: App + RDS primary"]
  L --> B["AZ-b: App + RDS standby"]
```

**3 points to say:**

1. ALB, ASG or ECS, and RDS all span several AZs.
2. Reserve enough capacity for losing one AZ.
3. Anything in a single AZ is a single point of failure.

## 1. How ALB, RDS and ASG react to losing an AZ

When AZ-a goes down, health checks fail and the ALB stops sending requests there. RDS switches to the standby in AZ-b within one to two minutes; existing connections drop, so the app must retry. The Auto Scaling group starts replacements in AZ-b, which also takes minutes.

## 2. Sizing spare capacity for each AZ

With two AZs at 70% each, lose one and the other has to carry 140%, which is too much. So each side must be able to handle the whole load, which means staying under 50% on a normal day. With three, each only needs to handle half of the total.

Don't count on adding machines at that moment. During an AZ outage everyone asks for capacity at once, and AWS may not have it. Running enough instances beforehand (static stability) is safer.

## 3. Components that often sit in one AZ

- NAT gateway: one per AZ, or one regional NAT gateway. With a single one in AZ-a, AZ-b loses its way out to the internet too.
- ElastiCache: needs a replica in another AZ.
- ALB, ASG, ECS: list subnets in several AZs.
- RDS: turn on Multi-AZ.

S3 and DynamoDB already span AZs.

## 4. When you need multi-region

Losing a whole region is rare, and surviving it means multi-region, which costs far more. First agree on how long you may be down (RTO) and how much data you may lose (RPO).

## Follow-up questions

- **How do you test it?** Use Fault Injection Service, or run regular RDS failover drills.
- **Does Multi-AZ cost more?** Yes: spare instances and cross-AZ data transfer.
- **Trap:** Having an Auto Scaling group that is tied to one subnet. A subnet lives in exactly one AZ, so when that AZ fails you lose everything.
