---
title: "The Twelve-Factor App: 12 principles for cloud-ready services, applied to Spring Boot and Kubernetes"
description: "Two teams share one Kubernetes cluster: one grows to 20 pods in a minute, the other logs its users out and returns 502s on every deploy. The twelve principles of 12factor.net explain the difference, in the order you meet them when moving a Spring Boot app to the cloud."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [twelve-factor, cloud-native, externalized-config, graceful-shutdown, stateless-service]
---

:::summary
The twelve principles gather around one idea: the platform may stop, start or copy your app at any moment, so the app shouldn't keep anything to itself. Kubernetes already takes care of some of it. The rest is in your code: config outside the image, no state in the process, a clean shutdown, and logs to stdout.
:::

::::sheet
### What the 12-Factor App is
These are twelve principles for cloud apps, published by Heroku engineers in 2011. The same image runs in every environment, and you scale by adding processes.

- Codebase, dependencies, config, backing services
- Build/release/run, processes, port binding, concurrency
- Disposability, dev/prod parity, logs
- Admin processes run once

### Reading config from environment variables
**Config** is every value that differs between environments, such as database URLs and passwords. If publishing the repo would leak no secret, the config is fully separated.

```yaml
spring:
  datasource:
    url: ${DATABASE_URL:<local default>}
    password: ${DATABASE_PASSWORD}   # missing means no startup
# SPRING_DATASOURCE_URL overrides via relaxed binding
```

### Building the image once for every environment
The image plus one environment's config is a **release**. Production runs exactly the image that was tested.

```mermaid
flowchart TD
  A["Commit"] --> B["Build the image once"]
  B --> C["Tag with commit SHA"]
  C --> D["Release = image + config"]
  D --> E["dev, staging, prod"]
  E -.->|rollback| F["Rerun the previous release"]
```

### Stateless processes
Data that outlives a request belongs in a **backing service** such as Redis, because the next request may reach another process.

| Violation | Fix |
| --- | --- |
| `HttpSession` + sticky sessions | JWT or Spring Session on Redis |
| Files in `/tmp/uploads` | Push to S3 |
| `@Scheduled` in a web app | CronJob, ShedLock, idempotent job |

### Graceful shutdown on Kubernetes
With **graceful shutdown**, an app that receives SIGTERM stops taking new requests and finishes the ones in progress before it exits.

- Use the exec form of `ENTRYPOINT` so the JVM gets SIGTERM
- `preStop` sleeps while the load balancer drops the pod
- Readiness fails as soon as shutdown begins
- The grace period must exceed preStop plus drain time

### Remember
- Log JSON to stdout and don't write log files in a container.
- Run migrations as a separate task from the same image.
- Test with Testcontainers instead of H2 to match production.
- Environment variables leak easily, so keep secrets in mounted files or a secret manager.
### Interview points
- Do Spring profiles violate 12-factor? → Yes, if they hold URLs and passwords for each environment.
- How do you deploy without dropping requests? → Use an exec entrypoint, preStop, readiness and graceful shutdown.
- How often does `@Scheduled` run on 6 replicas? → 6 times, so move it to a CronJob or use ShedLock.
### Common mistakes
- Committing `application-prod.yml` with production passwords to Git.
- Using the `latest` tag, so nobody knows which version to roll back to.
- Using shell-form `ENTRYPOINT`, so the JVM may miss SIGTERM and get SIGKILL.
::::

Two teams run on the same Kubernetes cluster. Team A goes from 2 to 20 pods in a minute, and a bad release is rolled back in 30 seconds. Every deploy by team B gives clients a few dozen 502 errors, and adding pods logs users out. The difference is in how the apps are written, which engineers at Heroku summed up in twelve items at 12factor.net in 2011.

## Build one image for every environment, keep config outside

**Build once and supply config at run time, and what runs in production is exactly what was tested.**

```mermaid
flowchart LR
  A["One codebase"] --> B["Build the image once"]
  B --> C["Release = image + config"]
  E["Config from the environment"] --> C
  C --> D["Run: many stateless processes"]
  D --> L["Logs to stdout"]
```

Team B builds three times for three environments, with the database password in `application-prod.yml`. The production build has never been tested, and anyone who can read the repo has the password.

```yaml
# application.yml (Spring Boot 4): defaults for local, environment overrides in production
spring:
  datasource:
    url: ${DATABASE_URL:jdbc:postgresql://localhost:5432/booking}
    password: ${DATABASE_PASSWORD}          # no default: missing means no startup
  lifecycle:
    timeout-per-shutdown-phase: 20s
server:
  shutdown: graceful
---
# Dockerfile
# exec: the JVM is PID 1 and receives SIGTERM. Keep comments on their own line
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
---
# deployment.yaml (excerpt)
terminationGracePeriodSeconds: 40           # > preStop 5s + drain 20s
lifecycle:
  preStop:
    sleep: { seconds: 5 }                   # let the ingress drop the pod before closing the listener
```

