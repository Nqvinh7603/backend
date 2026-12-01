---
title: "How do load, stress and soak tests differ, and how do you set goals for a load test?"
level: mid
access: free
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
---

## Short answer

A **load test** runs at **expected** load to check the SLO, a **stress test** goes past it until something breaks to learn the **limit and how it fails**, a **soak test** holds normal load for **hours** to expose accumulating faults. Targets must be **concrete numbers**.

```mermaid
flowchart TD
  G["Numeric targets<br/>throughput, p95/p99, error rate"] --> L["Load: expected traffic"]
  L -->|"meets SLO"| S["Stress: push until breaking"]
  L -->|"meets SLO"| K["Soak: normal load, hours"]
  S --> B["Breaking point, failure mode"]
  K --> X["Memory leak, connection leak"]
```

**3 points to say:**

1. **Load**: expected traffic including peak, checking whether it **meets the SLO**.
2. **Stress** finds the breaking point and **how it fails** (controlled rejection or cascading collapse); **soak** finds **accumulating faults**: memory leaks, connection leaks, full disks.
3. Targets are **numbers**: throughput, **p95/p99** latency, error rate.

## 1. How do the types differ?

| Type | Load | Duration | Looking for |
|---|---|---|---|
| Load | Expected, peak | 15–60 minutes | Does it meet the SLO |
| Stress | Ramping past peak | Until it breaks | Breaking point, failure mode, recovery |
| Spike | Sudden jump | A few minutes | Autoscaling, queues, cold starts |
| Soak | Normal | 4–24 hours | Leaks, creeping GC, pool exhaustion |

## 2. How do you set goals?

1. **Take real production numbers**: peak requests/s, endpoint mix, payload sizes; multiply by a safety factor (e.g. 2× for a promotion).
2. **Clear pass/fail criteria**: 1,500 req/s for 30 minutes, p95 < 200 ms, p99 < 500 ms, error rate < 0.1%.
3. **A production-like environment**: configuration, enough data, real dependencies or stubs with realistic latency.
4. **Thresholds in CI** to block regressions:

```javascript
export const options = {
  thresholds: { http_req_duration: ['p(95)<200'], http_req_failed: ['rate<0.001'] },
};   // k6: crossing a threshold fails the build
```

## 3. How does a load test differ from JMH?

| Criterion | JMH | Load test |
|---|---|---|
| Measures | One piece of code inside the JVM | The whole system over the network |
| Handles | JIT warm-up, dead-code elimination | Thread pools, connection pools, DB, GC under concurrent load |
| Answers | Which implementation is faster | How much the system can take |

## Follow-up questions

- **What do you watch alongside?** CPU, heap, GC pauses, connection pools, the DB.
- **Can the load generator be wrong?** Yes: a CPU-bound k6/Gatling machine produces bad numbers; monitor it too.
- **What is a spike test for?** To see whether autoscaling keeps up, queues overflow, and how long cold starts take.
- **Trap:** "Running it on a laptop with 10 users is enough." Without real concurrency and real data, lock and pool contention never shows up.
