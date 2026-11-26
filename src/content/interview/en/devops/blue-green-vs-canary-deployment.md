---
title: "How do rolling, blue-green and canary deployments differ? How do feature flags help deployments?"
level: mid
access: pro
order: 170
tags: [deployment, canary, blue-green, feature-flag]
posts: [chien-luoc-deploy-rolling-blue-green-canary]
related: [zero-downtime-rolling-update-graceful-shutdown, db-migration-during-rolling-deploy, logs-metrics-traces-incident-debug]
---

## Short answer

Rolling replaces old pods with new ones gradually: cheap, but two versions run together and rollback is slow. Blue-green builds a full new environment and switches all traffic at once: instant rollback but double the resources. Canary sends a small slice of traffic (1–5%) to the new version, compares metrics with the old one and ramps up: smaller blast radius, but it needs good observability. Feature flags decouple deploy from release: code ships to production switched off and is enabled gradually per user.

## Deep dive

### Which one

| | Rolling | Blue-green | Canary |
|---|---|---|---|
| Infra cost | Low | Double during switch | Low – medium |
| Rollback | Re-roll, minutes | Flip router, seconds | Abort, seconds |
| Blast radius | Grows pod by pod | 100% at switch | Only the canary % |
| Needs | Correct probes | Two environments, smoke tests | Metrics, weighted traffic split |

Every strategy has moments where two versions run side by side (or share one DB), so schema and APIs must be backward compatible.

### Automated canary for a critical service (e.g. payments)

- Steps of 5% → 25% → 50% → 100%, 10–15 minutes each, with Argo Rollouts or Flagger.
- Compare canary against baseline on 5xx error rate, p99 latency and business metrics (payment success rate), not just CPU.
- Breach a threshold and it rolls back automatically; you need enough traffic for statistical significance, so off-peak steps may need to be longer.
- Sticky routing by user so one person does not bounce between versions.

### Feature flags

Upside: toggle in seconds without a deploy, enable for internal users first, kill switch during incidents. Cost: each flag doubles the code paths to test, and stale flags become tech debt; give them expiry dates and clean up regularly.

## Tips & follow-ups

- Follow-up: "Blue-green with a database?" — usually one shared DB, so migrations still need expand/contract.
- Strong signal: combine them — canary deploys catch technical failures, feature flags control business risk.
- Dark launch / shadow traffic: mirror real requests to the new version and discard responses, good for read paths.
- **Common misconception:** blue-green has no downtime so backward compatibility is unnecessary; it is still needed because connections, messages and the DB are shared.
