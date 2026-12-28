---
status: hidden
title: "How would you raise a system's availability from 99.5% to 99.95%?"
level: senior
access: pro
order: 450
subtopic: scale-reliability
tier: extended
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
  wrong:
    - "Every server runs the same bad build, so twice the machines fail the same way."
    - "A bigger DB machine helps when the DB is overloaded; here the downtime comes from bad deploys."
    - "A cache cuts read load; it does not stop a bad build from reaching production."
---

## Short answer

Downtime has to drop from about 3.6 hours to about 22 minutes a month. That takes a system with no single point of failure, where every incident is detected and fixed within minutes.

```mermaid
flowchart TD
  A["Measure downtime sources"] --> B["Remove single points of failure"]
  B --> C["Safe deploys, fast rollback"]
  C --> D["Isolate dependencies"]
  D --> E["Alert on SLOs"]
```

**3 points to say:**

1. First measure where downtime comes from.
2. Canary deploys, rollback under 5 minutes.
3. Multiple AZs, automatic DB failover.

## 1. Classify the last 6 months of downtime

List the incidents of the last 6 months, note the cause and the minutes users were affected for each, then add them up by cause. Deploys and config changes often account for more than half.

If that is what you find, more servers won't help, because every instance runs the same bad build. Fix the way you deploy first.

## 2. A measure for each source of downtime

| Source | Measure |
|---|---|
| Bad deploy | Canary (new build to a few % of traffic), rollback < 5 min |
| Instance/AZ down | ≥ 3 instances across 2–3 AZs (datacenter zones) |
| DB primary down | Automatic failover (Patroni, RDS Multi-AZ) |
| Slow dependency | Timeouts, circuit breakers |
| Slow detection | SLO alerts, runbooks |

Start with whichever source costs the most minutes and work down.

## 3. Three 99.9% components in series give 99.7%

```text
99.9% × 99.9% × 99.9% ≈ 99.7%   // three components in series
99.95% → error budget ≈ 22 minutes/month
```

When a request has to pass through all three, their success rates multiply, so a 99.95% target needs each component to be better than that. The 22 minutes you are allowed to fail is the error budget. Once a month's budget is spent, pause feature releases and work on stability.

## Follow-up questions

- **How is availability measured?** By the share of successful requests as users see them. A server that is up but returning errors still counts as downtime.
- **Is it worth the money?** Ask which flow needs 99.95%. Payments may well justify it; admin pages usually don't.
- **Trap:** Three instances that share one DB with no failover all fail when that DB dies. Adding servers only helps when the thing that breaks is a server.
