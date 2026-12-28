---
title: "Your app runs on several EC2 instances behind an ALB in an Auto Scaling Group. How do you change the instance type for the whole group without downtime?"
level: senior
access: pro
order: 1390
subtopic: aws-ops
tags: [aws, ec2, auto-scaling, alb, instance-refresh, zero-downtime]
posts: [resize-ec2-khong-downtime]
related: [aws-ec2-resize-instance-safely, aws-ec2-auto-scaling-alb-spring-boot, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "An ASG has 4 instances. You start an instance refresh with `MinHealthyPercentage = 100` and `MaxHealthyPercentage = 100`. What happens?"
  options:
    - "AWS adds new instances first, then terminates the old ones"
    - "The refresh cannot proceed: it may neither stop an instance nor add one"
    - "All 4 instances are replaced at once within seconds"
    - "The ASG ignores the values and uses the 90% default"
  answer: 0
  why: "When max is set explicitly and min and max can't both be honoured, the ASG launches one new instance before terminating an old one, briefly exceeding desired capacity. Omitting max is different: it terminates and launches at the same time. Set max to 110–200 to replace several instances per step."
  wrong:
    - "The ASG does not stall: when both bounds cannot hold, it keeps capacity healthy and briefly exceeds desired to launch a replacement."
    - "A 100% minimum means healthy capacity may never drop, so all 4 cannot be replaced at once."
    - "Explicit values are always honoured; defaults apply only when you leave them empty."
---

## Short answer

Create a new launch template version with the new type, then run an instance refresh. An old instance is drained and stopped only after a new one passes the ALB health check.

```mermaid
flowchart TD
  LT["Launch template v4: m7i.large"] --> IR["start-instance-refresh"]
  IR --> N["Launch new instance, wait for warmup"]
  N --> H{"ALB health check passes?"}
  H -->|"yes"| D["Deregister old instance, drain, terminate"]
  D --> N
  H -->|"no"| RB["Stop or auto rollback"]
```

**3 points to say:**

1. Change the type in the launch template.
2. Replace gradually, keep enough healthy instances.
3. Draining plus graceful shutdown.

## 1. Changing the instance type with an instance refresh

The first command copies launch template version 3 into a new version (4 here) where only the instance type differs. The second tells the ASG to replace its instances using that version.

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

With 4 instances, a 150% max lets the group run up to 6 for a while, and a 100% min keeps 4 healthy throughout, so capacity doesn't dip.

## 2. Health checks and graceful shutdown to avoid dropped requests

By default the ASG only checks that the EC2 instance is alive, so switch it to ELB health checks, which test whether the app answers. Set `InstanceWarmup` longer than the JVM takes to start.

On the way out, the target group's deregistration delay (300 seconds by default) waits for in-flight requests. Spring Boot has to stop cleanly too: `server.shutdown=graceful` is the default since 3.4, and older versions need it set.

## 3. Auto rollback and checkpoints when a refresh fails

`AutoRollback: true` returns the group to its old configuration if the refresh fails, and you can tie it to CloudWatch alarms. It doesn't work when the ASG uses the `$Latest` or `$Default` version.

To check metrics midway, set `CheckpointPercentages` to 25%, which pauses after the first of the 4 instances. Moving to Graviton (ARM) needs an ARM AMI too.

## Follow-up questions

- **Only one EC2 instance, no ASG?** It has to stop before the type can change; see [resizing a single EC2 instance](https://steelreed.com/en/interview/devops/aws-ec2-resize-instance-safely/).
- **The ASG has min = max = 1?** Set `MinHealthyPercentage` to 100 and an explicit `MaxHealthyPercentage`: the new instance launches first and the group briefly has 2, so raise its max to 2 to be safe. Leave `MaxHealthyPercentage` out and the only instance is terminated while its replacement launches.
- **Trap:** Edit the launch template but leave the ASG on the old version, and the refresh rebuilds the old type.
