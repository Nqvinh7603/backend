---
status: hidden
title: "How do you run Spring Boot on EC2 with an Auto Scaling Group and an Application Load Balancer?"
level: mid
access: pro
order: 1290
subtopic: aws
tags: [aws, ec2, auto-scaling, alb]
related: [zero-downtime-rolling-update-graceful-shutdown, twelve-factor-app-spring-boot]
quiz:
  question: "New ASG instances are marked unhealthy by the ALB and replaced again and again, although the app does start. What is the most common cause?"
  options:
    - "The ALB does not support Spring Boot"
    - "The ALB's security group blocks port 443"
    - "The instance has too much RAM"
    - "The health check grace period is shorter than the JVM startup time"
  answer: 3
  why: "A JVM needs time to start. With a short grace period the health check runs before the app is ready, the instance is judged broken and killed. Raise the grace period or point the check at `/actuator/health`."
  wrong:
    - "An ALB only sees HTTP; it does not care which framework serves it."
    - "Health checks go from the ALB to the instance port. Port 443 is the client-to-ALB side and plays no part."
    - "Spare RAM never fails a health check; too little RAM is what causes trouble."
---

## Short answer

EC2 is a virtual machine rented on demand and billed per second. An **ALB** spreads requests across instances, and an **Auto Scaling Group** (ASG) keeps the right number of instances and scales them.

```mermaid
flowchart TD
  C["Client"] --> L["ALB"]
  L --> A["EC2 (AZ-a)"]
  L --> B["EC2 (AZ-b)"]
  G["ASG: launch template"] -.-> A
  G -.-> B
```

**3 points to say:**

1. Instances come from a launch template.
2. ALB health checks remove broken instances.
3. A stateless app can add and remove instances freely.

## 1. The pieces

- **Launch template**: AMI, instance type, security group, user data that starts the app.
- **ASG** spans subnets in several AZs, with min, desired and max.
- The ALB **target group** runs health checks, for example `/actuator/health`.
- By default the ASG only looks at EC2 status checks. Turn on the **ELB** health check type so an instance failing the ALB check gets replaced.

## 2. How does it scale?

- Target tracking: hold CPU near 60%, or a request count per instance.
- A JVM starts slowly, so set warm-up and a long enough health check grace period.
- Scale-in must be graceful: ALB deregistration delay plus Spring Boot graceful shutdown.

## 3. Deploying a new version

Instance refresh replaces instances gradually with a new AMI or launch template. Keep sessions in Redis or use JWT so any instance can serve any user.

## Follow-up questions

- **ALB vs NLB?** ALB works at layer 7 (HTTP, routing by path and host); NLB at layer 4 (TCP), fast and with static IPs.
- **What if an instance disappears?** Keep no data on instance disks; use S3 or RDS.
- **Trap:** a check that is too shallow (`/` always returns 200) keeps sending traffic to a broken app; one that is too deep (it queries the DB) fails on every instance when the DB hiccups, and the ASG replaces the whole fleet. Check the app itself (readiness) only.
