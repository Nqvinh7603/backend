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

Rolling replaces pods one by one and is cheap. Blue-green moves all traffic at once and switches back fast. Canary gives 1–5% of users the new version first, then grows with the metrics.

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

## 1. Comparing rolling, blue-green and canary

Once a rolling update has swapped the first of four pods, about 25% of requests already reach the new version. Kubernetes keeps going as long as new pods pass their readiness probe; it never looks at whether payments are dropping. Going back means replacing pods again, which takes minutes.

Blue-green starts four new pods alongside the old ones and then moves all traffic over. If it breaks you switch back in seconds, but until then every user hits the bug, and you pay for two clusters.

Canary splits traffic at the ingress or service mesh, so the new version gets 5% however many pods it has. Rolling is enough for an ordinary service. For payments, pick canary.

## 2. Canary steps for the payment service

Step through 5% → 25% → 50% → 100%, 10–15 minutes each, and let Argo Rollouts or Flagger drive it. At every step the tool compares new with old on 5xx rate, latency and payment success rate, and rolls back by itself past a threshold.

Keep that last number: if the payment gateway declines cards while the API still returns 200, the 5xx chart stays flat.

## 3. Feature flags split deploy from release

The new feature's code goes to production switched off. Turning it on or off is a config change that takes seconds. In exchange, each flag adds a code path to test and has to be removed when you're done.

## Follow-up questions

- **Blue-green and the DB?** Both clusters usually share one DB, so schema changes still go step by step.
- **Combining canary and flags?** Canary catches technical bugs in the new version; the flag decides who sees the feature.
- **Trap:** If you skip backward compatibility because you have blue-green, then after switching back the old version reads rows and messages written by the new one, and fails.
