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

All three run your code with less server management, to different degrees. **ECS Fargate** runs containers simply, **EKS** is Kubernetes, **Lambda** runs per request.

| | ECS Fargate | EKS | Lambda |
|---|---|---|---|
| Runs | containers | pods | functions |
| Operations | low | high | very low |
| Fits | few services, small team | already on Kubernetes | sparse, event-driven work |

**3 points to say:**

1. Few services, few operators: ECS Fargate.
2. Already on Kubernetes: EKS.
3. Short, sparse, event-driven jobs: Lambda.

## 1. ECS and EKS

- ECS is simple and tied to AWS, with no control plane fee.
- EKS is standard Kubernetes: many tools, but much more complex.
- Fargate means no nodes to manage; running on EC2 is cheaper for steady load but you manage the nodes.

## 2. Lambda and Java cold start

- The first call must boot a JVM, slower than Node or Go.
- **SnapStart** snapshots after init and restores it, cutting cold start a lot. Anything created during init (connections, tokens, random seeds) is in the snapshot and must be re-created after restore.
- Other options: GraalVM native image, fewer dependencies, provisioned concurrency (costs money).
- A run is capped at 15 minutes. Lambda calling RDS should go through RDS Proxy; otherwise each instance holds its own connection and `max_connections` runs out.

## Follow-up questions

- **An API with steady load all day?** Containers are usually cheaper than Lambda.
- **Spring Boot on Lambda?** Spring Cloud Function or `aws-serverless-java-container`.
- **Trap:** choosing EKS for 3 services because "everyone uses it". The operations cost outweighs the benefit.
