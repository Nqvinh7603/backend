---
title: "Resizing EC2 without downtime: from changing the instance type to instance refresh"
description: "Changing the type of a single EC2 instance always needs a stop. Zero downtime needs at least two instances behind a load balancer: launch a new one, move traffic, stop the old one, or let an Auto Scaling Group do it with an instance refresh. The steps, the commands and where requests usually get dropped."
date: 2026-12-13
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
tags: [aws, ec2, auto-scaling, alb, instance-refresh, zero-downtime]
---

:::summary
```mermaid
flowchart LR
  A["1 EC2"] -->|"stop, change type, start"| D["A few minutes down"]
  B["ALB + several EC2"] -->|"new in, old out"| Z["No downtime"]
  Z --> I["ASG: instance refresh does it for you"]
```

- A single EC2 instance: changing the type **requires a stop**, so there is always downtime.
- Zero downtime needs **at least two instances behind a load balancer**.
- With an ASG: edit the **launch template**, run an **instance refresh**.
- **Health checks, draining and graceful shutdown** keep requests from dropping.

**Read on if:** your app runs on EC2 and is about to outgrow its instance.
:::

## 1. The problem

The app runs on one `t3.medium` with CPU often at 90%. It needs an `m7i.large`. The console has a "Change instance type" button, but it only works once the instance **is stopped**. Stopped means the app stops serving.

## 2. Three levels, from easy to safe

### 2.1 One instance: accept a few minutes of downtime

Stop, change the type, start. Do it at a quiet hour, create an AMI first, and attach an **Elastic IP** so the IP stays the same.

```bash
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=m7i.large
aws ec2 start-instances --instance-ids i-0abc
```

### 2.2 Two instances behind an ALB: swap by hand

The idea: don't modify the running instance, **launch a new one** and move traffic.

1. Create an AMI from the old instance and launch a new `m7i.large` from it.
2. Register the new instance in the target group and wait until it is **healthy**.
3. Deregister the old one. The ALB stops sending new requests and waits for in-flight ones to finish (**deregistration delay**).
4. Watch metrics for a few minutes before terminating the old instance.

### 2.3 Auto Scaling Group: let AWS do it

Change the type in the **launch template**, then tell the ASG to replace every instance gradually:

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

`MaxHealthyPercentage: 150` lets the ASG launch new instances **before** terminating old ones, so capacity never drops. If a new instance fails its health check, the refresh stops and rolls back to the old version.

## 3. Where requests get dropped

| Spot | Symptom | Fix |
| --- | --- | --- |
| Health check on `/` | instance "healthy" before the app can reach the DB | point it at `/actuator/health` |
| Warmup shorter than JVM startup | new instances replaced over and over | long enough `InstanceWarmup` and grace period |
| App exits right on SIGTERM | 502s during the swap | `server.shutdown=graceful` |
| Sessions kept in memory | users logged out | sessions in Redis, or JWT |
| Moving to Graviton (`m7g`) | instance won't boot | switch to an ARM AMI too |
| Old type (`t2`, `m4`) to Nitro (`t3`, `m7i`) | instance won't boot or has no network | install the ENA and NVMe drivers first; check device names in `fstab` |
| Instance store volumes | data gone after stop and start | keep data on EBS; back up before the stop |

## 4. Exercises

### Exercise 1: a one-instance ASG

The ASG has `min = max = desired = 1`. You run an instance refresh and the app still drops for a while. Why, and how do you fix it?

::::deep[Solution to Exercise 1]
With max = 1 the ASG can't launch a second instance, so it must terminate the old one first. Raise `max` to 2 for the refresh and set `MaxHealthyPercentage` above 100 so the new instance comes up first; set `max` back to 1 afterwards. Details: [changing the instance type for a whole ASG](https://steelreed.com/en/interview/devops/aws-asg-instance-refresh-change-instance-type/).
::::

## Summary

- For a single EC2 instance, changing the type always needs a stop: pick a quiet hour, keep an AMI and an Elastic IP.
- Zero downtime means replacing instances, not modifying them: launch new, move traffic, stop old.
- With an ASG, edit the launch template and run an instance refresh with max healthy above 100%.
- Real health checks, long enough warmup, draining and graceful shutdown keep requests from dropping.

Practice: [AWS labs on SteelReed](https://steelreed.com/en/project/?tab=aws-labs) (run real AWS CLI commands, graded automatically). Related interview questions: [resizing a single EC2 instance safely](https://steelreed.com/en/interview/devops/aws-ec2-resize-instance-safely/) · [instance refresh for an ASG](https://steelreed.com/en/interview/devops/aws-asg-instance-refresh-change-instance-type/) · [client IPs behind an ALB and an NLB](https://steelreed.com/en/interview/devops/aws-alb-nlb-client-ip-preservation/).

## Useful phrases for interviews

- "Changing the instance type requires stopping the instance, so for zero downtime we replace instances instead."
- "We bumped the instance type in a new launch template version and ran an instance refresh."
- "Max healthy percentage above 100 lets the ASG launch new instances before terminating old ones."
- "The deregistration delay lets in-flight requests finish before the instance goes away."
- "Graceful shutdown avoids 502s during the swap."
