---
title: "How do load, stress and soak tests differ, and how do you set goals for a load test?"
level: junior
access: free
order: 80
tags: [performance-test, load-test]
posts: [performance-test-load-stress-soak]
related: [p99-latency-vs-average, workload-model-coordinated-omission, throughput-bottleneck-investigation]
---

## Short answer

A **load test** runs at the **expected** load (peak hours included) to check the system meets its SLO. A **stress test** pushes **beyond** that until something breaks, to learn the limit and **how it fails**: controlled rejection or cascading collapse. A **soak test** holds normal load for **many hours** to expose problems that build up: memory leaks, leaked connections, full disks. Goals must be **concrete numbers**: throughput, latency percentiles, error rate.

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

## Summary

- Load: expected level, check the SLO.
- Stress: beyond it, find the breaking point and failure mode.
- Soak: many hours, find accumulating faults.
- Goals as numbers: throughput, p95/p99, error rate.

## Follow-up questions

- **What do you watch alongside?** CPU, heap, GC pauses, connection pools, the DB.
- **Can the load generator be wrong?** Yes: a CPU-bound k6/Gatling machine produces bad numbers; monitor it too.
- **What is a spike test for?** To see whether autoscaling keeps up, queues overflow, and how long cold starts take.
- **Trap:** "Running it on a laptop with 10 users is enough." Without real concurrency and real data, lock and pool contention never shows up.
