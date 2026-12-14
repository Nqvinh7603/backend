---
title: "Deployment strategies: rolling, blue-green, canary, feature flags and zero downtime on Kubernetes"
description: "Recreate, rolling, blue-green, canary, shadow and feature flags compared on rollback, cost and database compatibility; expand/contract migrations so two versions can run side by side; the Kubernetes a backend developer needs (probes, maxSurge/maxUnavailable, resources, PodDisruptionBudget), Spring Boot graceful shutdown and health groups, and what to watch during a canary."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [deployment, kubernetes, canary, blue-green, expand-contract, readiness-probe]
---

:::summary
```mermaid
flowchart LR
  A["Canary 5% traffic"] --> C{"Versus the old version:<br/>5xx, p99, burn rate"}
  C -->|"healthy after N minutes"| D["25%, 50%, 100%"]
  C -->|"bad"| R["Weight back to 0"]
```

- Rolling replaces pods gradually, blue-green swaps the whole fleet, canary sends a small share of traffic first.
- Except for recreate, there's always a time when **old and new run together**: schema and APIs must be compatible both ways.
- Expand/contract: add the new thing, run both, remove the old thing last.
- Readiness decides traffic, liveness decides restarts; liveness must not check the database.
- Feature flags separate deploy from release; canaries need numeric stop criteria.

**Read on if:** you lose a few requests on every deploy, or you're about to change the schema of a table under traffic.
:::

::::sheet
### Deployment strategies
They differ in three things: how fast you can roll back, how much extra capacity it costs, and whether **two versions run at once**.

| Strategy | Rollback | Extra cost |
| --- | --- | --- |
| Rolling (K8s default) | `rollout undo`, also gradual | A few pods |
| Blue-green | Switch router to blue: seconds | Double during switch |
| Canary | Weight back to 0 | Small |
| Feature flag | Turn flag off: instant | Almost zero |

### How a canary runs
Send 1–5% of traffic to the new version, **compare it with the old version at the same time**, grow it if the numbers look good, drop it to 0 if not.

```mermaid
flowchart TD
  A["Canary 5% traffic"] --> B{"Error rate, p99, SLO burn"}
  B -->|good| C["25% then 50%"]
  C --> D["100%, remove old"]
  B -->|bad| R["Weight back to 0"]
```

### Deploy is not release
Deploy puts the binary on machines; release lets users see the feature. A **feature flag** separates the two and can be turned off in seconds.

- **Release flag**: hides unfinished code, lives weeks
- **Kill switch**: turns off a heavy feature under load
- **Experiment flag**: splits users by user id hash

### Schema changes with expand/contract
Versions N and N+1 share one database, so renaming a column takes several releases: **expand**, migrate, and only then **contract**.

```mermaid
flowchart TD
  A["Expand: add phone_number, write both"] --> B["Backfill in batches"]
  B --> C["Read new column, still write both"]
  C --> D["Write only new column"]
  D --> E["Contract: drop phone"]
```

### Three probes and graceful shutdown
**Readiness** decides whether a pod gets traffic, **liveness** decides whether it is restarted, startup shields both during a slow start.

- Liveness checks internal state only, never the DB
- `maxSurge: 1, maxUnavailable: 0`: capacity never drops
- SIGTERM: readiness becomes `REFUSING_TRAFFIC`, in-flight requests finish
- `preStop` sleep, because endpoint removal runs in parallel

### Remember
- Every strategy except recreate runs two versions together.
- Never rename or drop a column with the code change.
- Code rolls back; a `DROP COLUMN` does not.
- A canary needs numeric stop criteria.
### Interview points
- Readiness vs liveness? → Readiness removes from traffic, liveness restarts the container.
- Rename a column with no downtime? → Expand/contract over several releases, each one reversible.
- Blue-green or canary? → Blue-green rolls back instantly; canary limits who sees errors.
### Common mistakes
- A liveness probe that checks the database restarts the whole fleet.
- A 1% canary on low traffic: too few requests to conclude.
- Leaving feature flags in the code forever.
::::

## 1. The problem

Every rolling deploy of 6 pods produces 40–60 502 errors: new pods get traffic before they finish starting, old pods are killed mid-request. Another time, a migration renames `phone` to `phone_number`, and the 3 remaining old pods break immediately.

## 2. Key idea

Strategies differ in rollback speed, extra machines, and how long both versions run together. Both versions always share **one database**, so "rollback" brings back code, not schema.

| Strategy | Rollback | Extra cost | Use when | Don't use when |
| --- | --- | --- | --- | --- |
| Recreate | redeploy the old version | 0 | the versions can't run side by side | downtime isn't acceptable |
| **Rolling** | `kubectl rollout undo` | a few pods | the default | high-risk changes |
| **Blue-green** | switch the router: seconds | double during the switch | you need instant rollback | resources are tight |
| **Canary** | weight back to 0 | small | risky changes with enough traffic | 20 requests/s: 1% isn't enough to conclude |
| **Feature flag** | turn the flag off: instant | near 0 | separating deploy from release | flags live forever and nobody cleans up |

### 2.1 How do you change schema while two versions run?

**Expand/contract** across releases: (1) add the new column, code writes both; (2) backfill old data; (3) code reads the new column; (4) stop writing the old column; (5) drop it only after an observation period. A migration must work with **the code version right before it**. APIs and messages too: adding a field is fine, removing or changing meaning takes a full cycle.

### 2.2 What does each probe check?

