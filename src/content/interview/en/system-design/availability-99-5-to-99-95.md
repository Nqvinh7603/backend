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

Going from ~3.6 hours to **~22 minutes of downtime a month** means **no single point of failure** and every incident detected and fixed **within minutes**.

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

## 1. Where does downtime come from today?

Like medicine: diagnose before prescribing. Classify the **last 6 months** of downtime: often **over half** comes from **deploys and config changes**. Deploy-caused outages **aren't fixed by more servers**, because every instance runs the bad build.

## 2. How is each source handled?

| Source | Measure |
|---|---|
| Bad deploy | Canary (new build to a few % of traffic), rollback < 5 min |
| Instance/AZ down | ≥ 3 instances across 2–3 AZs (datacenter zones) |
| DB primary down | Automatic failover (Patroni, RDS Multi-AZ) |
| Slow dependency | Timeouts, circuit breakers |
| Slow detection | SLO alerts, runbooks |

## 3. What does availability math say?

```text
99.9% × 99.9% × 99.9% ≈ 99.7%   // three components in series
99.95% → error budget ≈ 22 minutes/month
```

The **error budget** (allowed downtime) sets release speed: once it's spent, stop new features.

## Follow-up questions

- **How is availability measured?** Successful-request rate from the user side, not server uptime.
- **Is it worth the money?** Ask which flow needs 99.95%: payments, or the admin pages too.
- **Trap:** "More servers means higher availability." If failures come from deploys or shared dependencies, more servers change nothing.
