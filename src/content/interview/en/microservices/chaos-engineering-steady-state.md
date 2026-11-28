---
title: "What is chaos engineering, and how do you run a chaos experiment safely?"
level: mid
access: free
order: 270
tags: [chaos-engineering, resilience, game-day]
posts: [timeout-retry-va-circuit-breaker, xu-ly-su-co-va-postmortem]
related: [circuit-breaker-bulkhead-cascading-failure, timeout-retry-backoff-jitter, availability-99-5-to-99-95]
---

## Short answer

**Chaos engineering** means **deliberately causing controlled failures** (killing pods, adding latency, cutting the network to the DB) to verify the system **really** copes the way we think, before a real incident hits at 3 a.m. Each experiment has four steps: **define the steady state**, state a **hypothesis**, **inject a failure with a small scope**, then **compare results**. Netflix is famous for Chaos Monkey, which kills random instances in production.

## 1. What are the four steps of an experiment?

1. A measurable **steady state**: success rate ≥ 99.5%, p99 ≤ 500 ms, orders per minute.
2. **Hypothesis**: "Kill 1 of 6 order pods and the steady state holds."
3. **Inject the failure** with a small **blast radius** (scope of impact): one pod, 1% of traffic, one zone.
4. **Compare**: if it holds, raise the difficulty; if it breaks, find the cause, fix it, run again.

Always have a **kill switch**: if the steady state drifts past a threshold, the experiment aborts automatically.

## 2. Which failures do you inject?

| Failure | What it verifies |
|---|---|
| Kill a pod/instance | Pods get replaced, the LB drops dead instances |
| Add 300 ms – 2 s of latency | Whether timeouts, retries and circuit breakers behave |
| Cut the network to DB/Redis/Kafka | Fallbacks, what happens when queues fill up |
| CPU/memory at 100%, full disk | Autoscaling, health checks, whether logging crashes the app |
| Clock skew | Tokens expiring early, schedulers misfiring |

## 3. Why not just test in staging?

- Staging's traffic, data, replica counts and cache hit rates **differ from production**.
- Staging proves the system copes **in staging**.
- A sensible path: manual game days in staging → automated in staging → small-scope production outside peak hours → widen gradually.

## 4. When aren't you ready yet?

- No **observability**: you inject failures and see nothing.
- No **incident response** process or rollback.
- The system already has known daily failures: fix those first.

## Summary

- Cause controlled failures to verify resilience.
- Steady state → hypothesis → small injection → compare.
- A small blast radius and a kill switch are mandatory.
- Observability and an incident process come first.

## Follow-up questions

- **Which tools?** Chaos Mesh, LitmusChaos (Kubernetes), AWS Fault Injection Service, Gremlin; Toxiproxy for adding latency in integration tests.
- **What's usually the most valuable finding?** Hidden dependencies and default infinite timeouts nobody knew about.
- **Trap:** "Chaos engineering is randomly breaking production." It's an experiment with a hypothesis, a scope and a kill switch; uncontrolled breakage is just causing incidents.

::::deep[A two-hour game day script]
- **Before**: pick one hypothesis, warn the on-call team and dependent teams, prepare the steady-state dashboard and the abort command.
- **First 30 minutes**: run the smallest failure (one pod), everyone watches the same dashboard, one person notes timestamps.
- **Middle**: escalate gradually (add latency to the DB), record what alerted, what didn't, and how long on-call took to notice.
- **End**: write it up as a blameless postmortem: what matched the hypothesis, what surprised you, action items with owners and deadlines.
::::
