---
title: "What is Little's Law and how do you use it to estimate capacity?"
level: mid
access: free
order: 60
tags: [estimation, capacity, performance]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, slow-service-optimization-order]
---

## Short answer

Little's Law: L = λ × W — the number of requests in flight equals throughput times average time in the system. It tells you how many threads, connections or instances you need: 1,000 QPS at 200 ms latency means ~200 concurrent requests. It holds for any stable system with no assumption about distributions.

## Deep dive

Practical uses:

- **Thread / connection pool:** 2,000 QPS, each request holds a DB connection for 15 ms → ~30 concurrent connections. With a pool of 10, requests queue and latency explodes.
- **Instance count:** 5,000 QPS × 100 ms = 500 concurrent requests; if one instance comfortably handles 100 → 5 instances, plus 30–50% headroom for peaks and losing a node.
- **Kafka consumers:** 10K messages/s, 20 ms each → 200 parallel workers; with sequential processing per partition you need ≥ 200 partitions or in-consumer parallelism.
- **Queues:** flip it, W = L / λ. A backlog of 50,000 messages drained at 500/s takes 100 seconds.

```text
L = λ × W
2000 req/s × 0.015 s = 30 connections
```

Limits: the law uses averages in steady state. As utilisation approaches 100%, waiting time grows non-linearly (queueing theory), so don't size a pool to run at 100%; aim for 60–70%. For tail latency, size using p99 rather than the mean.

## Tips & follow-ups

- Use it to explain why a slower dependency exhausts the thread pool even at constant QPS: W goes up, so L goes up.
- Follow-up: "Do virtual threads change the math?" Threads stop being the bottleneck, but DB connections still cap L.
- Senior signal: combine it with timeouts and bulkheads to cap L when W spikes.
- **Common misconception:** a bigger pool always helps. If the database is the bottleneck, raising L only raises W.
