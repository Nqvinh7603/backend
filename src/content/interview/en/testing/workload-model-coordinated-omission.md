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

A closed model has a fixed number of virtual users, each sending a new request only after receiving a response — when the system slows down, the load drops by itself. An open model generates requests at a fixed arrival rate (say 500 req/s) regardless of how fast responses come back, like real Internet traffic. Coordinated omission is a measurement error where the load generator "waits" for a slow system and skips the requests that should have been sent, making measured latency far better than reality — a typical consequence of closed models.

## Deep dive

| | Closed | Open |
|---|---|---|
| Controls | concurrent users | arrival rate |
| System slows down | throughput drops, load follows | requests pile up, latency spikes |
| Resembles | internal apps, worker pools, batch | public APIs, web, mobile |
| k6 | `constant-vus`, `ramping-vus` | `constant-arrival-rate`, `ramping-arrival-rate` |
| Gatling | `constantConcurrentUsers` | `constantUsersPerSec` |

### Coordinated omission

You want 100 req/s (one every 10 ms). The system stalls for 2 seconds on a GC pause. A closed-model tool records **one** 2-second request and carries on; in reality 200 users arrived during those 2 seconds and waited 1 second on average. Result: the reported p99 is a few tens of ms while the real p99 is over 1 second.

How to avoid it:

- Use an open model (arrival rate) for user-facing systems.
- Measure latency from when the request **should** have been sent according to schedule, not when it actually was (wrk2, HdrHistogram with correction).
- Watch `dropped_iterations` in k6: if the generator lacks VUs to hold the rate, the numbers can't be trusted.

### Choosing a model

Ask: do real users wait for the system before sending the next request? Web/API traffic: no — choose open. A queue consumer with a fixed thread count: yes — closed reflects it correctly.

## Tips & follow-ups

- Connect it to Little's law: concurrency = throughput × latency; a closed model pins the left side, so it hides rising latency.
- Bonus point: many tools default to a closed model, so published benchmarks often suffer from coordinated omission.
- **Common misconception:** adding more virtual users simulates more traffic. In a closed model more users are still throttled by the slow system and never create pressure like real traffic.
