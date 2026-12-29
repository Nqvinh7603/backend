---
title: "Performance testing: load, stress, spike, soak and coordinated omission"
description: "The load test says p99 is 3 ms, and three weeks later users are waiting a full second. Why the tool misses exactly the slowest requests, how to write a k6 script that isn't fooled, and when you need a load, stress, spike or soak test."
date: 2026-11-18
area: devops-tooling
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [performance-testing, load-testing, k6, gatling, coordinated-omission, latency-percentile]
---

:::summary
Many load testing tools send a request and wait for the answer before sending the next, so when the server freezes they freeze with it and record nothing. For a public API, send at a fixed rate and put the thresholds in the script itself. The result can only be trusted when the data and the environment are close to production.
:::

::::sheet
### Load, stress, spike, soak and capacity tests
Each kind of test answers its own question. They share one script and differ in load and duration.

| Kind | Question | Catches |
| --- | --- | --- |
| Load | Does expected load meet the SLO? | A release slower than the last |
| Stress, spike | What happens past peak, or on a jump? | No recovery, slow autoscaling |
| Soak | Does it slow down over 4–24 hours? | Memory, connection leaks |
| Capacity | What is the highest load within the SLO? | The system's limit |

### Setting load test thresholds from the SLO
A target needs numbers, such as p99 under 300 ms at 450 req/s. Put it in the script so the pipeline can fail.

- Multiply the real peak by a margin, 300 × 1.5 = 450.
- Mix requests the way real traffic does.
- Set p95 and p99 thresholds per endpoint group.
- Keep CPU under 70% to leave room for failover.

### Open and closed load models
In a **closed model** each user waits for a response before sending again, so a slow server lowers the load. An **open model** sends at a fixed rate, like Internet users.

```mermaid
flowchart TD
  A["Server slows from 0.1 s to 2 s"] --> B{"Load model?"}
  B -->|closed, 100 users| C["91 drops to 33 req/s"]
  B -->|open| D["Still 500 req/s"]
  C --> E["Hides the overload"]
  D --> F["Exposes queues, timeouts"]
```

### Coordinated omission gives a wrong p99
**Coordinated omission** is a measuring error: the tool stops sending while the server is frozen, so it misses the longest waits. The fix is to measure from when each request should have been sent.

| Server stalls 1 s every 5 s | p99 |
| --- | --- |
| Closed, from actual send | 2.6 ms |
| From intended send | 975 ms |

### Finding bottlenecks with RED and USE
RED (Rate, Errors, Duration) measures services, USE (Utilization, Saturation, Errors) measures resources. Raise the load in steps and find what fills up first.

- Many threads waiting in `getConnection` mean the pool is empty.
- Latency climbing during a soak is often a memory leak.
- Many `BLOCKED` threads mean a lock in the code.
- Low average CPU with high p99 can be the CPU limit.

### Remember
- Read percentiles such as p99, not averages.
- Merge the histograms of all pods, then compute p99.
- Use production-sized data and drop the warm-up minutes.
- JMH measures a function; a load test measures the system.
### Interview points
- What is coordinated omission? → The tool stops sending during stalls, so it misses the slowest requests.
- Open or closed model? → Open for public APIs, closed for a fixed number of callers.
- Stuck at 800 req/s with CPU at 40%? → Check the connection pool, threads, locks and CPU limit.
### Common mistakes
- Using a closed model for a public API, so p99 looks too low.
- Running k6 on a weak machine and not noticing `dropped_iterations`.
- Using small data and fixed ids, so you only measure the cache.
::::

The team runs a load test with 100 virtual users, p99 comes out at 3 ms, and the release is approved. Three weeks later people complain that pages hang for a whole second. The GC log agrees: now and then the JVM stops for 1 second. It did the same during the test, and the report shows no trace of it.

## Coordinated omission makes p99 look lower than it is

You can reproduce this measuring error with a small Java program on JDK 21: a server that answers in about 1 ms but stops for 1 second out of every 5, with 200 requests a second for 20 seconds. Users who arrive while it is stopped have to wait, and that is a fifth of the time.

A tool that sends one request, waits for the answer and then sends the next reports a p99 of 2.63 ms. Each time the server stops, only one of its requests gets stuck, and the other 199 it should have sent during that second are never sent. Measure latency from the moment each request should have left, and p99 becomes 974.7 ms. Send on schedule without waiting for anyone, and it is 956.9 ms.

This measuring mistake is called coordinated omission. It is dangerous because the wrong p99 is low, so nobody questions it.