| Probe | On failure | Should check |
| --- | --- | --- |
| Startup | restart past the threshold | like liveness, with more time |
| Readiness | removed from the Service, **no restart** | internal state, plus dependencies the pod is useless without |
| Liveness | **container restart** | internal state only (deadlock, stuck) |

## 3. In Spring Boot and Kubernetes

```properties
# application.properties
# /livez and /readyz on the main port
management.endpoint.health.probes.add-additional-paths=true
management.endpoint.health.group.readiness.include=readinessState,db
# SIGTERM: stop accepting, wait for in-flight requests
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=30s
```

```yaml
# Deployment
spec:
  minReadySeconds: 10
  strategy:
    rollingUpdate: { maxSurge: 1, maxUnavailable: 0 }       # always enough pods available
  template:
    spec:
      terminationGracePeriodSeconds: 45                     # > 10 + 30
      containers:
        - name: app
          lifecycle:
            preStop: { exec: { command: ["sleep", "10"] } }   # wait for endpoints to update
```

SIGTERM and removal from endpoints happen **in parallel**; without `preStop` the pod stops accepting connections while the Ingress still sends to it. Other languages: Go must catch SIGTERM and call `server.Shutdown(ctx)`; Node.js calls `server.close()`.

::::deep[Canary: what to watch and when to stop]
Compare the canary with the old version **at the same time**, on signals users can feel:

| Signal | Example stop threshold |
| --- | --- |
| 5xx rate | canary > old + 0.5 percentage points |
| p99 latency | canary > 1.2 × old |
| SLO burn rate | > 10 over 10 minutes |

Burn rate = error rate / (1 − SLO): a 99.9% SLO allows 0.1% errors, so a canary at 0.5% burns at 5. Compute the needed request count first: at 20 requests/s, a 1% canary gets only 120 requests in ten minutes, and one error is already 0.8%.

Sessions in pod memory disappear on deploy; move them to Redis or JDBC rather than relying on sticky sessions.
::::

## 4. Working with AI

**Hand to AI:** writing Deployment, Service and PDB manifests; splitting a column rename into expand/contract steps; writing Prometheus queries for canary criteria.

**Check yourself in AI-written config:**

- [ ] Liveness doesn't check the database or other services.
- [ ] There's a `preStop` sleep and `terminationGracePeriodSeconds` exceeds the sleep plus shutdown time.
- [ ] No migration drops or renames a column in the same release as the code that stops using it.
- [ ] Services with 2+ pods have a PodDisruptionBudget.

## 5. Exercises

### Exercise 1: Count pods in a rolling update

A Deployment with `replicas: 10` uses the defaults `maxSurge: 25%`, `maxUnavailable: 25%`. During rollout, what's the maximum pod count and the minimum available? The service runs at 80% CPU and the AI left the defaults. Should you change them?

::::deep[Solution 1]
- 25% of 10 is 2.5: `maxSurge` rounds **up** to 3, `maxUnavailable` rounds **down** to 2. At most 13 pods, at least 8 available.
- At 80% CPU, 8 pods carrying the load of 10 puts each at 100%. Switch to `maxSurge: 1, maxUnavailable: 0`: always 10 available.
- The cost: one pod at a time, waiting for ready, so rollout takes about 10 startup cycles; if the cluster has no room for an 11th pod, the rollout stalls.
::::

### Exercise 2: Split the `full_name` column

`customer` has `full_name`; a new requirement needs `first_name` and `last_name`, and the service rolls out over 6 pods. The AI proposes one migration: add the columns, backfill, drop `full_name`, shipped with the new code. Review it and write a release plan, with where each step can roll back to.

::::deep[Solution 2]
A single migration like that breaks the old pods immediately (`full_name` is gone) and can't be rolled back. Split it:

1. **R1 expand:** add both columns nullable; code writes all three, still reads `full_name`. Rolling back to R0 is safe.
2. **R2 backfill:** a job splits names for old rows (`WHERE first_name IS NULL`) and logs uncertain splits. Safe.
3. **R3 switch reads:** read the new columns, still write all three, behind a feature flag. Rolling back to R2 is safe.
4. **R4 stop writing `full_name`:** from here you can only roll back to R3.
5. **R5 contract:** after a week of observation, drop `full_name`; move reports, ETL and CDC still reading it first.
::::

## Summary

- Rolling by default, canary for risky changes, blue-green when you need instant rollback.
- Both versions always run together on one database: expand/contract across releases.
- You can roll back code, not a `DROP COLUMN`.
- Readiness removes traffic, liveness restarts; liveness doesn't check the database.
- Pod shutdown: removal from endpoints, `preStop`, SIGTERM, wait for in-flight requests.

Further reading: [Kubernetes for backend developers](/en/posts/kubernetes-cho-backend-dev).

## Useful phrases for interviews

- "During a rolling update, old and new versions share the database, so every migration has to be backward compatible."
- "We rename a column with expand and contract: add, dual-write, backfill, switch reads, then drop."
- "Readiness takes the pod out of the load balancer; liveness restarts it."
- "Liveness should never depend on the database, or a slow database restarts the whole fleet."
- "We deploy behind a feature flag, so release is a config change, not a deploy."
- "Blue-green buys instant rollback at the cost of double capacity."
- "The canary is compared with the baseline over the same window, and it rolls back automatically if the burn rate goes above ten."
- "A preStop sleep gives the ingress time to stop routing before the app closes its listener."
- "A disruption budget protects us during node drains, not during our own rollouts."
- "We can roll back code in a minute, but a dropped column is gone, so destructive migrations come last."

---

Self-compiled notes from official documentation and hands-on practice.
