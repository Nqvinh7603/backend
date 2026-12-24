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

Create a **new launch template version** with the new type, then run an **instance refresh**: the ASG replaces instances gradually, new ones must pass the **ALB health check**, old ones are **drained** before they stop.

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

## 1. The commands

```bash
aws ec2 create-launch-template-version --launch-template-id lt-0abc \
  --source-version 3 --launch-template-data '{"InstanceType":"m7i.large"}'
aws autoscaling start-instance-refresh --auto-scaling-group-name order-api \
  --desired-configuration '{"LaunchTemplate":{"LaunchTemplateId":"lt-0abc","Version":"4"}}' \
  --preferences '{"MinHealthyPercentage":100,"MaxHealthyPercentage":150,"InstanceWarmup":180,"AutoRollback":true}'
```

`MaxHealthyPercentage` above 100 launches new instances first and terminates old ones after, so capacity never drops during the swap.

## 2. Not dropping requests

Like a shift change: the new person arrives and takes over before the old one goes home.

- The ASG uses the **ELB** health check type, not only EC2 status.
- `InstanceWarmup` is longer than the JVM startup time.
- The target group's **deregistration delay** (300 seconds by default) lets in-flight requests finish.
- Spring Boot: `server.shutdown=graceful`.

## 3. It fails halfway?

- `AutoRollback: true` (with CloudWatch alarms if you want) goes back to the old launch template. Rollback is not supported when the ASG uses the `$Latest` or `$Default` version.
- `CheckpointPercentages` pauses at 25% so you can check metrics before going on.
- Moving to Graviton (ARM) needs an ARM AMI: change the AMI in the launch template too.

## Follow-up questions

- **Only one EC2 instance, no ASG?** You can't change the type without a stop; see [resizing a single EC2 instance](https://steelreed.com/en/interview/devops/aws-ec2-resize-instance-safely/).
- **The ASG has min = max = 1?** Set `MinHealthyPercentage` to 100 and an explicit `MaxHealthyPercentage`: the ASG launches the new instance first, briefly going over the group's max. Leave max healthy out and the only instance is terminated first.
- **Trap:** editing the launch template but not pointing the ASG at the new version (or `$Latest`): the refresh relaunches the old type.
