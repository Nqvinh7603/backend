---
title: "What is the Twelve-Factor App? How do config and stateless processes apply to Spring Boot?"
level: mid
access: pro
order: 620
subtopic: delivery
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
---

## Short answer

**12-Factor** is a set of principles for apps that run well in the cloud; the key ones are **config in the environment**, **separate build/release/run**, **stateless processes**, **fast startup, graceful shutdown**, **logs as streams**. Docker and Kubernetes assume apps follow them.

```mermaid
flowchart TD
  B["Build: one image from code"] --> R["Release: image + config<br/>env vars, ConfigMap"]
  R --> P["Run: many<br/>stateless processes"]
  P --> S["Session, files outside<br/>Redis, S3"]
  P --> L["Logs to stdout"]
```

**3 points to say:**

1. **Config outside the image** (env vars, relaxed binding); profiles only for **behavior differences**; a ConfigMap change needs a **rollout** (hash in an annotation).
2. **Stateless**: sessions in Redis or JWT, files in S3, so any pod can serve any request.
3. **Backing services** attach by URL and can die: **short timeouts, bounded retries, circuit breakers**.

## 1. Where does config live?

- Config is what **differs between deploys** (DB URL, credentials, feature flags): it must live **outside the image**.
- Spring Boot reads environment variables through **relaxed binding** (`SPRING_DATASOURCE_URL`).
- A profile holding **per-environment values** (`application-prod.yml` with passwords) is a violation; a profile for **behaviour differences** (mocks enabled in `local`) is fine.

## 2. You changed a ConfigMap but the app still runs the old config?

- **That's expected**: env vars are read only at process start.
- Mounted files update after **about a minute** (not with `subPath`), but Spring doesn't reread them.
- Standard fix: put **a hash of the config in a pod-template annotation** so config changes trigger a rollout.

## 3. What does a stateless process mean?

- Nothing that must outlive a request sits in memory or on local disk.
- Sessions in **Redis or a JWT**, uploads to **S3**, local caches only as an optimisation.
- So any pod can serve any request, and you can scale and restart freely.

## 4. What do backing services need?

DB, Redis and Kafka are attached by URL and **can slow down or die at any time**: short timeouts, bounded retries, circuit breakers, a fallback if Redis is only a cache.

## Follow-up questions

- **`@Scheduled` in a service with 6 replicas?** The job runs 6 times; use ShedLock, a Kubernetes CronJob or a dedicated worker, and make the job idempotent.
- **What does "disposability" connect to?** Graceful shutdown and probes on Kubernetes.
- **Trap:** "12-factor is a Heroku thing, unrelated to Kubernetes." Kubernetes assumes exactly these principles.

::::deep[12-factor in 2026: what Kubernetes covers, what's dated]
Kubernetes largely handles II, VII, VIII and half of V (images, Services, Deployments/HPA, rollout undo); config and secrets (III), statelessness (VI), graceful shutdown (IX) and logging to stdout (XI) remain the app's job. What's dated, if asked: config now includes mounted secret files and secret managers with rotation; "logs as streams" has grown into telemetry (logs, metrics, traces); health checks, service-to-service security and API contracts are missing. Heroku open-sourced 12-factor in November 2024 and the community rewrote some factor pages in 2025, but there are still 12 factors.
::::
