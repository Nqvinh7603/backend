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

Your app runs on one `t3.medium` and the CPU sits at 90% much of the time. You want an `m7i.large`, open the console, find "Change instance type", and it is greyed out. You have to stop the machine first. And when it stops, so does the app.

## Check drivers, AMI and disks before changing the instance type

Do this before you touch the running one. From `t3` to `m7i` you are fine: both are x86 and both run on Nitro. Coming from an older family such as `t2` or `m4`, install the ENA and NVMe drivers first, and check whether `fstab` has hard-coded device names, because those names will change. Otherwise the machine may not boot, or may come up without a network. Graviton (`m7g`) means an ARM chip, so you need an ARM AMI and a new machine.

Check for instance store volumes as well. Whatever is on them disappears when the machine stops; only EBS volumes survive.

## Change the instance type when you have one EC2 machine

For an internal app, or a site with few visitors at night, picking a quiet hour and stopping for a few minutes is the sensible choice. Create an AMI so you can restore if something breaks, then check that the machine has an Elastic IP. Without one it gets a new public IP after the start, while your DNS still points at the old address, which is no longer yours.

```bash
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=m7i.large
aws ec2 start-instances --instance-ids i-0abc
```

When it is back, open the app through its real domain to check. The word "running" in the console only says the machine is on; it doesn't tell you the app is up.

## Replace an EC2 machine behind an ALB without downtime

When even a few minutes are too many, leave the running machine alone and launch another one next to it.

1. Create an AMI from the old machine and launch an `m7i.large` from it.
2. Register the new machine in the target group and wait until it reports healthy.
3. Deregister the old one. The ALB stops sending it new requests and waits for the ones in flight. That wait is called the deregistration delay, 300 seconds by default.
4. Watch errors and latency for a few minutes, and if all is well, terminate the old machine.

Be careful with step 1: `create-image` reboots the machine by default so that the disk image is consistent. Run it on the only machine serving traffic and you have caused the downtime yourself. Add `--no-reboot`, and accept that data not yet written to disk won't be in the image.

## Change the launch template and run an ASG instance refresh

An Auto Scaling Group (ASG) builds machines from a launch template. Create a new version with the new type, then ask the group to replace its machines gradually:

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

The 100 and the 150 tell the ASG to keep the full number of healthy machines and allow extra ones during the swap. Leave both out and the default is to terminate old machines at the same time as it launches new ones, so for a while the group has fewer machines serving than usual.

If a new machine fails its health check, the ASG keeps retrying for up to an hour before it gives up, and only then does `AutoRollback` take the group back to the old version. The first time you do this, watch until the first machine is healthy. Rollback also doesn't work if the group points at `$Latest` or `$Default` rather than a specific version number.

## Fix 502s during the swap: graceful shutdown and health checks

If you followed the steps above and still see a few 502s, the app is usually shutting down too quickly and cutting off requests in progress. Since version 3.4, Spring Boot waits for them by default; on older versions set `server.shutdown=graceful`.

The opposite problem is a new machine taking traffic too early. A health check on `/` can return 200 while the app still has no database connection, so point it at `/actuator/health`. With an ASG, remember to turn on ELB health checks, since by default it only looks at the state of the EC2 instance itself. That brings a new risk: `/actuator/health` includes the database, so when the database goes down for a moment the ASG thinks every machine is broken and replaces them all. Once you run several machines, give the ASG a separate health group without the database.

If new machines keep coming up and being replaced, measure how long your JVM takes to start; `InstanceWarmup` and the grace period have to be longer than that. If customers are logged out in bulk, their sessions were in the memory of the machine you just stopped, so move them to Redis.

To try the commands yourself, there are [AWS labs on SteelReed](https://steelreed.com/en/project/?tab=aws-labs). In interviews this topic tends to appear as two questions: [resizing a single EC2 instance safely](https://steelreed.com/en/interview/devops/aws-ec2-resize-instance-safely/) and [changing the type for a whole group behind an ALB](https://steelreed.com/en/interview/devops/aws-asg-instance-refresh-change-instance-type/).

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
