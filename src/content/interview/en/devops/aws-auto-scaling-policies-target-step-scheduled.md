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

Target tracking keeps a metric near a target, such as CPU at 50%. Step adds more machines when the threshold is far exceeded. Scheduled raises capacity before a time you already know.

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

## 1. Scheduled scaling for a known peak time

A sale opens at 20:00 and traffic grows fivefold in two minutes, but the alarm needs a few data points before it fires. Then EC2 boots, the JVM starts and the health check passes, which usually adds up to 3–6 minutes. Target tracking and step both wait for the metric to rise, so both are late.

If the sale opens at 20:00 every night, add a scheduled action that raises min at 19:45. Keep target tracking on for the ups and downs after that. For a daily or weekly cycle, predictive scaling learns from history and scales ahead.

## 2. Instance warm-up for slow JVM startup

A starting JVM burns a lot of CPU. Count that, and the ASG thinks it is still short and launches more. Instance warm-up is the period when a new machine's metrics are left out, so make it longer than startup. Keep min high enough for the base load, and scale in more slowly than you scale out.

## 3. Scale-in protection and lifecycle hooks when removing machines

For workers with long jobs, turn on scale-in protection so the ASG won't pick that machine. It only blocks scale-in: an unhealthy instance or a reclaimed Spot instance still goes away.

A terminate lifecycle hook holds the machine for a few minutes to finish work and ship its last logs. For an API behind an ALB, the deregistration delay (300 seconds by default) waits for in-flight requests.

## Follow-up questions

- **Scale on CPU or requests?** For an API that mostly waits on I/O, use `RequestCountPerTarget`; for queue workers, queue depth divided by instances.
- **Spot in an ASG?** Use a mixed instances policy with several instance types, and keep the base On-Demand.
- **Trap:** With min = 1 and only target tracking, losing that one machine takes the service down until its replacement is up.
