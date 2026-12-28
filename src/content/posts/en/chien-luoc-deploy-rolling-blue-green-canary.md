---
title: "Deployment strategies: rolling, blue-green, canary, feature flags and zero downtime on Kubernetes"
description: "Every deploy of 6 pods gives clients 40 to 60 errors, and one renamed column takes three old pods down with it. How to set up Kubernetes and Spring Boot so no request is dropped, change a schema over several releases, and tell when you need a canary, blue-green or a feature flag."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [deployment, kubernetes, canary, blue-green, expand-contract, readiness-probe]
---

:::summary
A rolling update is the default choice. To keep it from dropping requests, a new pod has to be ready before it gets traffic, and an old pod has to wait until traffic stops before it shuts down. Meanwhile both versions share one database, so a schema change is spread over several releases. Risky changes go to a small share of traffic first, or stay behind a feature flag.
:::

::::sheet
### Rolling, blue-green, canary and feature flags compared
The strategies differ in how fast you can roll back and how much extra capacity they need.
| Strategy | Rollback | Extra cost |
| --- | --- | --- |
| Rolling (K8s default) | `rollout undo`, pod by pod | A few pods |
| Blue-green | Switch the router back in seconds | Double during the switch |
| Canary | Cut canary traffic to 0 | Small |
| Feature flag | Turn the flag off in seconds | Almost zero |

### Steps of a canary deployment
A **canary** sends 1–5% of traffic to the new version and compares it with the old one over the same period. Good numbers mean more traffic, bad ones mean 0.

```mermaid
flowchart TD
  A["Canary 5% traffic"] --> B{"Error rate, p99, SLO burn"}
  B -->|good| C["25% then 50%"]
  C --> D["100%, remove old"]
  B -->|bad| R["Weight back to 0"]
```

### Separating deploy and release with a feature flag
Deploying puts code on the servers, and releasing lets users see the feature. A **feature flag** separates the two.

- A release flag hides unfinished work
- A kill switch turns off a heavy feature under load
- An experiment flag splits users by a hash of the user id

### Schema changes with expand/contract
The old and new versions share one database, so renaming a column takes several releases. **Expand/contract** adds the new column, moves the data, and only then drops the old one.

```mermaid
flowchart TD
  A["Expand: add phone_number, write both"] --> B["Backfill in batches"]
  B --> C["Read new column, still write both"]
  C --> D["Write only new column"]
  D --> E["Contract: drop phone"]
```

### The three Kubernetes probes and graceful shutdown
Readiness decides whether a pod gets traffic, liveness whether the container restarts. The startup probe delays both until the app has started.

- Liveness checks state inside the app only, never the DB
- `maxSurge: 1, maxUnavailable: 0` keeps the full pod count
- On SIGTERM, the app finishes running requests, then stops
- `preStop` waits a few seconds so the Ingress stops sending

### Remember
- Every strategy except recreate runs two versions together.
- Never rename or drop a column in the same release as the code.
- You can roll back code, but not a `DROP COLUMN`.
- A canary needs numeric stop criteria.
### Interview points
- How do readiness and liveness differ? → Failed readiness stops traffic, failed liveness restarts the container.
- How do you rename a column with no downtime? → Use expand/contract over several releases.
- Blue-green or canary? → Blue-green for a fast rollback, canary so few users see errors.
### Common mistakes
- Liveness checks the database, so a slow DB restarts every pod.
- A 1% canary on low traffic gets too few requests to conclude.
- Old feature flags are never removed.
::::

The team deploys a 6-pod service with a rolling update. Every time, clients see 40 to 60 errors with status 502, and then everything is normal again. Before anyone gets around to it, a release renames the column `phone` to `phone_number`. The migration finishes and the three old pods still waiting to be replaced start failing at once, because the column they read is gone.

The two look unrelated, but both happen in the same window, while old and new pods are alive together. A rolling update replaces pods a few at a time, so every deploy has that window.

## Avoiding 502s in a rolling update with readiness and preStop

Some of the 502s come from new pods that receive requests while Spring is still starting. The readiness probe handles this: until a pod says it is ready, the Service sends it nothing.

The rest come from old pods. When Kubernetes stops a pod, it sends SIGTERM and removes the pod from the list of traffic targets, and the two happen in parallel. The app stops accepting connections right away, while the Ingress finds out a few seconds later. Requests that land in those seconds become 502s.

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

`preStop` makes the pod sleep for 10 seconds before the app receives SIGTERM, long enough for the Ingress to stop sending. After that the app has up to 30 seconds to finish what it is doing. `terminationGracePeriodSeconds` covers both parts, so it has to be more than 40. Past that, Kubernetes sends SIGKILL and running requests are cut off. `server.shutdown=graceful` has been the default since Spring Boot 3.4; it is written out for anyone on an older version. `maxUnavailable: 0` keeps the full number of pods during the change. In return the rollout is slower and the cluster needs room for one extra pod.

