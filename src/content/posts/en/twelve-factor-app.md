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

Two teams run on the same Kubernetes cluster. Team A goes from 2 to 20 pods in a minute, and when a release is bad it is back on the old one in 30 seconds. Team B builds a separate jar for each environment. Every deploy gives clients a few dozen 502 errors, and adding pods logs users out.

The platform is identical, so the difference is in how the apps are written. In 2011 engineers at Heroku collected what an app needs to live on a platform like this into twelve items and published them at 12factor.net. This post leaves their order aside and follows the errors team B runs into.

## Build one image for every environment, keep config outside

Team B builds three times for three environments, because the database URL and password sit in `application-prod.yml`, packed into the jar. So what runs in production has never been tested, and anyone who can read the repo has the password.

```mermaid
flowchart LR
  A["One codebase"] --> B["Build the image once"]
  B --> C["Release = image + config"]
  E["Config from the environment"] --> C
  C --> D["Run: many stateless processes"]
  D --> L["Logs to stdout"]
```

Each service has one codebase, lists all its libraries in `pom.xml`, and is built once into an image tagged with the commit. Join the image with the config of one environment and you have a release, and going back means running the previous release. Config is whatever differs between environments. To find out whether you have separated all of it, ask yourself: if this repo were opened to the whole world right now, would anything leak?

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

The database URL has a default for the dev machine. The password deliberately has none: if it is missing the app doesn't start, which beats starting and failing later. Environment variables are handy for ordinary config but leak easily through logs and debug pages, so I would mount secrets as files or fetch them from a secret manager.

Keeping the dev machine close to production belongs here too. The most common gap is testing on H2 while production runs PostgreSQL. Use Testcontainers and test on the real PostgreSQL.

## Store sessions in Redis so adding pods keeps users logged in

Team B's users are logged out because `HttpSession` lives in the memory of one pod. When the next request lands on another pod, that pod doesn't know who they are. Sticky sessions hide the problem until the next deploy, when the pod holding the session is replaced.

The fix is to keep nothing in the process that has to outlive a request. Sessions move to Redis with Spring Session, and uploaded files go to S3. The database, Redis and S3 are all services attached through config, so changing one means changing a URL. Now any pod can answer any request, and you handle more load by adding processes.

One thing is often forgotten when adding pods: `@Scheduled`. With five pods the report job runs five times and the customer gets five emails. Move it to a Kubernetes CronJob, or use ShedLock so only one pod runs it each time. Either way, the job should be safe to run again.

## Graceful shutdown to avoid 502 errors on deploy

A pod can be stopped at any moment, so the app has to start fast and shut down without cutting off requests in progress. Kubernetes announces the stop with SIGTERM. If the Dockerfile says `ENTRYPOINT java -jar app.jar`, the main process is usually a shell. It receives the signal and doesn't pass it to the JVM, and when time runs out the whole container is stopped with SIGKILL. The array form in the config above delivers the signal straight to Java. Spring Boot then stops accepting new requests and finishes the ones in progress. That has been the default since 3.4; `graceful` is written out to make it visible.

There is one more window for errors. When Kubernetes stops a pod, the load balancer only hears about it a few seconds later. The 5-second sleep in `preStop` waits for that. Then add it up: 5 seconds of sleep and 20 to finish, so a `terminationGracePeriodSeconds` of 40 leaves some room.

## Logs to stdout, port binding and database migrations

Print logs to stdout and let the platform collect them. If you write to a file inside the container, the logs go when the pod goes. Spring Boot opens its own HTTP port without a separate Tomcat, so the item called port binding comes for free.

Database migrations are best run as a separate task from the same image, before the pods are replaced. Letting Flyway run at startup is still fine for a small service with quick migrations. With a long one, the pod sits waiting, is taken for dead and gets restarted halfway. At that point, move it to a Kubernetes Job.

Don't force everything into these twelve items. Databases and message brokers exist to keep state. They need a StatefulSet and volumes, or a managed service if you would like less to worry about.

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
