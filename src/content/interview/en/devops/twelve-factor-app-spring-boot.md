---
title: "What is the Twelve-Factor App? How do config and stateless processes apply to Spring Boot?"
level: mid
access: pro
order: 620
subtopic: delivery
tags: [twelve-factor, cloud-native, config]
posts: [twelve-factor-app, kubernetes-cho-backend-dev]
related: [ci-cd-pipeline-stages-spring-boot, logging-levels-stdout-structured, kubernetes-pod-deployment-service]
---

## Short answer

**12-Factor** is a set of principles for apps that run well in the cloud: one codebase, declared dependencies, **config in the environment**, backing services as attached resources, **separate build/release/run**, **stateless processes**, port binding, scaling by adding processes, **fast startup and graceful shutdown**, dev/prod parity, **logs as streams**, one-off admin tasks. Docker and Kubernetes assume apps follow most of them.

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

## Summary

- Config outside the image; profiles only for behaviour differences.
- ConfigMap changes need a rollout (hash in an annotation).
- Stateless: sessions, files and caches live outside the pod.
- Backing services can die: timeouts, retries, circuit breakers.

## Follow-up questions

- **`@Scheduled` in a service with 6 replicas?** The job runs 6 times; use ShedLock, a Kubernetes CronJob or a dedicated worker, and make the job idempotent.
- **What does "disposability" connect to?** Graceful shutdown and probes on Kubernetes.
- **Trap:** "12-factor is a Heroku thing, unrelated to Kubernetes." Kubernetes assumes exactly these principles.

::::deep[12-factor in 2026: what Kubernetes covers, what's dated]
Kubernetes largely handles II, VII, VIII and half of V (images, Services, Deployments/HPA, rollout undo); config and secrets (III), statelessness (VI), graceful shutdown (IX) and logging to stdout (XI) remain the app's job. What's dated, if asked: config now includes mounted secret files and secret managers with rotation; "logs as streams" has grown into telemetry (logs, metrics, traces); health checks, service-to-service security and API contracts are missing. Heroku open-sourced 12-factor in November 2024 and the community rewrote some factor pages in 2025, but there are still 12 factors.
::::