## A liveness probe should not check the database

When readiness fails, the pod stops getting traffic for a while. When liveness fails, the container is restarted. Many teams point both at the same endpoint, one that checks the database. Then one day the database is slow, liveness fails in every pod, the whole fleet restarts together, and all of it opens new connections to a database that is already overloaded. Liveness should only look at the state inside the app.

The line `readinessState,db` above has a benefit and a cost. If only one pod loses its database connection, that pod stops getting traffic, which is what you want. If the database itself is down, every pod stops getting traffic. When your app can still do something useful without the database, remove `db`.

## Renaming a column without downtime using expand/contract

Back to `phone`. A migration has to work with the version of the code just before it, so the rename is spread over several releases. This is called expand/contract:

1. Add `phone_number`; the code writes to both columns.
2. Copy the old data over in batches.
3. Read from the new column, still writing both.
4. Stop writing the old column.
5. Watch for a while, and only then drop `phone`.

If the only reason is a nicer name, I wouldn't do it. When you do have to, this way you can go back one step whenever something goes wrong. `kubectl rollout undo` only brings the code back, and a column you have `DROP`ped takes its data with it. APIs and messages between services follow the same rule: you can add a field any time, but removing one waits until everybody has stopped using it.

## Canary, blue-green and feature flags for risky changes

Most releases are fine with a rolling update. A risky change, such as a new way of calculating prices, should reach a small group of users first. A canary sends about 5% of traffic to the new version and compares it with the old one over the same period:

```mermaid
flowchart LR
  A["Canary 5% traffic"] --> C{"Versus the old version:<br/>5xx, p99, burn rate"}
  C -->|"healthy after N minutes"| D["25%, 50%, 100%"]
  C -->|"bad"| R["Weight back to 0"]
```

Write down the numbers that stop it before you start, for example a 5xx rate 0.5 percentage points above the old version, or a p99 more than 1.2 times higher. Burn rate is the error rate divided by the errors your SLO allows: an SLO of 99.9% allows 0.1%, so a canary failing 0.5% has a burn rate of 5. Also check that you will have enough requests to conclude anything. At 20 requests a second, a 1% canary sees only 120 requests in ten minutes, and a single error is already 0.8%.

If you need to be able to go back within seconds, blue-green fits better: build the whole new fleet next to the old one, switch the router, and switch it back if things go wrong. You pay for twice the machines during the change, and there is still only one database. A feature flag ships the code first with the feature hidden, then turns it on for one group of users after another. Set a date for removing the flag, because after a few months nobody dares to touch it.

## Exercises

### Exercise 1: Count pods with maxSurge and maxUnavailable

A Deployment with `replicas: 10` keeps the defaults `maxSurge: 25%`, `maxUnavailable: 25%`. During a rollout, how many pods exist at most, and how many are serving at least? If the service runs at 80% CPU, should you keep the defaults?

::::deep[Solution to Exercise 1]
25% of 10 is 2.5. `maxSurge` rounds up to 3 and `maxUnavailable` rounds down to 2. So there are at most 13 pods and at least 8 serving.

At 80% CPU, 8 pods carrying the load of 10 means each one reaches 100%. Change to `maxSurge: 1, maxUnavailable: 0` so there are always 10.

In return, only one pod is replaced at a time and each has to become ready, so the rollout takes about 10 startups. If the cluster has no room for an eleventh pod, it stands still.
::::

### Exercise 2: Split the `full_name` column without downtime

The `customer` table has `full_name`, a new requirement needs `first_name` and `last_name`, and the service runs a rolling update over 6 pods. An AI suggests a single migration shipped with the new code: add two columns, copy the data, drop `full_name`. Rewrite the plan and note, for each release, how far back you can go.

::::deep[Solution to Exercise 2]
As suggested, old pods fail at once because `full_name` is gone, and there is no way back. Split it:

1. R1: add two nullable columns; the code writes all three and still reads `full_name`. You can go back to R0.
2. R2: a job splits names for old rows (`WHERE first_name IS NULL`) and logs the ones it isn't sure about. You can go back.
3. R3: read from the two new columns, behind a feature flag, still writing all three. You can go back to R2.
4. R4: stop writing `full_name`. From here you can only go back to R3.
5. R5: after a week of watching, drop `full_name`. Before that, move every report, ETL job and CDC consumer that still reads it.
::::

If pods, Services and probes are new to you, read [Kubernetes for backend developers](https://steelreed.com/en/posts/kubernetes-cho-backend-dev/) first.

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
