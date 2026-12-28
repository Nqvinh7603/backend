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

EC2 is a virtual machine rented on demand. An ALB spreads requests across machines, and an Auto Scaling Group (ASG) keeps enough of them running and adds or removes them.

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
2. The ALB stops sending requests to broken machines.
3. Only a stateless app scales in and out freely.

## 1. How the ASG launches new instances

The ASG reads the launch template for the AMI, instance type, security group and the user data that starts the app. It spreads machines across AZs and keeps the total between min and max. The machine is registered in the target group, the ALB calls `/actuator/health`, and requests arrive only once that passes.

By default the ASG looks only at EC2 status checks. If the app dies while the machine keeps running, nothing gets replaced until you turn on the ELB health check type.

## 2. Health check grace period and target tracking

Once ELB health checks are on, watch the health check grace period. If the JVM needs 90 seconds and the grace period is 60, the machine is likely to be judged broken and replaced, and so is the next one. Set it longer than startup.

Scaling usually means target tracking, holding CPU near 60% or a request count per machine. On scale-in, ALB deregistration delay and Spring Boot graceful shutdown protect requests in flight.

## 3. Deploying with instance refresh and a stateless app

Create a new launch template version with the new AMI and run an instance refresh; the ASG replaces machines gradually. Any machine can disappear, so keep sessions in Redis or JWT, and files on S3.

## Follow-up questions

- **ALB vs NLB?** ALB works at layer 7, understands HTTP and routes by path and host. NLB works at layer 4 (TCP), is fast and has static IPs.
- **What if an instance disappears?** The ASG launches another; the data must already be in S3 or RDS.
- **Trap:** If the health check queries the DB, one DB hiccup fails every machine at once and the ASG replaces the whole fleet. If it hits `/`, which always returns 200, a broken app keeps getting traffic. Check the app itself (readiness) only.
