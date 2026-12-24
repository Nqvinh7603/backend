---
title: "How do you cut an AWS bill? What is the NAT gateway and data transfer trap?"
level: senior
access: pro_only
order: 1410
subtopic: aws-ops
tags: [aws, cost, finops]
related: [aws-vpc-subnet-security-group, aws-ec2-auto-scaling-alb-spring-boot]
quiz:
  question: "The bill grew because an app in a private subnet downloads lots of data from S3 through a NAT gateway. What is the cheapest fix?"
  options:
    - "Buy a NAT gateway for every AZ"
    - "Move the app to a public subnet"
    - "Compress the data by hand before uploading"
    - "Add an S3 gateway endpoint so traffic bypasses the NAT"
  answer: 3
  why: "An S3 gateway endpoint has no hourly fee and sends S3 traffic over the AWS network, so NAT processing charges disappear. More NATs only raise the bill, and a public subnet exposes the instance."
  wrong:
    - "Each NAT gateway adds its own hourly charge, and the per-GB processing fee on S3 traffic stays the same."
    - "It avoids the NAT but exposes the instances to the internet. A gateway endpoint also removes the NAT fee and keeps the subnet private."
    - "Compression only trims part of the volume. Every remaining GB still goes through the NAT and still pays the processing fee."
---

## Short answer

A bill grows because you pay for things that run but nobody uses. Cut in this order: remove the waste, shrink to fit, and only then commit long term.

| Lever | Fits when |
|---|---|
| Right-sizing | instances sit at low CPU |
| Savings Plans | steady baseline load |
| Spot | work that tolerates interruption |
| S3 lifecycle | data rarely read |

**3 points to say:**

1. Measure first, right-size from real metrics.
2. Buy Savings Plans after shrinking.
3. NAT gateway and data transfer are billed per GB.

## 1. Measure first

Tag by team and environment, read Cost Explorer, set AWS Budgets for early warning. Compute Optimizer suggests instance sizes.

## 2. Cutting cost

- Right-size, and shut down dev and staging outside working hours.
- Savings Plans or Reserved for steady baseline load. Spot for batch and workers.
- Clean old snapshots, unattached EBS volumes and logs without retention.

## 3. Hidden costs

- **NAT gateway** bills per hour and per GB through it. An app in a private subnet pulling S3, ECR or DynamoDB through NAT gets very expensive: use **VPC endpoints**. Gateway endpoints for S3 and DynamoDB have no hourly fee. Interface endpoints (ECR, SQS, Secrets Manager) bill per hour and per GB, so they only pay off with enough traffic.
- Data transfer to the internet, across AZs and across regions is also billed.

## Follow-up questions

- **What is Graviton?** AWS's ARM instances, usually cheaper for the same performance; you need arm64 images.
- **Does dev need its own NAT per AZ?** No, one shared NAT is enough for dev.
- **Trap:** buying Savings Plans before right-sizing. You commit to paying for oversized machines.
