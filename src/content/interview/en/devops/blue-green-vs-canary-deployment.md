---
title: "How do rolling, blue-green and canary deployments differ? How do feature flags help deployments?"
level: mid
access: pro
order: 630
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
---

## Short answer

**Rolling** replaces old pods gradually (cheap), **blue-green** switches **all traffic at once** to a new stack (rollback in seconds, double the cost), **canary** sends **1–5% of traffic** to the new version and ramps up based on metrics. **Feature flags** separate deploy from release.

```mermaid
flowchart TD
  Q["What matters most?"] -->|"cheap, simple"| R["Rolling"]
  Q -->|"instant rollback"| B["Blue-green"]
  Q -->|"limit blast radius"| C["Canary 1–5%"]
  C -->|"metrics good"| U["Ramp up to 100%"]
  C -->|"metrics bad"| X["Auto rollback"]
```

**3 points to say:**

1. **Rolling** is cheap but slow to roll back; **blue-green** rolls back by flipping the router; **canary** exposes only a **small %** of users to a bug.
2. Every strategy needs **backward compatibility**: both versions share the DB, connections and messages.
3. Automated canary compares **technical and business metrics** and rolls back itself; **feature flags** separate deploy from release but must be cleaned up.

## 1. How do the three compare?

| | Rolling | Blue-green | Canary |
|---|---|---|---|
| Infra cost | Low | Double during the switch | Low – medium |
| Rollback | Roll out again, minutes | Flip the router, seconds | Stop, seconds |
| Blast radius | Grows pod by pod | 100% at the switch | Only the canary % |
| Needs | Proper probes | Two environments, smoke tests | Metrics, weighted traffic split |

Every strategy has **two versions running side by side** at some point (or sharing one DB), so schema and API must be **backward compatible**.

## 2. Automated canary for a critical service (payments)?

- Steps **5% → 25% → 50% → 100%**, 10–15 minutes each, with **Argo Rollouts** or **Flagger**.
- Compare canary to baseline: 5xx rate, p99 latency, and a **business metric** (payment success rate), not just CPU.
- Crossing a threshold means **automatic rollback**; you need enough traffic for statistical meaning, so off-peak steps take longer.
- **Sticky routing** per user so one person doesn't bounce between versions.

## 3. What do feature flags give and cost?

- **Give**: switch on/off in seconds without deploying, enable for internal users first, a **kill switch** during incidents.
- **Cost**: each flag doubles the code paths to test; old flags become tech debt → give them **an expiry date** and clean up regularly.

## Follow-up questions

- **Blue-green with a DB?** Usually one shared DB, so migrations still need expand/contract.
- **How do you combine them?** Canary catches technical faults, feature flags control business risk.
- **Trap:** "Blue-green has no downtime, so backward compatibility isn't needed." It still is, because connections, messages and the DB are shared.

::::deep[Dark launches and shadow traffic]
Copy real requests to the new version but **discard its responses**: users still get results from the old version, while the new one runs under real load so you can compare latency, errors and results. It suits **read-only** changes (search ranking, recommendations). For writes it's dangerous, since the new version would write data or call third parties a second time.
::::
