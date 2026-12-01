---
title: "How would you raise a system's availability from 99.5% to 99.95%?"
level: senior
access: pro
order: 450
subtopic: scale-reliability
tags: [availability, reliability, sre]
posts: [nguyen-tac-scalability-performance-availability]
related: [back-of-envelope-qps-and-downtime, overload-protection-traffic-spike, cap-theorem-in-system-design]
quiz:
  question: "Measurement shows most downtime comes from bad deploys. Which step helps most to reach 99.95%?"
  options:
    - "Double the server count to absorb load during deploys"
    - "Canary deploys and automatic rollback in under 5 minutes"
    - "Move the DB to a more powerful machine"
    - "Add a Redis cache to take read load off the DB"
  answer: 1
  why: "When deploys cause the outages, more servers do not help, since every instance runs the bad build. Canaries catch a bad build on a few percent of traffic, and fast rollback shortens each incident."
---

## Short answer

Going from ~3.6 hours to **~22 minutes of downtime per month** means **no single point of failure left** and every incident detected and mitigated **within minutes**.

```mermaid
flowchart TD
  A["Measure downtime sources"] --> B["Remove single points of failure"]
  B --> C["Safe deploys, fast rollback"]
  C --> D["Isolate dependencies"]
  D --> E["Alert on SLOs"]
```

**3 points to say:**

1. **Measure first**: does downtime come from deploys, dependencies or infrastructure? If deploys cause it, **more servers won't help**.
2. Remove **single points of failure**: ≥ 3 instances across 2–3 AZs, **automatic DB failover**; canary deploys, **rollback under 5 minutes**.
3. Isolate dependencies (timeouts, circuit breakers), **alert on SLO/burn rate**, cut **MTTR**, use the error budget to pace releases.

## 1. Where does today's downtime come from?

- Classify the **last 6 months** of downtime before doing anything.
- Typically **more than 50%** comes from **deploys and config changes**; the rest from dependencies, the database, infrastructure.

## 2. How do you handle each source?

| Source | Measure |
|---|---|
| Bad deploy | Rolling/canary, health checks, feature flags, rollback < 5 minutes |
| Instance/AZ dies | ≥ 3 instances across 2–3 AZs, load balancer drops bad nodes |
| DB primary dies | Synchronous replica + automatic failover (Patroni, RDS Multi-AZ), RTO < 1 minute |
| Slow/dead dependency | Timeouts, retries with jitter, circuit breaker, bulkhead, fallback |
| Overload | Autoscaling, rate limiting, load shedding |
| Slow detection | SLO/burn-rate alerts, on-call, runbooks |

## 3. What does the availability maths say?

```text
99.9% × 99.9% × 99.9% ≈ 99.7%   // three components in series
target 99.95% → error budget 0.05% ≈ 22 minutes/month
```

- Components on the critical path must be **≥ 99.99%** or redundant.
- The **error budget** sets the release pace: when it's spent, stop new features and focus on stability.

## 4. Is it worth the money?

- Each extra nine usually **raises cost significantly**: doubled infrastructure, multi-AZ, on-call.
- Ask: which **flows** does the business need at 99.95% (payments? or the admin pages too?).

## Follow-up questions

- **MTBF or MTTR?** At this level, cutting **MTTR** (time to recover) is usually cheaper than preventing every failure (raising MTBF).
- **How do you measure availability?** The success rate of requests as users see them, not server uptime.
- **Trap:** "More servers means more availability." If failures come mostly from deploys or a shared dependency, more servers change nothing.

::::deep[Proving failover instead of just configuring it]
Failover that has never run might as well not exist. Schedule **game days** and **chaos testing**: take down an AZ, kill the primary DB, slow a dependency, then measure real detection and recovery time. The results often expose wrong timeouts, connection pools that don't reconnect, or DNS caches holding the old address.
::::
