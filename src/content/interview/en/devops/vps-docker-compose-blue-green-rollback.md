---
status: hidden
title: "One VPS, no Kubernetes: how do you do blue-green deploys with Docker Compose behind Nginx and roll back in seconds?"
level: senior
access: pro_only
order: 1000
subtopic: delivery
tier: extended
tags: [deployment, blue-green, docker-compose, nginx]
posts: [deploy-spring-boot-vps-systemd-nginx]
related: [blue-green-vs-canary-deployment, docker-compose-when-to-use, db-migration-during-rolling-deploy]
quiz:
  question: "You switched Nginx to green. Five minutes later 500 errors climb. What is the fastest rollback?"
  options:
    - "Rebuild the old image from its Git tag and deploy as usual"
    - "Restore the database from last night's backup"
    - "Stop Nginx to block errors while you investigate"
    - "Point the upstream back at blue, still running, and `nginx -s reload`"
  answer: 3
  why: "Blue is still running, so rollback is an upstream switch and a reload: seconds, no dropped requests. A rebuild takes minutes; a DB restore loses new data."
  wrong:
    - "A rebuild takes minutes while the 500s keep rising, and the old release is already running."
    - "The errors come from the new code, not the data; a restore also loses everything written since last night."
    - "Stopping Nginx takes the whole site down; every request fails instead of some."
---

## Short answer

Run **two copies of the app** side by side: **blue** (serving) and **green** (new), each on its own internal port. Only when green is **healthy** do you switch Nginx's upstream and `reload`. Keep blue **running for a while**: rollback is switching back.

```mermaid
flowchart TD
  U["Users"] --> N["Nginx :443"]
  N -->|"current upstream"| B["blue :8081, old version"]
  N -.->|"after health OK"| G["green :8082, new version"]
  B --> D["Same PostgreSQL"]
  G --> D
```

**3 points to say:**

1. Health-check green before switching.
2. Switch with `nginx -s reload`; no dropped requests.
3. Migrations must work with both versions.

## 1. What are the deploy steps?

Like a guard shift change: the new guard arrives and checks in before the handover, and the old one does not leave right away.

1. `docker compose up -d app-green` with the new image tag.
2. Wait until `curl -fsS localhost:8082/actuator/health/readiness` returns OK.
3. Write `server 127.0.0.1:8082;` into the upstream file, then `nginx -t && nginx -s reload`.
4. Watch errors for 5–10 minutes, then stop blue.

The full script is in the post [Deploy Spring Boot to a Linux VPS](https://steelreed.com/en/posts/deploy-spring-boot-vps-systemd-nginx/).

## 2. What are the trade-offs on one box?

| Gain | Cost |
|---|---|
| Rollback in seconds | double RAM during a deploy |
| No Kubernetes needed | if the box dies, both die |
| Try the new version on its own port | scheduled jobs may run twice |

Size `-Xmx` so both copies fit in RAM; scheduled jobs need a lock (ShedLock).

## 3. What about the database?

Both versions share one DB, so migrations must be **backward compatible**: add columns first, drop them a release later. Details in [migrations during deploys](https://steelreed.com/en/interview/devops/db-migration-during-rolling-deploy/).

## Follow-up questions

- **Are in-flight requests on blue cut?** No: `reload` lets old workers finish their requests before exiting.
- **When do you outgrow this?** When you need several machines, autoscaling or automatic replacement: move to a load balancer + several VMs, or Kubernetes.
- **Trap:** green's migration drops a column, so rolling back to blue fails on the missing column.
