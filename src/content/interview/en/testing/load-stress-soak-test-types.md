---
title: "How do load, stress and soak tests differ, and how do you set goals for a load test?"
level: mid
access: pro
order: 310
subtopic: performance-tests
tags: [performance-test, load-test]
posts: [performance-test-load-stress-soak]
related: [p99-latency-vs-average, throughput-bottleneck-investigation]
quiz:
  question: "A service runs fine for 30 minutes at normal load, but after 8 hours the heap is full and connections run out. Which test type exists to catch this?"
  options:
    - "Load test, run at expected load to check the SLO"
    - "Stress test, pushing load past the limit until it breaks"
    - "Soak test, holding normal load for many hours"
    - "A JMH benchmark of the slowest method"
  answer: 2
  why: "Accumulating faults such as memory or connection leaks only show up over long runs, which is what a soak test is for. A stress test finds the breaking point by load level, not by time."
  wrong:
    - "A load test checks the SLO at expected load and is usually short; this service passes 30 minutes fine, so it sees nothing."
    - "A stress test finds the breaking point by load level. This bug appears over time, at normal load."
    - "JMH measures one method's speed in isolation; it cannot see heap or connections leaking over hours."
---

## Short answer

A load test runs at expected traffic to check the goal. A stress test raises load until something breaks, to find the limit. A soak test holds normal load for hours to expose faults that build up.

```mermaid
flowchart TD
  G["Numeric targets<br/>throughput, p95/p99, error rate"] --> L["Load: expected traffic"]
  L -->|"meets SLO"| S["Stress: push until breaking"]
  L -->|"meets SLO"| K["Soak: normal load, hours"]
  S --> B["Breaking point, failure mode"]
  K --> X["Memory leak, connection leak"]
```

**3 points to say:**

1. Load checks the goal at real traffic.
2. Soak catches memory and connection leaks.
3. Goals as numbers: req/s, p95, errors.

## 1. Setting p95 and error-rate thresholds for a load test

A goal like "handles load well" never tells you when you have passed. Start from production: a peak of 1,000 req/s times a safety factor of 1.5 gives 1,500 req/s, held for 30 minutes. Then put the thresholds in the k6 script:

```javascript
export const options = {
  thresholds: { http_req_duration: ['p(95)<200'], http_req_failed: ['rate<0.001'] },
};   // k6: crossing a threshold fails the build
```

`p(95)<200` means 95% of requests must finish within 200 ms. Run the script in CI and a change that slows the service down gets blocked.

## 2. A stress test finds the load that breaks the service

Once the load test passes, raise the load past 1,500 req/s until it breaks, and note both the level and the way it fails. Returning 503 and then recovering is acceptable; hanging until someone restarts it needs a fix. A spike test also goes past normal load, but jumps there within minutes to see whether autoscaling keeps up.

## 3. A soak test runs 4–24 hours to expose leaks

A service can run fine for 30 minutes at normal load, then after 8 hours have a full heap and no connections left. Each request leaks only a little, so a short test misses it. During a soak, watch how much heap remains after each GC: if it keeps climbing, a leak is likely.

## Follow-up questions

- **What do you watch while it runs?** CPU, heap, GC, connection pools and the DB.
- **Can the load generator be the bottleneck?** Yes. If the k6 machine runs out of CPU the measurements are wrong, so watch it too.
- **Trap:** Ten virtual users on a laptop at 200 ms per request produce at most 50 req/s, which is too little to expose lock contention or an exhausted pool.
