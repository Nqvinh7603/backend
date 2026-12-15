---
title: "Performance testing: load, stress, spike, soak and coordinated omission"
description: "Load, stress, spike, soak and capacity tests told apart; goals derived from SLOs; open versus closed workload models, arrival rate, think time; coordinated omission measured with a JDK 21 experiment (p99 of 2.6 ms becomes 975 ms); throughput, percentiles, USE/RED; k6 and Gatling Java DSL scripts; data, warm-up, finding the bottleneck, reporting results, and when to use JMH."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [performance-testing, load-testing, k6, gatling, coordinated-omission, latency-percentile]
---

:::summary
```mermaid
flowchart LR
  SLO["SLO: 450 req/s, p99 < 300 ms"] --> M["Open load model"]
  M --> T["Load, stress, spike, soak"]
  T --> R["RED + USE: first saturated resource"]
  M -.->|"closed model"| CO["Coordinated omission: fake-good p99"]
```

- Load: expected traffic; stress: beyond it until it breaks; spike: a sudden jump; soak: moderate load for hours; capacity: the maximum that still meets the SLO.
- Targets are numbers from the SLO: "450 req/s, p99 < 300 ms, errors < 0.1%", and the test fails itself when missed.
- Real users arrive in an **open model**; closed-model tools (N users waiting for responses) back off when the server slows.
- Trap number one: **coordinated omission**. A server stalling 1 s every 5 s: closed-style measurement gives p99 **2.6 ms**, correct measurement **975 ms**.
- Never average p99 across instances; RED for services, USE for resources.

**Read on if:** your load tests are always green yet production is slow at peak.
:::

::::sheet
### The kinds of test
Pick the test by the **question** it answers, not by the tool. Same script, different load shape over time.

| Kind | Question | Catches |
| --- | --- | --- |
| Load | Does expected load meet SLO? | Performance regressions |
| Stress, spike | What happens past peak, or on a jump? | Ugly failure, slow autoscaling |
| Soak | Does it degrade over 4–24 hours? | Memory, connection leaks |
| Capacity | Max load still within SLO? | The breaking point |

### Targets from the SLO
A target is a sentence with numbers: **"p99 < 300 ms at 450 req/s for 30 minutes, errors < 0.1%"**. Put the thresholds in the script so the pipeline fails on its own.

- Rate: real peak × headroom, 300 × 1.5 = 450
- Mix: 70% list, 20% detail, 10% checkout
- p95, p99 thresholds per endpoint group
- CPU < 70% at peak to leave room for failover

### Open and closed models
**Closed**: N users wait for a response before sending again, so a slow server lowers the load. **Open**: send at a fixed arrival rate, like real Internet users.

```mermaid
flowchart TD
  A["Server slows from 0.1 s to 2 s"] --> B{"Load model?"}
  B -->|closed, 100 users| C["91 drops to 33 req/s"]
  B -->|open| D["Still 500 req/s"]
  C --> E["Hides the overload"]
  D --> F["Exposes queues, timeouts"]
```

### Coordinated omission
A tool that waits for responses **doesn't send** while the server is frozen, so it misses exactly the requests that would wait longest. Fix: measure from when the request **should have been sent**.

| Server stalls 1 s every 5 s | p99 |
| --- | --- |
| Closed, from actual send | 2.6 ms |
| From intended send | 975 ms |

### Measuring and finding bottlenecks
**RED** (Rate, Errors, Duration) for services, **USE** (Utilization, Saturation, Errors) for resources. Step up the load and find what saturates first.

- Low CPU, waiting on `getConnection`: DB pool exhausted
- Latency creeping up in soak: GC, memory leak
- Many `BLOCKED` threads: an application lock
- Low average CPU but high p99: CPU throttling