```mermaid
flowchart LR
  SLO["SLO: 450 req/s, p99 < 300 ms"] --> M["Open load model"]
  M --> T["Load, stress, spike, soak"]
  T --> R["RED + USE: first saturated resource"]
  M -.->|"closed model"| CO["Coordinated omission: fake-good p99"]
```

Sending and then waiting is called a closed model. Besides measuring wrongly, it lowers the load by itself when the server slows down. With 100 users who each pause 1 second between clicks and a server that answers in 0.1 seconds, you get about 91 requests a second. If the server slows to 2 seconds, only 33 are left. Real users on the Internet don't send fewer requests when the server slows down; they keep coming. Sending on a fixed schedule is called an open model, and public APIs should be tested that way. A closed model is still right when the number of callers is fixed, such as ten workers reading a queue.

## Write a k6 script with constant-arrival-rate and thresholds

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

`constant-arrival-rate` is k6's open model. The 450 comes from a real peak of 300 requests a second, times 1.5 for safety. The numbers in `thresholds` come from what you promised users. If they aren't met, k6 exits with an error code and the pipeline goes red, so nobody has to read a chart to approve the run.

The line that is easy to miss is `dropped_iterations`. When the machine running k6 isn't strong enough, it quietly drops requests and you believe the server handled 450. With this line, that run counts as failed.

The random page number is there for a reason as well. Ask for the same page over and over and the data sits in a cache, so you measure the cache. The test database should also be close to production in size, and the first few minutes, while the JVM is warming up, should be left out of the results.

## When to run a load, stress, spike or soak test

All four tests use the script above and only change the load and the duration. Hold 450 requests a second for 30 minutes to see whether the expected load is fine: that is a load test, and it belongs before every large release. Raise the load until the system can't keep up and you have a stress test, which shows how it fails. Fast 503s followed by recovery are good; staying stuck after the load has gone down needs fixing. A spike test pours the load in within seconds, which suits an upcoming flash sale. A soak test holds a moderate load for many hours to expose slow leaks, such as connections borrowed and never returned.

If there is only time for two, I would pick load and soak, because they catch the most common problems.

## Find the bottleneck when throughput stops at 40% CPU

Say you raise the load step by step, and at 800 requests a second throughput stops growing while the CPU is only at 40%. That means requests are queueing somewhere. The first place to look is the connection pool: if a thread dump shows many threads waiting in `getConnection`, the pool is empty. Many `BLOCKED` threads mean a lock in the code. If average CPU is low but p99 is high, check whether the container is held back by its CPU limit (throttling), using the `nr_throttled` counter. Once you fix one place the bottleneck moves to another, so measure again from the start.

When you combine numbers from 10 pods, don't average the 10 p99 values. The other nine pull the average down, so one very slow pod is hard to notice. Add up the histograms of all pods first and compute p99 from that; Prometheus does it with `histogram_quantile`.

## Exercises

### Exercise 1: Calculate a closed model's load on a slow server

A closed-model tool runs 50 virtual users, each pausing 1 second between calls. Normally the server answers in 200 ms, and during an incident in 2 seconds. How many requests a second does the tool generate before and during the incident? If production receives 40 requests a second, what happens there?

::::deep[Solution to Exercise 1]
Before: 50 / (0.2 + 1), about 41.7 requests a second. During: 50 / (2 + 1), about 16.7. The tool took away 60% of the load just when the server was weak.

In production, users keep arriving at 40 a second. If the server manages to stay at 2 seconds, there are always 40 × 2 = 80 requests inside the system, compared with 8 on a normal day. If the pool or the threads can't hold 80, the queue grows until requests time out, clients retry, and the load goes up further.

A closed-model test never shows you that part.
::::

### Exercise 2: Find the flaws in a JMeter report of p99 4 ms

An AI runs JMeter with 200 threads, a 10-second ramp-up and an endless loop, on a staging environment with 1 pod and a 10,000-row database, every request using `productId=1`. It concludes "p99 4 ms, meets the 300 ms SLO at 450 requests a second". Why can't you trust that yet?

::::deep[Solution to Exercise 2]
A JMeter Thread Group is a closed model, so it doesn't prove that 450 requests a second arrived on schedule, and its p99 is prone to coordinated omission.

One `productId` and 10,000 rows fit comfortably in a cache. Production has millions of rows, and customers don't all look at the same product.

Staging has 1 pod, so the pod count, CPU limit and pool size all differ from production.

The report also leaves out the error rate, how long the load was held and which resource filled up first. Run it again with an open model at 450 requests a second for 30 minutes, random ids, realistic data, and thresholds in the script.
::::

To estimate what load you need to test in the first place, see [Back-of-the-envelope estimation](https://steelreed.com/en/posts/uoc-luong-back-of-the-envelope/).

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
