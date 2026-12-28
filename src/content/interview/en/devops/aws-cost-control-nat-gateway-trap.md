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

Turn off what nobody uses, shrink machines to fit, and only then commit long term. Look at the NAT gateway separately, because it charges for every GB.

| Lever | Fits when |
|---|---|
| Right-sizing | instances sit at low CPU |
| Savings Plans | steady baseline load |
| Spot | work that tolerates interruption |
| S3 lifecycle | data rarely read |

**3 points to say:**

1. Measure first, shrink from real metrics.
2. Buy Savings Plans last.
3. Send S3 traffic through a VPC endpoint, around the NAT.

## 1. Finding what costs money with Cost Explorer

Group cost by service, then by team and environment tags, and you can see which item is growing and whose it is. AWS Budgets alerts you when spending passes a limit. Compute Optimizer suggests instance sizes.

## 2. Turning dev off after hours and right-sizing production

A week has 168 hours. Dev and staging switched on for 12 hours each working day run for 60, which cuts about 64% of instance hours. Clean up old snapshots, unattached EBS volumes and log groups without retention while you're there.

In production, size machines from real CPU and memory use. Once the base load is steady, buy Savings Plans or Reserved. Batch jobs and workers that can be rerun go on Spot.

## 3. Cutting NAT gateway charges with VPC endpoints

An app in a private subnet usually reaches S3 through the NAT gateway. The NAT bills per hour plus every GB that passes, so an app that reads many files keeps pushing this item up.

Add a gateway endpoint for S3 and DynamoDB and that traffic goes direct, with no hourly fee. ECR, SQS and Secrets Manager use interface endpoints, billed per hour and per GB, so they only pay off with enough traffic. Data going to the internet, another AZ or another region is billed too.

## Follow-up questions

- **What is Graviton?** AWS's ARM instances, usually cheaper for the same performance; you need arm64 images.
- **Does dev need a NAT in every AZ?** No, one shared NAT is enough.
- **Trap:** Buy Savings Plans first and shrink the machines later, and you still pay the full commitment for capacity you no longer use.