- One codebase per service, all libraries in `pom.xml`, the image tagged with the commit.
- An image joined with one environment's config is a release. Going back means running the previous release.
- Config is whatever differs between environments. If opening the repo to the world would leak nothing, you have separated enough.
- The password deliberately has no default: if it is missing, the app doesn't start.
- Environment variables leak easily through logs and debug pages, so mount secrets as files or use a secret manager.

Keep the dev machine close to production too: test on PostgreSQL with Testcontainers, not on H2.

## Store sessions in Redis so adding pods keeps users logged in

**When a process keeps nothing that has to outlive a request, any pod can answer any request.**

| Now inside the pod | Move it to |
| --- | --- |
| `HttpSession` in memory | Redis, with Spring Session |
| Uploaded files | S3 |
| `@Scheduled`, which runs five times on five pods | A Kubernetes CronJob, or ShedLock so only one pod runs it each time |

Sticky sessions only hide the problem until the next deploy replaces the pod holding the session. Either way, a background job should be safe to run again.

The database, Redis and S3 are all attached through config, so changing one means changing a URL.

## Graceful shutdown to avoid 502 errors on deploy

**A deploy has no 502s when the JVM receives SIGTERM, the app finishes its requests, and the load balancer stops sending in time.**

1. Write `ENTRYPOINT` as an array so SIGTERM goes straight to Java. With `ENTRYPOINT java -jar app.jar`, a shell receives it and doesn't pass it on, and the container ends in SIGKILL.
2. Spring Boot stops accepting requests and finishes those in progress. This has been the default since 3.4.
3. `preStop` sleeps 5 seconds, because the load balancer hears about the stop a few seconds late.
4. Add 5 seconds of sleep and 20 to finish, and set `terminationGracePeriodSeconds` to 40 to leave room.

## Logs to stdout, port binding and database migrations

**A pod can disappear at any moment, so neither your logs nor a long migration should depend on it.**

| Item | How |
| --- | --- |
| Logs | Print to stdout for the platform to collect. A file in the container goes when the pod goes |
| Port binding | Built in: Spring Boot opens its own HTTP port |
| Quick migration, small service | Flyway at startup is still fine |
| Long migration | A Kubernetes Job from the same image, before pods are replaced |

With a long migration at startup, the pod is taken for dead and restarted halfway.

Databases and message brokers exist to keep state, so don't force them into these twelve items. They need a StatefulSet and volumes, or a managed service.

## Exercises

### Exercise 1: Find the errors in an AI's graceful shutdown config

An AI presents this config as "zero downtime, graceful shutdown enabled". Find two problems that still cut requests off during a deploy.

```yaml
# Dockerfile
ENTRYPOINT java -jar /app/app.jar
# deployment.yaml
terminationGracePeriodSeconds: 20
lifecycle: { preStop: { sleep: { seconds: 10 } } }
# application.yml
spring.lifecycle.timeout-per-shutdown-phase: 20s
```

::::deep[Solution to Exercise 1]
`ENTRYPOINT` uses the shell form, so SIGTERM may never reach the JVM and the graceful part doesn't run. Change it to `ENTRYPOINT ["java", "-jar", "/app/app.jar"]`.

The time doesn't add up either. Sleeping 10 seconds and then finishing for 20 makes 30, and only 20 are allowed. Spring gets about 10 seconds in before it is killed. Raise `terminationGracePeriodSeconds` to 40.

Check the first with `docker stop`: if it takes exactly 10 seconds and the container exits with 137, the JVM didn't receive the signal; 143 means it did. Check both by running load during `kubectl rollout restart` and counting 5xx responses.
::::

### Exercise 2: Sticky sessions and @Scheduled with 4 replicas

The service runs 4 replicas. Users keep getting logged out, and an AI says to keep sticky sessions and raise the timeout. The reconciliation job `@Scheduled(cron = "0 0 2 * * *")` runs four times a night, and it says to add `synchronized`. What is wrong with each?

::::deep[Solution to Exercise 2]
A sticky session is still lost when the pod holding it is replaced, and pods are replaced on every deploy. Move sessions to Redis with Spring Session, then turn sticky sessions off.

`synchronized` only locks inside one JVM. Four replicas are four JVMs, so the job still runs four times at 2 a.m. Turn it into a CronJob, or use ShedLock so the lock lives in the database. And let the job recognise what has already been reconciled, in case it does run again.
::::

Building the image and moving it through environments is covered in more depth in [CI/CD for backend](https://steelreed.com/en/posts/ci-cd-pipeline-cho-backend/).

## Useful phrases for interviews

- "We build the image once and promote the same artifact from staging to production."
- "Config that varies between deploys comes from the environment; secrets are mounted from a secret manager."
- "Our services are stateless, so any pod can serve any request and we don't need sticky sessions."
- "On SIGTERM the app fails its readiness check, drains in-flight requests, and then exits."
- "We scale out by adding processes, and each process type, web or worker, scales on its own."
- "Logs go to stdout as structured JSON, and the platform decides where they're shipped."
- "Migrations run as a one-off Job from the same image, and they're always backward compatible."
- "Testcontainers gives us dev/prod parity: the tests run against the same PostgreSQL version as production."
