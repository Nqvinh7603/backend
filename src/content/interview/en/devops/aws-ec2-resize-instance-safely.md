---
status: hidden
title: "You need to grow an EC2 instance from t3.small to t3.large: how do you do it safely, keep the IP address, and what do you check afterwards?"
level: mid
access: pro
order: 1360
subtopic: aws-ops
tags: [aws, ec2, operations, migration]
posts: []
related: [aws-cli-daily-commands, route53-records-ttl-server-migration, aws-ec2-auto-scaling-alb-spring-boot]
quiz:
  question: "You stop and start an EC2 instance to change its type. Afterwards the domain is unreachable, though the app runs fine. Most common cause?"
  options:
    - "Changing the type wipes all data on the root EBS volume"
    - "The Security Group is reset to the default after the change"
    - "The private IP changed, so Nginx no longer listens on it"
    - "The auto-assigned public IP changed; use an Elastic IP or update DNS"
  answer: 3
  why: "An auto-assigned public IPv4 changes on every stop/start; an Elastic IP stays. EBS volumes, Security Groups and the private IP do not change with the type."
  wrong:
    - "EBS data survives a stop/start; only instance store data is lost."
    - "Security Groups stay attached to the instance's network interface; a stop/start or type change does not touch them."
    - "The private IP in a VPC is kept across stop/start, so Nginx listens as before."
---

## Short answer

Stop the instance, change the type, start it again: a few minutes of downtime. Before that, create an AMI or snapshot and check for an Elastic IP (a fixed IP). Afterwards check the app, DNS and the CI runner.

```mermaid
flowchart TD
  A["AMI or EBS snapshot"] --> S["Stop instance"]
  S --> T["Change instance type"]
  T --> R["Start instance"]
  R --> V["Check: IP, app, runner, alarms"]
```

**3 points to say:**

1. Back up first; do it in a quiet window.
2. Without an Elastic IP, the public IP changes.
3. Check every service restarts after boot.

## 1. Commands to change the instance type, in order

AWS only lets you change the type once the instance has fully stopped, which is why there is a `wait` in the middle. Watch the first command: `create-image` also reboots the machine by default, so the quiet window starts there.

```bash
aws ec2 create-image --instance-id i-0abc --name pre-resize-2026-12-11  # reboots by default for a consistent image
aws ec2 stop-instances --instance-ids i-0abc
aws ec2 wait instance-stopped --instance-ids i-0abc
aws ec2 modify-instance-attribute --instance-id i-0abc --instance-type Value=t3.large
aws ec2 start-instances --instance-ids i-0abc
```

## 2. Which data and IPs survive a stop/start

| Thing | After stop/start |
|---|---|
| EBS volumes, Security Groups, private IP | unchanged |
| Auto-assigned public IP | changes |
| Elastic IP | unchanged |
| Instance store volumes | data lost |

Going from x86 (t3) to ARM Graviton (t4g) needs a new instance. Moving from t2 or m4 to a Nitro type (t3, m5) requires ENA and NVMe drivers, or the machine won't boot.

## 3. Checking the app and heap settings after the resize

Run `systemctl status order-api`, then call the health check through the real domain so DNS gets tested too. If the machine hosts a GitLab Runner or GitHub runner, run a test job on it.

With a fixed `-Xmx` the heap stays the same size however much RAM you add, so raise it yourself. Review the CloudWatch CPU alarm thresholds too.

## Follow-up questions

- **No downtime allowed?** Launch a bigger instance from the AMI and move DNS or the load balancer to it, see [moving servers with Route 53](https://steelreed.com/en/interview/devops/route53-records-ttl-server-migration/).
- **A T instance slows down at the same load?** It ran out of CPU credits in `standard` mode (the t2 default); check `CPUCreditBalance`. T3 defaults to `unlimited`: no throttling, but you pay extra above the baseline.
- **Start fails with `InsufficientInstanceCapacity`?** The AZ is out of that type for now and the instance stays stopped. Retry or pick another type.
- **Trap:** Forgetting to check for an Elastic IP. The machine comes up fine, but DNS still points at the old IP, which may already belong to someone else.
