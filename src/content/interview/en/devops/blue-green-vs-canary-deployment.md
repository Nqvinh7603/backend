---
title: "How do rolling, blue-green and canary deployments differ? How do feature flags help deployments?"
level: mid
access: pro
order: 630
subtopic: delivery
tags: [deployment, canary, blue-green, feature-flag]
posts: [chien-luoc-deploy-rolling-blue-green-canary]
related: [zero-downtime-rolling-update-graceful-shutdown, db-migration-during-rolling-deploy, logs-metrics-traces-incident-debug]
---

## Short answer

**Rolling** replaces old pods with new ones gradually: cheap, but two versions run together and rollback is slow. **Blue-green** builds a full new environment and switches **all traffic at once**: instant rollback, double the resources. **Canary** sends **1–5% of traffic** to the new version, compares metrics, then ramps up: smaller blast radius, but needs good observability. **Feature flags** separate deploy from release.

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

## Summary

- Rolling is cheap, blue-green rolls back fast, canary limits the blast radius.
- Every strategy needs backward compatibility.
- Automated canary: compare technical and business metrics, auto-rollback.
- Feature flags separate deploy from release, but must be cleaned up.

## Follow-up questions

- **Blue-green with a DB?** Usually one shared DB, so migrations still need expand/contract.
- **How do you combine them?** Canary catches technical faults, feature flags control business risk.
- **Trap:** "Blue-green has no downtime, so backward compatibility isn't needed." It still is, because connections, messages and the DB are shared.

::::deep[Dark launches and shadow traffic]
Copy real requests to the new version but **discard its responses**: users still get results from the old version, while the new one runs under real load so you can compare latency, errors and results. It suits **read-only** changes (search ranking, recommendations). For writes it's dangerous, since the new version would write data or call third parties a second time.
::::
