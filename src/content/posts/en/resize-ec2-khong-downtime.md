---
title: "Resizing EC2 without downtime: from changing the instance type to instance refresh"
description: "Changing the size of an EC2 instance means stopping it; there is no way around that. To keep customers from noticing, launch a new machine next to it and move the traffic, or let an Auto Scaling Group do it with an instance refresh. All the commands, and the places where requests get dropped."
date: 2026-12-13
area: devops-tooling
level: mid
access: free
kind: practice
series: backend-advanced
tags: [aws, ec2, auto-scaling, alb, instance-refresh, zero-downtime]
---

:::summary
Changing the type of an EC2 instance requires a stop, so with a single machine the app will be down for a few minutes. To avoid that, put a load balancer in front, launch a new machine, wait until it is healthy and only then take the old one out. With an Auto Scaling Group, an instance refresh does this for you.
:::

Your app runs on one `t3.medium` and the CPU sits at 90% much of the time. You want an `m7i.large`, open the console, find "Change instance type", and it is greyed out. You have to stop the machine first, and when it stops, so does the app.

## Check drivers, AMI and disks before changing the instance type

**Check that the old and new types share the same chip and both run on Nitro, because without the right drivers the machine may not boot.**

| From, to | What to do |
| --- | --- |
| `t3` to `m7i` | Nothing extra, both x86 and Nitro |
| `t2`, `m4` to Nitro | Install the ENA and NVMe drivers first, and check `fstab` for hard-coded device names, because they will change |
| To Graviton (`m7g`) | ARM chip: use an ARM AMI and a new machine |

Data on instance store volumes disappears when the machine stops; only EBS volumes survive.

## Change the instance type when you have one EC2 machine

**For an internal app or a site with few visitors at night, stopping for a few minutes at a quiet hour is the sensible choice.**

Create an AMI first so you can restore, and check that the machine has an Elastic IP. Without one it gets a new public IP, while your DNS still points at the old address.

```bash
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=m7i.large
aws ec2 start-instances --instance-ids i-0abc
```

When it is back, open the app through its real domain. "Running" only says the machine is on; it doesn't tell you the app is up.

## Replace an EC2 machine behind an ALB without downtime

**When you can't stop, leave the old machine alone, launch a new one next to it, and take the old one out once the new one is healthy.**

1. Create an AMI from the old machine and launch an `m7i.large` from it.
2. Register the new machine in the target group and wait until it is healthy.
3. Deregister the old one. The ALB waits for requests in flight, 300 seconds by default (the deregistration delay).
4. Watch errors and latency for a few minutes, then terminate the old machine if all is well.

`create-image` reboots the machine by default. On the only machine serving traffic, add `--no-reboot`, and accept that data not yet written to disk won't be in the image.

## Change the launch template and run an ASG instance refresh

**With an Auto Scaling Group (ASG), create a new launch template version and run an instance refresh to replace the machines gradually.**

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

- The 100 and 150 keep the full number of healthy machines and allow extra ones. Left out, old machines are terminated while new ones launch, so you run short for a while.
- If a new machine fails its health check, the ASG retries for up to an hour before `AutoRollback` starts. The first time, watch until the first machine is healthy.
- Rollback only works if the group points at a specific version number, so avoid `$Latest` and `$Default`.

## Fix 502s during the swap: graceful shutdown and health checks

**502s during the swap usually mean the old app shut down too quickly or the new machine took traffic too early.**

| Symptom | Fix |
| --- | --- |
| Requests in progress are cut off | Spring Boot waits for them by default since 3.4. On older versions set `server.shutdown=graceful` |
| A new machine takes traffic before it has a database connection | Point the health check at `/actuator/health`. With an ASG, also turn on ELB health checks, since by default it only looks at the EC2 state |
| The database goes down briefly and the ASG replaces everything | Give the ASG a separate health group without the database |
| New machines keep being replaced | `InstanceWarmup` and the grace period must be longer than the JVM's startup |
| Customers are logged out in bulk | Move sessions from memory to Redis |

To try the commands, there are [AWS labs on SteelReed](https://steelreed.com/en/project/?tab=aws-labs). Two common interview questions: [resizing a single EC2 instance safely](https://steelreed.com/en/interview/devops/aws-ec2-resize-instance-safely/) and [changing the type for a whole group behind an ALB](https://steelreed.com/en/interview/devops/aws-asg-instance-refresh-change-instance-type/).

## Exercises

### Exercise 1: Instance refresh causes downtime on a one-machine ASG

The ASG has `min = max = desired = 1`. You run an instance refresh without `--preferences`, and the app goes down for a while. Why, and how do you fix it?

::::deep[Solution to Exercise 1]
Without preferences, the ASG terminates the old machine at the same time as it launches the new one. The group has exactly one machine, so nothing is serving while the new one starts.

Set `MinHealthyPercentage` to 100 and give an explicit `MaxHealthyPercentage`, for example 200. The ASG then launches the new machine first, waits until it is healthy and only then terminates the old one, so for a while the group has two. To be extra sure, raise `max` to 2 before you start and set it back to 1 afterwards. More in [changing the instance type for a whole ASG](https://steelreed.com/en/interview/devops/aws-asg-instance-refresh-change-instance-type/).
::::

## Useful phrases for interviews

- "Changing the instance type requires stopping the instance, so for zero downtime we replace instances instead."
- "We bumped the instance type in a new launch template version and ran an instance refresh."
- "Max healthy percentage above 100 lets the ASG launch new instances before terminating old ones."
- "The deregistration delay lets in-flight requests finish before the instance goes away."
- "Graceful shutdown avoids 502s during the swap."
