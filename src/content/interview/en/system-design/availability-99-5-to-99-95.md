---
title: "How would you raise a system's availability from 99.5% to 99.95%?"
level: senior
access: pro
order: 130
tags: [availability, reliability, sre]
posts: [nguyen-tac-scalability-performance-availability]
related: [back-of-envelope-qps-and-downtime, overload-protection-traffic-spike, cap-theorem-in-system-design]
---

## Short answer

Going from ~3.6 hours to ~22 minutes of downtime per month means no single points of failure remain and every incident is detected and fixed within minutes. You need to: measure where today's downtime actually comes from, add redundancy at every tier (multiple instances, multiple AZs, a database with automatic failover), deploy safely (canary, fast rollback), isolate dependency failures (timeouts, circuit breakers, degradation) and monitor against SLOs.

## Deep dive

Start with data: categorise the last six months of downtime. Typically > 50% comes from deployments and config changes, the rest from dependencies, the database and infrastructure.

| Downtime source | Countermeasure |
|---|---|
| Bad deploy | Rolling/canary, health checks, feature flags, rollback < 5 min |
| Instance/AZ dies | ≥ 3 instances across 2–3 AZs, LB drops unhealthy nodes |
| DB primary dies | Synchronous replica + automatic failover (Patroni, RDS Multi-AZ), RTO < 1 min |
| Slow/dead dependency | Timeouts, jittered retries, circuit breaker, bulkhead, fallback |
| Overload | Autoscaling, rate limiting, load shedding |
| Slow detection | SLO/burn-rate alerts, on-call, runbooks |

Check the maths: three components in series at 99.9% each give only ~99.7%, so everything on the critical path must be ≥ 99.99% or redundant. The 0.05% error budget (~22 min/month) governs release pace: when it's spent, pause features and focus on stability.

Each extra nine usually costs a lot (doubled infrastructure, multi-AZ, on-call), so confirm the business really needs 99.95% and for which flows.

## Tips & follow-ups

- Distinguish MTBF and MTTR: at this level, shortening recovery is often cheaper than preventing every failure.
- Senior signal: chaos testing, game days, regularly exercising failover rather than just configuring it.
- Follow-up: "How do you measure availability?" Successful request ratio from the user's perspective, not server uptime.
- **Common misconception:** more servers mean more availability. If failures mostly come from deploys or a shared dependency, more servers change nothing.