### Remember
- Read percentiles, not averages.
- Merge histograms, then compute p99; never average p99s.
- Production-sized environment and data; drop warm-up minutes.
- JMH measures a function; a load test measures the system.
### Interview points
- What's coordinated omission? → The tool stops sending during stalls, missing bad samples.
- Open or closed model? → Open for Internet traffic, closed for fixed clients.
- Stuck at 800 req/s, CPU 40%? → Look for saturation: pool, threads, locks, throttling.
### Common mistakes
- Closed model for a public API: pretty p99, users waiting a full second.
- The load generator is the bottleneck: idle server, k6 reports `dropped_iterations`.
- Small data, fixed ids that fit in cache, giving fake good numbers.
::::

## 1. The problem

A load test with 100 virtual users reports p99 of 3 ms, and the team signs off. Three weeks later, every 1-second GC pause makes users wait up to a second. The tool waited for each response before sending the next, so it never sent anything while the server was frozen.

## 2. Key idea

Like testing a bridge: **load** runs rush-hour traffic, **stress** piles on until it cracks, **spike** pours cars on at once, **soak** runs for a week to find metal fatigue, **capacity** finds the safe maximum. Good stress behaviour is **failing gracefully**: return 503 fast, then recover.

A proper target: "p99 < 300 ms at 450 req/s (peak 300 × 1.5) for 30 minutes, errors < 0.1%", with a production-like request mix, written into the script so the pipeline fails on its own.

### 2.1 Open or closed model?

**Closed**: N virtual users send, wait for the response, pause, send again. Throughput = N / (response + think time): 100 users, 1 s think, 0.1 s response is ~91 req/s; at 2 s response it drops to 33 req/s. The tool **backs off** exactly when the server is weak. **Open**: requests arrive on a fixed schedule regardless of the server, like Internet users.

| Model | Use when | Don't use when |
| --- | --- | --- |
| **Open** (`constant-arrival-rate`, `injectOpen`) | public APIs, Internet traffic | fixed clients that wait on each other |
| **Closed** | a fixed number of clients: workers, batch jobs | you want to see behaviour under overload |

### 2.2 Coordinated omission

A JDK 21 experiment: ~1 ms per request, the server stalls 1 second every 5; 200 req/s for 20 seconds.

| Measurement (ms) | avg | p99 | max |
| --- | --- | --- | --- |
| Closed, from actual send | 2.76 | **2.63** | 1,007 |
| Closed, from **intended** send | 147.6 | **974.7** | 1,007 |
| Open (virtual threads) | 106.8 | **956.9** | 1,011 |

The first method records only one slow sample per stall (~0.1% of samples). The fix: measure latency from the intended send time, or use an open model.

## 3. A sample script (k6)

```javascript
import http from 'k6/http';

export const options = {
  scenarios: {
    peak: {
      executor: 'constant-arrival-rate',  // open model
      rate: 450, timeUnit: '1s', duration: '30m',
      preAllocatedVUs: 200, maxVUs: 1000, // too few VUs and iterations get dropped
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{name:listProducts}': ['p(95)<150', 'p(99)<300'],
    dropped_iterations: ['count<1'],      // the target load was really generated
  },
};
export default function () {
  const page = Math.floor(Math.random() * 50);        // random ids, not one page over and over
  http.get(`${__ENV.BASE_URL}/products?page=${page}`, { tags: { name: 'listProducts' } });
}
```

Gatling (`injectOpen`) suits Java teams; JMeter defaults to a closed model. The environment must match production: CPU limits, pod count, a real-sized DB.

::::deep[What to measure and how to find the bottleneck]
- **RED** per endpoint: Rate, Errors (including client-side timeouts), Duration. **USE** per resource: Utilization, Saturation (work waiting), Errors. Response time ≈ service time / (1 − utilization): 80% busy is 5x, 90% is 10x.
- **Don't average p99** over 10 pods: merge histograms first (`histogram_quantile` over summed buckets, Micrometer `publishPercentileHistogram`).
- **Little's law** L = λ × W: 400 req/s × 50 ms = 20 requests in flight; 200 threads always busy means the numbers contradict each other.
- **Bottlenecks**: low CPU with threads waiting in `getConnection` is an exhausted DB pool; latency creeping up in a soak is GC or a leak; many `BLOCKED` threads is a lock; low average CPU with high p99 is CPU-limit throttling (`nr_throttled`).
- **The load generator** can be the bottleneck: the server is idle, k6 reports `dropped_iterations`. Run it on its own machine and watch its CPU.
- **JMH** measures one function in one JVM; load tests measure the whole system. Different questions.
::::

