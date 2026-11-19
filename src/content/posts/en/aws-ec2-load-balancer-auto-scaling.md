---
title: "AWS EC2, load balancers and Auto Scaling: running Spring Boot on many machines and stopping cleanly"
description: "EC2 for backend developers: instance types and purchase options, AMIs, EBS versus instance store, user data, ALB versus NLB, target groups and health checks, Auto Scaling groups (launch template, min/desired/max, scaling policies), connection draining and graceful shutdown for Spring Boot."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, ec2, load-balancer, auto-scaling, spring-boot]
---

One machine running Spring Boot is easy; interviews ask about the rest: many machines behind a load balancer, growing and shrinking with load, and no dropped requests when a machine is replaced. This post covers EC2, load balancers, Auto Scaling groups and graceful shutdown. The network side is in the [VPC post](/en/posts/aws-vpc-subnet-security-group).

:::summary
- **EC2** is a virtual machine rented by the second; an **AMI** is the disk template for new machines, the **instance type** sets CPU and RAM.
- **EBS** is a network disk that keeps data across a stop; **instance store** is tied to the physical host and is lost on stop or terminate.
- An **ALB** balances at layer 7 (HTTP, by host and path); an **NLB** at layer 4 (TCP/UDP, static IPs).
- A load balancer sends requests to a **target group**, and only to machines that pass the **health check**.
- An **Auto Scaling group** keeps the machine count between min and max, replaces broken machines, and scales by policy.
- Trap #1: a machine is removed and in-flight requests are cut, for lack of connection draining and graceful shutdown.

**Picture it:** the load balancer is a receptionist sending customers to counters; the Auto Scaling group is the shift manager, opening counters when it's busy and closing them when it's quiet, but letting each counter finish with the customer in front of it.
:::

**At a glance:**

```mermaid
flowchart LR
  U["Users"] --> ALB["ALB"]
  ALB --> TG["Target group + health check"]
  TG --> A["EC2 (AZ a)"]
  TG --> B["EC2 (AZ b)"]
  ASG["Auto Scaling group"] -.->|"launch, replace, terminate"| A
  ASG -.-> B
  LT["Launch template: AMI, type, user data"] --> ASG
  CW["CloudWatch: CPU, request count"] -->|"scaling policy"| ASG
```

::::sheet
### What an EC2 machine is made of
**EC2** is a virtual machine rented by the second. You choose a disk template (**AMI**), a hardware size (**instance type**) and disks.

| Piece | What it is | Example |
| --- | --- | --- |
| AMI | Disk template with OS and software | Amazon Linux + JRE 21 |
| Instance type | CPU, RAM, network | `m7g.large` |
| EBS | Network disk, keeps data | `gp3` root volume |
| User data | Script run on first boot | Install agent, start app |

### Load balancer and target group
The load balancer accepts requests and forwards them to a **target group**. A machine that fails the **health check** stops receiving requests.

```mermaid
flowchart TD
  C["Client"] --> L["ALB: HTTPS 443"]
  L --> T["Target group: port 8080"]
  T -->|"healthy"| A["EC2 a"]
  T -->|"healthy"| B["EC2 b"]
  T -.->|"fails health check"| X["EC2 c: skipped"]
```

### ALB or NLB
Web apps and REST APIs use an **ALB**. An **NLB** is for non-HTTP protocols, static IPs or extreme throughput.

| | ALB | NLB |
| --- | --- | --- |
| Layer | 7: HTTP, HTTPS, gRPC | 4: TCP, UDP, TLS |
| Routing | By host, path, header | By port |
| Address | DNS name, changing IPs | Static IP per AZ |

### Auto Scaling group
An ASG keeps the machine count within **min–max**, launches machines from a **launch template** and replaces broken ones.

- `desired`: the count the ASG is trying to hold
- Target tracking: "keep average CPU at 50%"
- Scheduled: add machines before a known peak
- Spreads machines evenly across AZs

### Stopping cleanly when a machine is removed
The load balancer stops sending new requests and waits for in-flight ones (**deregistration delay**); on SIGTERM the app finishes its work before exiting.

