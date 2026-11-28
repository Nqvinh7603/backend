---
title: "How do open and closed workload models differ in load testing, and what is coordinated omission?"
level: mid
access: pro
order: 100
tags: [load-test, workload-model, latency]
posts: [performance-test-load-stress-soak]
related: [p99-latency-vs-average, load-stress-soak-test-types, throughput-bottleneck-investigation]
---

## Short answer

A **closed model** has a **fixed number of virtual users**, each sending a new request only **after getting a response**: when the system slows, the load drops by itself. An **open model** generates requests at a **fixed arrival rate** (e.g. 500 req/s) regardless of response time, like real Internet traffic. **Coordinated omission** is a measurement error where the load generator "waits" for a slow system and **skips requests it should have sent**, making measured latency look far better than reality.

## 1. How do the two models differ?

| Criterion | Closed | Open |
|---|---|---|
| Controls | Concurrent users | Arrival rate |
| System slows | Throughput drops, load follows | Requests pile up, latency soars |
| Resembles | Internal apps, worker pools, batches | Public APIs, web, mobile |
| k6 | `constant-vus`, `ramping-vus` | `constant-arrival-rate`, `ramping-arrival-rate` |
| Gatling | `constantConcurrentUsers` | `constantUsersPerSec` |

## 2. How does coordinated omission happen?

You want 100 req/s (one every 10 ms). The system **stalls for 2 seconds** on a GC pause.

- A closed-model tool records **one** 2-second request and carries on.
- In reality **200 people** arrived during those 2 seconds, waiting 1 second on average.
- Result: reported p99 is a few tens of ms, real p99 is **over 1 second**.

## 3. How do you avoid it?

- Use an **open model** for user-facing systems.
- Measure latency from when the request **should have been** sent by the schedule, not when it actually was (wrk2, HdrHistogram with correction).
- Watch **`dropped_iterations`** in k6: without enough VUs to hold the rate, the numbers can't be trusted.

```javascript
scenarios: { api: { executor: 'constant-arrival-rate', rate: 500, timeUnit: '1s',
                    duration: '10m', preAllocatedVUs: 200, maxVUs: 1000 } }
```

## 4. Which model do you choose?

Ask: **do real users wait for the system before sending the next request?** Web/API: no, choose open. A queue consumer with a fixed thread count: yes, closed is accurate.

## Summary

- Closed: fixed users, wait for a response before the next request.
- Open: fixed arrival rate, like real traffic.
- Coordinated omission makes latency look better than it is.
- User-facing systems: open model, watch `dropped_iterations`.

## Follow-up questions

- **The link to Little's law?** Concurrency = throughput × latency; a closed model fixes the left side and so hides rising latency.
- **Can public benchmarks be trusted?** Carefully: many tools default to closed models, so results often suffer coordinated omission.
- **What does an open model need from the generator?** Enough spare VUs (`maxVUs`) to hold the rate while the system slows.
- **Trap:** "More virtual users simulate more traffic." In a closed model, extra users are still held back by the slow system.