## 4. Working with AI

**Delegate to AI:** k6/Gatling scripts from OpenAPI, data feeders, reading reports and thread dumps.

**Check yourself:**

- [ ] The executor is an open model (`constant-arrival-rate`, `injectOpen`), not `vus` + `duration`, for public APIs.
- [ ] Thresholds come from the SLO, plus `dropped_iterations`.
- [ ] Ids come randomly from a production-sized feeder, not one repeated id.
- [ ] The report states the environment, load steps, p99, errors and the first saturated resource.

## 5. Exercises

### Exercise 1: A closed model backs off

A closed-model tool: 50 virtual users, 1 s think time, 200 ms normal response, 2 s during an incident. What throughput does the tool generate before and during the incident? What does production (open, 40 req/s) see?

::::deep[Solution to Exercise 1]
- Before: 50 / (0.2 + 1) ≈ **41.7 req/s**. During: 50 / (2 + 1) ≈ **16.7 req/s**: the tool cuts its load by 60% exactly when the server is weak.
- Production: users keep arriving at 40 req/s. If the server is slow because it's overloaded, it can't keep up, the queue grows until timeouts, and client retries add more load. If it holds at 2 s, Little's law gives 80 requests waiting.
- Lesson: overload behaviour only shows up with an open model.
::::

### Exercise 2: Review a "p99 4 ms, passed" report

AI ran a JMeter Thread Group of 200 threads, 10 s ramp, loop forever, on a 1-pod staging with a 10,000-row DB, every request using `productId=1`, and concluded "p99 4 ms, meets the 300 ms SLO at 450 req/s". List why you can't trust it.

::::deep[Solution to Exercise 2]
- **Closed model**: it doesn't prove 450 req/s arrived on schedule, and it's prone to coordinated omission.
- **Data**: 10,000 rows and one `productId` fit entirely in cache; production has millions of rows with skewed access.
- **Environment**: 1 pod, unlike production's pod count, CPU limits and pools.
- **Missing**: the request mix, error rate, saturated resources, a 30-minute hold, warm-up.
- Redo it: an open model at 450 req/s, a random-id feeder, a production-sized environment, self-failing thresholds.
::::

## Summary

- Pick the test type by the question: load, stress, spike, soak, capacity.
- Targets are numbers from the SLO, written as self-failing thresholds.
- Real users are an open model; closed models hide overload.
- Coordinated omission fakes a good p99; measure from the intended send time.
- Merge histograms before computing p99; find the first saturated resource.

Further reading: [Back-of-the-envelope estimation](/en/posts/uoc-luong-back-of-the-envelope).

## Useful phrases for interviews

- "We test public APIs with an open model, because users keep arriving even when the server slows down."
- "A closed-model test quietly lowers the load exactly when the system is struggling."
- "Our old numbers suffered from coordinated omission: p99 was two milliseconds while users waited a full second."
- "The goal comes straight from the SLO: four hundred fifty requests per second with p99 under three hundred milliseconds."
- "Percentiles can't be averaged across pods; we aggregate histograms instead."
- "RED tells us how the service looks from outside; USE tells us which resource is saturated."
- "Throughput plateaued while CPU sat at forty percent, so we went looking for a queue."
- "We discard the warm-up minutes, but we measure cold start separately because that's what new pods see."
- "JMH is for comparing two implementations; it says nothing about the system under load."
- "The bottleneck moved from the connection pool to the database, which is progress."

---

Self-compiled notes from official documentation and hands-on practice.
