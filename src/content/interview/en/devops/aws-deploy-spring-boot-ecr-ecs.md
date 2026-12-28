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

CI builds an image, pushes it to ECR (AWS's image registry), then tells ECS to replace the old tasks with tasks running the new image.

```mermaid
flowchart LR
  G["Push code"] --> C["CI: test + build"] --> R["ECR"]
  R --> E["ECS service update"] --> L["ALB"]
```

**3 points to say:**

1. One image per commit, tagged with the commit SHA.
2. ECS replaces old tasks gradually.
3. Turn on the circuit breaker for automatic rollback.

## 1. How CI pushes to ECR and deploys to ECS

CI runs the tests, builds the image with a multi-stage Dockerfile and pushes it to ECR tagged `a1b2c3d`. Then it registers a new task definition pointing at that exact image and updates the service. CI gets into AWS with a role through OIDC, so there is no access key to store.

Because the tag is the SHA, the task definition tells you which code is running. To go back, point the service at the previous task definition.

## 2. Rolling vs blue/green on ECS

ECS rolls by default. A service with 4 tasks, `minimumHealthyPercent` 100 and `maximumPercent` 200 can reach 8 tasks during a deploy, and ECS keeps at least 4 healthy. That is enough for most services.

Blue/green starts a full copy of the new version alongside, then switches traffic at the ALB. If something breaks you switch back, which is quick, but the deploy uses about twice the resources while it lasts. Choose it when a few minutes of errors are already expensive, as in a payment service.

## 3. Failing new tasks: grace period and circuit breaker

New tasks are usually killed because the ALB marks them unhealthy before the JVM is up. Set the service's `healthCheckGracePeriodSeconds` longer than startup time.

If the new version really is broken, ECS keeps retrying. The deployment circuit breaker with rollback enabled stops that and returns the service to the last stable version.

During a deploy both versions share one DB, so migrations must work with the old and the new code. The app also needs graceful shutdown so in-flight requests aren't cut.

## Follow-up questions

- **Stop tags being overwritten?** Enable immutable tags on ECR.
- **Scan images for vulnerabilities?** Use ECR image scanning.
- **Trap:** Deploy the `latest` tag and, when something breaks, you can't tell which version is running and rollback has no clear target.