```yaml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

### Remember
- ASG machines are disposable: keep no data on them.
- ALB for HTTP, NLB for TCP/UDP and static IPs.
- Health check hits readiness, with no deep database call.
- Deregistration delay longer than the slowest request.
### Interview points
- ALB vs NLB? → Layer 7 on HTTP versus layer 4 on TCP.
- What are min, desired, max? → Floor, current target, ceiling of machine count.
- Why does scale-in drop requests? → Missing draining or graceful shutdown.
### Common mistakes
- Storing uploads or sessions on the disk of an ASG machine.
- ASG using only EC2 health checks: a hung app is kept.
- A deregistration delay shorter than the longest request.
::::

## 1. EC2: instance types, AMIs and purchase options

**Key idea:** EC2 (Elastic Compute Cloud) is a virtual machine rented by the second. The AMI is the template for the machine, the instance type is its hardware, and the purchase option sets price and commitment.

- **AMI** (Amazon Machine Image): a disk image with the OS and software preinstalled, belonging to one region. Baking the JRE into the AMI makes new machines start faster than installing at boot.
- **Instance type**: `m7g.large` is family `m` (general purpose), generation 7, `g` (ARM Graviton chip), size `large`. Family `t` is burstable (CPU credits, good for low load), `c` is CPU-heavy, `r` is memory-heavy.

| Purchase option | How you pay | Good for |
| --- | --- | --- |
| On-Demand | Per second, no commitment | Unpredictable load |
| Savings Plans / Reserved | Commit for 1 or 3 years for a discount | Steady baseline load |
| Spot | Spare capacity, cheapest, reclaimed after a 2-minute warning | Batch jobs, interruptible workers |

## 2. Disks and boot: EBS, instance store, user data

**Key idea:** EBS is a network disk that lives independently of the machine; instance store is a fast but temporary physical disk. User data is a script that runs on the machine's first boot.

| | EBS | Instance store |
| --- | --- | --- |
| Nature | Network disk in one AZ | Disk on the physical host |
| Stop then start | Data kept | **Lost** |
| Use for | Root volume, data to keep | Cache, temp files |

**User data** runs as root on first boot: install packages, fetch the jar, start the service. Permission to call AWS comes from the [IAM role](/en/posts/aws-iam-user-role-policy) attached to the machine, never from access keys in the script.

:::pitfall[Treating an Auto Scaling group machine as a place to store data]{level=mid}
A machine in an ASG can be removed at any time (scale-in, failed health check), and its EBS root volume is deleted with it by default. Put files in [S3](/en/posts/aws-s3-va-cloudfront), sessions in Redis or use JWT, and ship logs to [centralised logging](/en/posts/logging-tap-trung-elk-va-structured-log): the service must be stateless, as [12-factor](/en/posts/twelve-factor-app) asks.
:::

## 3. Load balancers: ALB, NLB, target groups and health checks

**Key idea:** a load balancer is one address in front of many machines. An ALB understands HTTP and routes on content; an NLB only forwards TCP/UDP connections. Both send to a target group and skip machines that fail the health check.

- **Listener**: the port the load balancer listens on (HTTPS 443) and the rules choosing a target group.
- **Target group**: the list of targets (EC2 instances, container IPs) with a port and a health check.
- **Health check**: a periodic call to a path (ALB default every 30 seconds; 2 failures mean unhealthy, 5 successes mean healthy again).

The ALB terminates TLS and adds `X-Forwarded-For` and `X-Forwarded-Proto`; set `server.forward-headers-strategy=native` so Spring Boot sees the client's real IP and scheme. For layer 4 versus layer 7, see the [reverse proxy post](/en/posts/reverse-proxy-nginx-routing).

:::tradeoff[ALB or NLB]{level=mid}
- **ALB**: routes by host, path and header; fits REST, gRPC and WebSocket. The price: HTTP only, and its IPs change, so clients must use the DNS name.
- **NLB**: TCP, UDP, TLS; a static IP per AZ; preserves the client's source IP; handles very high throughput. The price: it doesn't understand HTTP, so no path routing.
- Default to an ALB; pick an NLB for non-HTTP protocols or when a partner must whitelist static IPs.
:::

With Spring Boot, enable the Actuator probes and point the health check at readiness:

```yaml
management:
  endpoint:
    health:
      probes:
        enabled: true   # /actuator/health/readiness
