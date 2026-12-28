---
status: hidden
title: "ECS Fargate, EKS or Lambda for a Java service: how do you choose? How do you handle cold start?"
level: mid
access: pro
order: 1330
subtopic: aws-ops
tags: [aws, ecs, eks, lambda, java]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, kubernetes-requests-limits-jvm-hpa]
quiz:
  question: "Java Lambda cold starts take seconds and slow the first calls. What reduces it while keeping Java and staying on Lambda?"
  options:
    - "Move to EKS"
    - "Lower the function's memory to the minimum"
    - "Raise the function's timeout"
    - "Enable SnapStart (or provisioned concurrency) and cut dependencies"
  answer: 3
  why: "SnapStart restores a snapshot taken after init, so startup is much faster; provisioned concurrency keeps instances warm. Less memory also means less CPU, and a longer timeout does not reduce cold start."
  wrong:
    - "Always-on pods end cold starts, but you give up Lambda and run a whole cluster over a few seconds of delay."
    - "Lambda allocates CPU in proportion to memory, so less memory makes JVM init even slower."
    - "The timeout only lets the function run longer before being cut off; startup time stays the same."
---

## Short answer

ECS Fargate runs containers with no servers to manage, EKS is Kubernetes hosted by AWS, and Lambda runs a function per request. Choose by the number of services, the number of people operating them, and the shape of the load.

| | ECS Fargate | EKS | Lambda |
|---|---|---|---|
| Runs | containers | pods | functions |
| Operations | low | high | very low |
| Fits | few services, small team | already on Kubernetes | sparse, event-driven work |

**3 points to say:**

1. Few services, few operators: ECS Fargate.
2. Already on Kubernetes: EKS.
3. Short, sparse, event-driven jobs: Lambda.

## 1. ECS Fargate or EKS for a small team

If you already have a Spring Boot image, ECS Fargate is the least work: declare CPU, memory and the number of tasks, and AWS looks after the machines. ECS has no control plane fee; the price is that its configuration only works on AWS.

EKS earns its keep when the team already knows Kubernetes or needs its tooling. In return you follow version upgrades and look after the cluster.

For steady load, running ECS or EKS on EC2 is cheaper than Fargate, but you manage the nodes.

## 2. Reducing Java cold starts on Lambda

The first call has to set up an environment, boot the JVM and load classes, so it is slower than Node or Go. Try SnapStart first: AWS snapshots the state after init and restores from it later. Connections, tokens and random seeds created during init are in that snapshot too, so re-create them after the restore.

Cutting dependencies always helps. If it still isn't fast enough, use provisioned concurrency (you pay to keep instances warm) or a GraalVM native image.

## 3. Lambda limits: 15-minute runs and DB connections

A run is capped at 15 minutes, so longer jobs belong in a container. And every Lambda instance holds its own DB connection, so a traffic spike can use up `max_connections`. When calling RDS, go through RDS Proxy.

## Follow-up questions

- **An API with steady load all day?** Containers are usually cheaper than Lambda.
- **Spring Boot on Lambda?** Spring Cloud Function or `aws-serverless-java-container`.
- **Trap:** Setting up EKS for 3 services because other companies use it. Upgrading and watching the cluster costs more than those 3 services get out of it.
