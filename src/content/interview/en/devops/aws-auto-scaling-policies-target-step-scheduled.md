---
status: hidden
title: "Auto Scaling on AWS: target tracking, step or scheduled? When do you use warm-up, scale-in protection and lifecycle hooks?"
level: mid
access: pro
order: 1440
subtopic: aws-deep
tags: [aws, auto-scaling, ec2, capacity]
posts: []
related: [aws-ec2-auto-scaling-alb-spring-boot, kubernetes-hpa-autoscaling-spring-boot, aws-multi-az-high-availability]
quiz:
  question: "A flash sale at 20:00 every night brings 5x traffic within 2 minutes. CPU target tracking still errors for the first 5 minutes. What do you add?"
  options:
    - "Lower the CPU target to 20%"
    - "Disable the health check grace period"
    - "A scheduled action that raises min at 19:45"
    - "Switch to step scaling with one step"
  answer: 2
  why: "Target tracking reacts after the metric rises, and a JVM needs minutes before it takes traffic. When you know the peak time, a scheduled action adds capacity in advance; target tracking handles the rest."
  wrong:
    - "It still reacts after the load has risen, so it is still late. And you pay for idle instances all day."
    - "The grace period gives new instances time to boot before health checks count. Without it they get replaced before they are up."
    - "Step scaling also waits for an alarm before adding instances, so the first minutes are still short of capacity."
---

## Short answer

**Target tracking** keeps a metric near a target (CPU 50%), so it's the default. **Step** adds more machines when the breach is large. **Scheduled** raises capacity before a known peak. Every policy **lags** a few minutes because new machines must boot.

```mermaid
flowchart TD
  K{"Load predictable?"} -->|"yes, by time"| S["Scheduled + target tracking"]
  K -->|"no"| T["Target tracking"]
  T --> J{"Sudden spikes, big steps?"}
  J -->|"yes"| ST["Add step scaling"]
```

**3 points to say:**

1. Target tracking is the default.
2. Scheduled load: scale ahead.
3. Set warm-up long enough for the JVM.

## 1. Why is scaling slower than you think?

Like calling in staff once the café is full: the new hire needs 10 minutes to change. Alarms need a few data points, EC2 boots, the JVM starts, health checks pass. Total: 3–6 minutes.

## 2. The knobs

- **Instance warm-up**: time before a new machine's metrics count, so you don't pile on machines.
- **Predictive scaling**: AWS learns daily and weekly cycles and scales ahead.
- Keep **min** high enough for base load; scale in slower than you scale out.

## 3. How do you scale in safely?

- **Scale-in protection**: mark machines running long jobs so the ASG won't pick them. It only blocks scale-in: an unhealthy instance or a reclaimed Spot instance still goes away.
- A terminate **lifecycle hook**: hold the machine a few minutes to finish work and ship logs.
- ALB **deregistration delay** (default 300 s) lets in-flight requests finish.

## Follow-up questions

- **Scale on CPU or requests?** I/O-bound APIs: `RequestCountPerTarget`; queue workers: queue depth per instance.
- **Spot in an ASG?** A mixed instances policy, several instance types, On-Demand for the base.
- **Trap:** min = 1 and only target tracking, so one dead machine means a full outage.