```

This endpoint should not depend on the database: one slow moment in the database and every machine fails together.

## 4. Auto Scaling groups: launch template, min/desired/max, scaling policies

**Key idea:** an Auto Scaling group (ASG) keeps the machine count at `desired`, within min–max. It launches machines from a launch template, replaces broken ones, and changes `desired` according to scaling policies.

- **Launch template**: the recipe for a machine (AMI, instance type, security groups, IAM role, user data), versioned.
- **min / desired / max**: the floor (at least 2, in 2 AZs), the current target, and a ceiling to cap cost.
- **Health check grace period**: how long to let a new machine boot before health checks count.

| Scaling policy | How it works |
| --- | --- |
| Target tracking | Keeps a metric near a target, e.g. average CPU at 50% |
| Scheduled | Changes min/desired on a schedule, for known peaks |

To change the AMI or app version: create a new launch template version and run an **instance refresh**; the ASG replaces machines in batches, like the rolling update in [deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

:::pitfall[An Auto Scaling group that only uses EC2 health checks]{level=mid}
By default an ASG only checks that the virtual machine is running. A hung JVM still counts as "healthy": the load balancer stops sending it requests but the ASG doesn't replace it, and the fleet is silently short. Enable the ELB health check type on the ASG so machines failing the target group's health check are replaced too.
:::

## 5. Stopping cleanly: connection draining and graceful shutdown

**Key idea:** when a machine is removed, the load balancer stops sending new requests and waits for in-flight ones during the deregistration delay (300 seconds by default). The app still needs graceful shutdown for the times its process is stopped without that wait, such as an in-place restart during a deploy.

```mermaid
sequenceDiagram
  participant ASG as Auto Scaling group
  participant LB as ALB
  participant App as Spring Boot
  ASG->>LB: Deregister the machine
  LB-->>App: No new requests
  Note over LB,App: Wait for in-flight requests (deregistration delay)
  ASG->>App: Terminate, the OS sends SIGTERM
  App-->>App: Graceful shutdown, finish requests
  App-->>ASG: Process exits
```

```yaml
server:
  shutdown: graceful            # the default since Spring Boot 3.4
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
```

The slowest request must be shorter than both the deregistration delay and `timeout-per-shutdown-phase`. The app must actually receive SIGTERM: run it under systemd, or use an exec-form `ENTRYPOINT` in a container ([Docker](/en/posts/docker-cho-spring-boot)).

:::til[The app's keep-alive must outlast the ALB idle timeout]{level=senior}
The ALB reuses connections to the app and closes idle ones after the idle timeout (60 seconds by default). If the app closes first, the ALB may send a request into a connection that was just closed and return occasional 502s. Set `server.tomcat.keep-alive-timeout` higher than the ALB idle timeout.
:::

## Exercise

**Task.** The `orders` service (Spring Boot, 40 seconds to start, slowest request 20 seconds) runs behind an ALB in an ASG. Every scale-in fails a few requests, and once 3 machines hung without the ASG replacing them. Write the ASG, target group and app configuration that fixes both.

::::deep[Solution: ASG, target group and Spring Boot configuration]
**Target group** (AWS CLI commands, not run on a real account):

```bash
aws elbv2 modify-target-group \
  --target-group-arn "$TG_ARN" \
  --health-check-path /actuator/health/readiness \
  --health-check-interval-seconds 10 \
  --healthy-threshold-count 2 \
  --unhealthy-threshold-count 3

aws elbv2 modify-target-group-attributes \
  --target-group-arn "$TG_ARN" \
  --attributes Key=deregistration_delay.timeout_seconds,Value=45
```

**Auto Scaling group:**

```bash
aws autoscaling update-auto-scaling-group \
  --auto-scaling-group-name orders-asg \
  --min-size 2 --max-size 8 \
  --health-check-type ELB \
  --health-check-grace-period 90

aws autoscaling put-scaling-policy \
  --auto-scaling-group-name orders-asg \
  --policy-name cpu-50 \
  --policy-type TargetTrackingScaling \
  --target-tracking-configuration '{
    "PredefinedMetricSpecification":
      {"PredefinedMetricType": "ASGAverageCPUUtilization"},
    "TargetValue": 50.0 }'
```

**Spring Boot:**

```yaml
server:
  shutdown: graceful
  tomcat:
    keep-alive-timeout: 75s
spring:
  lifecycle:
    timeout-per-shutdown-phase: 30s
management:
  endpoint:
    health:
      probes:
        enabled: true
