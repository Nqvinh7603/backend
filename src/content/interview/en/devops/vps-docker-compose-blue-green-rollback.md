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

Run the new version (green) on another port next to the one serving traffic (blue). Once green is healthy, switch Nginx's upstream and reload. Keep blue running for a while, so rollback means switching back.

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
2. `nginx -s reload` drops no requests.
3. Migrations must work with both versions.

## 1. Four steps from port 8081 to 8082

Blue is taking all requests on port 8081, and it keeps serving users while green starts up.

1. `docker compose up -d app-green` with the new image tag.
2. Wait until `curl -fsS localhost:8082/actuator/health/readiness` returns OK.
3. Write `server 127.0.0.1:8082;` into the upstream file, then `nginx -t && nginx -s reload`.
4. Watch errors for 5–10 minutes, and stop blue only if all is well.

If 500s climb during step 4, put `8081` back in the upstream and reload. It takes seconds because blue is still running. The full script is in the post [Deploy Spring Boot to a Linux VPS](https://steelreed.com/en/posts/deploy-spring-boot-vps-systemd-nginx/).

## 2. RAM and scheduled jobs while both versions run

During a deploy the machine has to hold two JVMs. Size `-Xmx` so both fit in RAM, or Linux may kill one of them midway. `@Scheduled` jobs can also run in both versions, so they need a lock such as ShedLock.

None of this protects against hardware failure: if the VPS dies, both versions die.

## 3. Migrations must work for both blue and green

Both versions share one PostgreSQL. This release only adds the new column; a later release drops the old one, when you no longer need to roll back to code that uses it. Details in [migrations during deploys](https://steelreed.com/en/interview/devops/db-migration-during-rolling-deploy/).

## Follow-up questions

- **Are requests in flight on blue cut off?** No. After `reload`, the old Nginx workers finish their requests before exiting.
- **When do you outgrow this?** When you need several machines or autoscaling. Then use a load balancer with several VMs, or Kubernetes.
- **Trap:** If green's migration drops a column, pointing Nginx back at blue doesn't stop the errors, because blue's code still reads that column.
