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

A load test runs at the **expected** load (including peak hours) to check the system meets its SLOs. A stress test pushes **beyond** that until something breaks, to find the limit and how it fails — controlled rejection or cascading collapse. A soak test holds normal load for **many hours** to expose problems that accumulate over time: memory leaks, leaked connections, filling logs/disks. Goals must be concrete numbers: throughput, latency percentiles, error rate.

## Deep dive

| Type | Load | Duration | Looking for |
|---|---|---|---|
| Load | expected, peak | 15–60 min | SLOs met? |
| Stress | ramping past peak | until failure | breaking point, failure mode, recovery |
| Spike | sudden jump | a few minutes | autoscaling, queues, cold starts |
| Soak | normal | 4–24 h | leaks, creeping GC, exhausted pools |

### Setting goals

1. Take real numbers from production: peak requests/s, the endpoint mix, payload sizes. Multiply by a safety factor (e.g. 2× for a promotion event).
2. Write explicit pass/fail criteria, e.g. 1,500 req/s for 30 minutes, p95 under 200 ms, p99 under 500 ms, error rate under 0.1%.
3. A production-like environment (configuration, realistically sized data, real dependencies or stubs with realistic latency).
4. Put thresholds into CI to block regressions (k6 `thresholds`, Gatling assertions).

### Load testing vs JMH

JMH is a micro-benchmark harness: it measures a piece of code inside the JVM (a parser, a serializer, an algorithm), handling JIT warm-up and dead-code elimination. A load test measures the whole system over the network: thread pools, connection pools, the DB, GC under concurrency. Use JMH to compare two implementations; use a load test to answer "how much can the system take".

## Tips & follow-ups

- Always watch resources alongside results: CPU, heap, GC pauses, connection pools, the DB.
- Check the load generator too: a CPU-starved k6/Gatling machine produces wrong numbers.
- **Common misconception:** a load test from a laptop with 10 users is enough. Without real concurrency and realistic data, lock and pool contention never shows up.
