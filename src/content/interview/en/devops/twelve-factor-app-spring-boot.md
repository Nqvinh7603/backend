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

**12-Factor** is a set of principles for apps that run well in the cloud; the key ones: **config from the environment**, **separate build and run**, **stateless processes**, **fast startup, graceful shutdown**, **logs to stdout**. Kubernetes assumes apps follow them.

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
3. DBs and Redis can fail any time.

## 1. Where does config go?

Like a coffee machine using one recipe in every branch, only the milk and prices differ: the recipe (image) is fixed, the differences are on a label outside (environment variables).

- Things that **differ between deploys** (DB URL, passwords) must be **outside the image**.
- Spring Boot reads env vars like `SPRING_DATASOURCE_URL`.
- An `application-prod.yml` holding passwords breaks the rule.

## 2. What does a stateless process mean?

- Nothing that must outlive a request stays in the pod's memory or disk.
- Sessions in **Redis or JWTs**, uploads to **S3**.
- So any pod can handle any request; keep sessions in the pod and scaling to 3 pods logs users out at random.

## 3. What do backing services need?

DBs, Redis, Kafka attach by URL and **can slow down or die at any time**: short timeouts, limited retries, circuit breakers.

## Follow-up questions

- **`@Scheduled` in a service with 6 replicas?** The job runs 6 times; use ShedLock or a Kubernetes CronJob.
- **Changed a ConfigMap but the app uses old config?** Env vars are read only at startup; roll the pods out again.
- **Trap:** "12-Factor is a Heroku thing, irrelevant to Kubernetes." Kubernetes assumes exactly these principles.
