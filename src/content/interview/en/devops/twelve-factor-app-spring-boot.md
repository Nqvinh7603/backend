---
title: "What is the Twelve-Factor App? How do config and stateless processes apply to Spring Boot?"
level: mid
access: pro
order: 60
tags: [twelve-factor, cloud-native, config]
posts: [twelve-factor-app, kubernetes-cho-backend-dev]
related: [build-once-promote-artifact, logging-levels-stdout-structured, kubernetes-pod-deployment-service]
---

## Short answer

Twelve-Factor is a set of principles for apps that run well in the cloud: one codebase, explicit dependencies, config in the environment, backing services as attached resources, separate build/release/run, stateless processes, port binding, scale out via processes, fast startup and graceful shutdown, dev/prod parity, logs as streams, and one-off admin processes. Docker and Kubernetes assume your app follows most of them.

## Deep dive

### Config

Config is whatever varies between deploys (DB URL, credentials, feature flags) and must live outside the image. Spring Boot reads environment variables via relaxed binding (`SPRING_DATASOURCE_URL`). A profile holding per-environment values (`application-prod.yml` with passwords) violates the rule; a profile for behavioural differences (mocks enabled in `local`) is fine.

On Kubernetes, config comes from ConfigMaps/Secrets. Changing a ConfigMap while the app keeps running the old config is expected: env vars are read only at process start, and mounted files update after about a minute (not with `subPath`) but Spring does not re-read them. The standard fix is to put a hash of the config into a pod template annotation so config changes trigger a rollout.

### Stateless processes

Nothing that must outlive a request lives in process memory or local disk: sessions in Redis or a JWT, uploads in S3, local caches are only an optimisation. Any pod can then serve any request, and pods can be scaled and restarted freely.

### Backing services

DB, Redis and Kafka are attached by URL and can be slow, die or be swapped at any time: use short timeouts, bounded retries, circuit breakers, and a fallback if Redis is just a cache.

## Tips & follow-ups

- Follow-up: "You add `@Scheduled` to a service running 6 replicas?" — the job runs 6 times; use ShedLock, a Kubernetes CronJob or a dedicated worker, and make the job idempotent.
- Strong signal when asked what is outdated: config now includes secrets mounted as files and secret managers with rotation; "logs as streams" has grown into telemetry (logs, metrics, traces); health checks, service-to-service security and API contracts are missing.
- Which factors still matter in 2026: Kubernetes mostly handles II, VII, VIII and half of V (image, Service, Deployment/HPA, rollout undo); config and secrets (III), statelessness (VI), graceful shutdown (IX) and logs to stdout (XI) are still the app's job. Heroku open-sourced the methodology in November 2024 and the community rewrote several factor pages in 2025, but there are still twelve factors.
- The "disposability" factor maps directly to graceful shutdown and probes on Kubernetes.
- **Common misconception:** twelve-factor is a Heroku thing unrelated to Kubernetes; Kubernetes assumes exactly these principles.
