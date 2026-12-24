---
status: hidden
title: "How do you build a deploy pipeline for Spring Boot on AWS (ECR then ECS)? Rolling vs blue/green?"
level: mid
access: pro
order: 1350
subtopic: aws-ops
tags: [aws, ecr, ecs, ci-cd, deploy]
posts: [ci-cd-pipeline-cho-backend, chien-luoc-deploy-rolling-blue-green-canary]
related: [ci-cd-pipeline-stages-spring-boot, blue-green-vs-canary-deployment, docker-image-container-registry, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "A rolling ECS deploy is running and the new tasks keep crashing and never become healthy. Which setting rolls back to the old version automatically?"
  options:
    - "Use the `latest` tag for the image"
    - "Double the number of old tasks"
    - "Deployment circuit breaker with rollback enabled"
    - "Turn off the target group health check"
  answer: 2
  why: "The circuit breaker detects that new tasks fail to start and rolls back to the stable version. The `latest` tag hides which version runs, and disabling health checks only hides the failure."
  wrong:
    - "The `latest` tag only decides which image is pulled, and it hides which version runs, making a rollback harder."
    - "More old tasks only keep capacity; the broken deployment keeps trying to start new tasks."
    - "Dropping the health check does not stop the crashes, and ECS loses a signal that the new version is bad."
---

## Short answer

The pipeline builds an image, pushes it to **ECR** (AWS's image registry), then tells **ECS** to replace old tasks with tasks running the new image.

```mermaid
flowchart LR
  G["Push code"] --> C["CI: test + build"] --> R["ECR"]
  R --> E["ECS service update"] --> L["ALB"]
```

**3 points to say:**

1. Every commit builds an image tagged with the commit SHA.
2. ECS replaces old tasks with new ones gradually.
3. Failed health checks trigger an automatic rollback.

## 1. The steps

- Test, build the image (multi-stage Dockerfile), push to ECR with the SHA tag, never `latest`.
- Register a new task definition pointing at that image, then update the service.
- CI signs in to AWS with an OIDC role, with no stored access key.

## 2. Rolling or blue/green?

- **Rolling** (default): `minimumHealthyPercent` and `maximumPercent` decide how many tasks change at once. Cheap and simple.
- **Blue/green**: start the new version alongside, switch traffic at the ALB, roll back by switching back. Costs double the resources for a while.

## 3. What a smooth deploy needs

Correct health checks, graceful shutdown, and DB migrations compatible with both old and new versions.

A common failure: new tasks are marked unhealthy by the ALB and replaced in a loop because the JVM is not up yet. Set the service's `healthCheckGracePeriodSeconds` longer than startup time.

## Follow-up questions

- **Stop tags being overwritten?** Enable immutable tags on ECR.
- **Scan images for vulnerabilities?** ECR image scanning.
- **Trap:** deploying the `latest` tag. You don't know which version runs and rollback has no clear target.
