---
status: hidden
title: "What is the Twelve-Factor App? How do config and stateless processes apply to Spring Boot?"
level: mid
access: pro
order: 940
subtopic: delivery
tier: extended
tags: [twelve-factor, cloud-native, config]
posts: [twelve-factor-app, kubernetes-cho-backend-dev]
related: [ci-cd-pipeline-stages-spring-boot, logging-levels-stdout-structured, kubernetes-pod-deployment-service]
quiz:
  question: "A Spring Boot app keeps user sessions in pod memory. After scaling to 3 pods, users get logged out at random. Per 12-Factor, how do you fix it?"
  options:
    - "Build a separate image per pod with different session settings"
    - "Write sessions to a file in the container so every pod can read it"
    - "Move sessions out (Redis or JWT) so the processes are stateless"
    - "Keep a single pod, because 12-Factor forbids horizontal scaling"
  answer: 2
  why: "Stateless processes keep sessions in Redis or a JWT, so any pod can serve any request. A file inside a container exists only in that pod and is lost when the pod dies."
  wrong:
    - "12-Factor wants one build that runs everywhere, and different images still cannot read a session held in another pod's RAM."
    - "Each container has its own filesystem, so other pods cannot read that file, and it is lost when the pod is replaced."
    - "12-Factor encourages scaling out by adding processes; a single pod is also a single point of failure."
---

## Short answer

12-Factor is a set of principles for apps that run in the cloud: config from the environment, stateless processes, fast startup, graceful shutdown, and logs to stdout.

```mermaid
flowchart TD
  B["Build: one image from code"] --> R["Release: image + config<br/>env vars, ConfigMap"]
  R --> P["Run: many<br/>stateless processes"]
  P --> S["Session, files outside<br/>Redis, S3"]
  P --> L["Logs to stdout"]
```

**3 points to say:**

1. Config lives outside the image.
2. No state kept in the pod.
3. The DB and Redis can fail at any time.

## 1. One image runs in both staging and production

```bash
docker run -e SPRING_DATASOURCE_URL=jdbc:postgresql://staging-db/shop shop:1.8.0
docker run -e SPRING_DATASOURCE_URL=jdbc:postgresql://prod-db/shop shop:1.8.0
```

Both commands use the same `shop:1.8.0`; only the DB address differs. Spring Boot maps `SPRING_DATASOURCE_URL` to `spring.datasource.url`, and environment variables take priority over the `application.yml` in the jar. So the build tested in staging is exactly the build that reaches production.

A password in `application-prod.yml` breaks this principle: anyone who can pull the image sees it, and changing it means a rebuild.

## 2. Sessions in pod memory log users out

With one pod nobody notices. Scale to 3, and a user who logged in on pod 1 has the next request land on pod 2, which has no session for them, so they are asked to log in again.

Anything that must outlive a request belongs outside the pod: sessions in Redis or a JWT, uploads in S3. Then any pod can serve any request.

## 3. Timeouts and retries for the DB, Redis and Kafka

12-Factor treats the DB, Redis and Kafka as services attached by URL, so moving to another host is only a config change. They run outside the app, so at times they will be slow or down. Set short timeouts, limit retries, and add a circuit breaker so one slow service doesn't hold every thread.

## Follow-up questions

- **`@Scheduled` in a service with 6 replicas?** The job runs 6 times. Use ShedLock or a Kubernetes CronJob.
- **Changed a ConfigMap but the app still uses the old config?** Environment variables are set only when the container starts, so roll the pods out again.
- **Trap:** 12-Factor came from Heroku, so people often write it off as outdated. Kubernetes still assumes apps follow it; one that writes uploads to the pod's disk loses them when the pod is replaced.
