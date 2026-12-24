---
status: hidden
title: "How do rolling, blue-green and canary deployments differ? How do feature flags help deployments?"
level: mid
access: pro
order: 990
subtopic: delivery
tags: [deployment, canary, blue-green, feature-flag]
posts: [chien-luoc-deploy-rolling-blue-green-canary]
related: [zero-downtime-rolling-update-graceful-shutdown, db-migration-during-rolling-deploy, logs-metrics-traces-incident-debug]
quiz:
  question: "A new version of the payment service may have a rare bug. You want only a small share of users to hit it, if at all, then ramp up based on metrics. Which approach?"
  options:
    - "Blue-green, because it only moves a small share of traffic to the new cluster"
    - "Rolling update, because it has the fastest rollback of the three"
    - "Canary: 1–5% of traffic to the new version, ramp up if metrics look good"
    - "No strategy needed: feature flags replace deploying entirely"
  answer: 2
  why: "Canary limits the blast radius to a few percent of users and ramps up based on metrics. Blue-green switches all traffic at once: rollback is fast, but it does not limit how many users hit the bug."
  wrong:
    - "Blue-green moves all traffic at once, so if there is a bug every user hits it."
    - "A rolling rollback has to replace pods one by one, slower than blue-green. It does not ramp by metrics either."
    - "A feature flag only toggles a feature in code that is already deployed. The new version still has to be rolled out somehow."
---

## Short answer

**Rolling** replaces pods gradually (cheap), **blue-green** moves **all traffic at once** to a new cluster (rollback in seconds, double the cost), **canary** gives **1–5% of users** the new version, then grows by metrics.

```mermaid
flowchart TD
  Q["What matters most?"] -->|"cheap, simple"| R["Rolling"]
  Q -->|"instant rollback"| B["Blue-green"]
  Q -->|"limit blast radius"| C["Canary 1–5%"]
  C -->|"metrics good"| U["Ramp up to 100%"]
  C -->|"metrics bad"| X["Auto rollback"]
```



**3 points to say:**

1. Canary limits how many users hit a bug.
2. Blue-green rolls back fastest.
3. Every strategy needs backward compatibility.

## 1. How do the three compare?

Like changing dishes at a restaurant: swap table by table (rolling), switch the whole menu at once but keep the old kitchen to go back (blue-green), let a few tables taste first (canary).

| | Rolling | Blue-green | Canary |
|---|---|---|---|
| Cost | low | double during the switch | low – medium |
| Rollback | minutes | seconds | seconds |
| Users hit by a bug | grows by pod | 100% at once | only the canary % |

## 2. How do you canary a payment service?

- Step **5% → 25% → 50% → 100%**, 10–15 minutes each (Argo Rollouts, Flagger).
- Compare new versus old: 5xx rate, latency, and **business metrics** like payment success rate.
- Over a threshold, **roll back automatically**.

## 3. How is a feature flag different?

A feature flag **separates deploy from release**: the code is in production, but the feature turns on or off through config in seconds. The cost: each flag adds a code path to test and must be cleaned up when done.

## Follow-up questions

- **Blue-green and the DB?** Both clusters usually share one DB, so schema changes still go step by step.
- **Combining them?** Canary catches technical bugs; feature flags control business risk.
- **Trap:** "Blue-green has no downtime, so backward compatibility doesn't matter." It still does; the DB and messages are shared.