```

Why these numbers:

- **Failed requests on scale-in**: a 45-second deregistration delay > the 20-second slowest request, so the ALB waits long enough; if the process is stopped without draining, the app still has 30 seconds to finish after SIGTERM. The 300-second default is also correct but makes scale-in and deploys slow.
- **Hung machines not replaced**: `--health-check-type ELB` makes the ASG replace machines that fail the target group's health check.
- **A 90-second grace period** > the 40-second startup, so new machines aren't killed before they are ready.
- **Health check every 10 seconds × 3 failures**: a broken machine is detected in about 30 seconds; pointing at readiness keeps machines that are shutting down or not ready out of rotation.
- **Keep-alive 75 seconds** > the ALB's 60-second idle timeout.
- **min 2**: there are always machines in 2 AZs.
::::

## Remember

- Explain AMIs, instance types and the three purchase options.
- Know which data is lost when a machine stops, and why services in an ASG must be stateless.
- Choose between ALB and NLB, and say what target groups and health checks do.
- Explain min/desired/max, target tracking and instance refresh.
- Walk through removing a machine without dropping requests: draining, SIGTERM, graceful shutdown.

## Interview questions

### Junior

:::interview[What is the difference between an ALB and an NLB?]{level=junior}
**An ALB works at layer 7, understands HTTP and routes by host and path; an NLB works at layer 4, forwards TCP/UDP connections and has static IPs.**

An ALB terminates TLS and fits REST APIs, gRPC and WebSocket. An NLB preserves the client's source IP, handles very high throughput, and fits non-HTTP protocols or partners that must whitelist fixed IPs.
:::

:::interview[What is the difference between EBS and instance store?]{level=junior}
**EBS is a network disk that exists independently of the machine and keeps its data across stop and start; instance store sits on the physical host and loses its data on stop or terminate.**

EBS has snapshots for backup and can be attached to another machine in the same AZ. Instance store is very fast, so it suits caches, temp files and data you can rebuild.
:::

### Mid

:::interview[What do min, desired and max mean in an Auto Scaling group?]{level=mid}
**Min is the number of machines that must always exist, max is the ceiling, and desired is the number the ASG is trying to hold right now.**

Scaling policies move desired within min–max. When a machine dies the ASG launches a new one to get back to desired. Min should be 2 or more, across 2 AZs; max caps cost when load spikes abnormally or a bug causes runaway scaling.
:::

:::interview[How does a load balancer health check work, and what should it point at?]{level=mid}
**The load balancer periodically calls a path on every machine; enough failures and it stops sending requests, enough successes and it resumes.**

For Spring Boot, point it at `/actuator/health/readiness`. The endpoint should be light and only answer "can this machine take requests". If it also checks the database, one database incident marks every machine unhealthy and the system goes fully down instead of partly failing.
:::

:::interview[Why must a service behind an Auto Scaling group be stateless?]{level=mid}
**Because machines are created and removed automatically: anything that lives on one machine is lost, and a user's next request may land on another machine.**

Sessions go to Redis or become tokens, files go to S3, logs are shipped out. Then any machine can stand in for any other, and scaling out is just adding machines.
:::

### Senior

:::interview[Every scale-in or deploy produces a few 502/504 errors. How do you investigate?]{level=senior}
**Usually requests are cut mid-flight: the machine stops while requests are running, or keep-alive connections close out of step.**

- Is the deregistration delay longer than the slowest request?
- Does the app receive SIGTERM and have graceful shutdown on (systemd, or an exec-form `ENTRYPOINT` in a container)?
- Is `timeout-per-shutdown-phase` long enough?
- Occasional 502s even in normal operation: the app's keep-alive is shorter than the ALB idle timeout.
- New machines receive traffic too early: point the health check at readiness and lengthen the grace period.
:::

:::interview[Load grows 5x in two minutes and Auto Scaling can't keep up. What do you do?]{level=senior}
**Auto scaling reacts no faster than machine launch time plus app startup time, so shorten that and keep headroom ready.**

- Shorten startup: bake everything into the AMI instead of installing in user data; cut JVM start time.
- Scale earlier: lower the target tracking value (say 40% instead of 70%) so there is always spare capacity.
- Predictable load: scheduled scaling; ASGs also offer warm pools of pre-initialised machines.
- Protect the rest: rate limiting and queues, so overload doesn't take the whole system down.
:::

## Useful phrases for interviews

- "The ALB only forwards requests to healthy targets in the target group."
- "The health check points at the readiness endpoint, not at the database."
- "We scale out on CPU and scale in slowly."
- "A new AMI means a new launch template version and an instance refresh."
- "Connection draining lets in-flight requests finish before the instance goes away."
- "The deregistration delay is longer than our slowest request."
- "Instances are stateless, so any of them can be replaced at any time."
- "Burstable instances are fine for low, spiky load."

---

Self-compiled notes from official documentation and hands-on practice.
