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

**Load**: expected traffic, is the goal met. **Stress**: push until it breaks to find the **limit**. **Soak**: normal traffic for **hours** to expose slowly building faults.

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

## 1. How do the types differ?

Like testing a bridge: normal traffic (load), pile on weight until it cracks (stress), traffic all day long (soak).

| Type | Load | Duration | Finds |
|---|---|---|---|
| Load | Expected, peak | 15–60 min | Goal met or not |
| Stress | Rising past peak | Until failure | Breaking point, failure mode |
| Spike | Sudden jump | A few minutes | Autoscaling keeps up |
| Soak | Normal | 4–24 hours | Leaks, pools draining |

## 2. How do you set goals?

- Take **real production numbers** (peak req/s) and add a safety factor.
- Clear criteria: 1,500 req/s for 30 minutes, **p95** (95% of requests are faster) < 200 ms, errors < 0.1%.
- Put thresholds in CI to block slowdowns:

```javascript
export const options = {
  thresholds: { http_req_duration: ['p(95)<200'], http_req_failed: ['rate<0.001'] },
};   // k6: crossing a threshold fails the build
```

## Follow-up questions

- **What do you watch meanwhile?** CPU, heap, GC, connection pools, the DB.
- **Can the load generator be the bottleneck?** Yes; a CPU-bound k6 machine gives wrong numbers, so watch it too.
- **Trap:** "Running 10 users on a laptop is enough." Without real concurrency you never see lock or pool contention.
