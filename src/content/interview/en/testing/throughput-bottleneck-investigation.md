---
title: "Throughput stops at 800 req/s while the service's CPU is at 40%. How do you investigate?"
level: senior
access: pro
order: 110
tags: [performance, bottleneck, troubleshooting]
posts: [performance-test-load-stress-soak]
related: [load-stress-soak-test-types, workload-model-coordinated-omission, p99-latency-vs-average]
---

## Short answer

Low CPU with flat throughput means requests are **waiting** on something, not computing. I check in order: is the load generator itself the bottleneck, then look for the resource whose queue is growing — the DB connection pool, the HTTP client pool, the server thread pool, a lock, or a slow downstream service. Little's law narrows it down quickly: in-flight requests = throughput × latency, compared against each pool's size.

## Deep dive

### Step 1: rule out the load generator and network

CPU/network of the k6/Gatling machine, `dropped_iterations`, file descriptor limits, bandwidth, the load balancer. A lot of "ceilings" actually live here.

### Step 2: do the Little's law math

800 req/s × 250 ms = 200 concurrent requests. If Tomcat has `max-threads=200`, the pool is full and new requests queue at the acceptor. If each request holds a DB connection for 50 ms and Hikari has `maximum-pool-size=10`, the ceiling is 10 / 0.05 = 200 per second per instance.

### Step 3: find the queue

- **Pools**: `hikaricp.connections.pending`, `hikaricp.connections.usage`; the HTTP client's connection pool (Apache HttpClient defaults to just 5 connections per route); `executor.queued`.
- **Locks**: take a few thread dumps seconds apart; many threads `BLOCKED` on the same monitor or `WAITING` in `getConnection` are the clue. JFR/async-profiler in wall-clock mode (not CPU mode) shows where time is spent waiting.
- **Downstream**: distributed traces show how much of each request the DB or a dependency takes; the DB may show lock waits, slow queries, exhausted connections.
- **Environment**: CPU throttling from a Kubernetes limit (40% on average but throttled within each 100 ms period), GC pauses, synchronous logging.

### Step 4: fix and re-measure

Grow a pool only if the resource behind it has headroom; it's usually better to shorten how long the resource is held (faster queries, no HTTP calls inside transactions), add timeouts and caching, or move I/O to async / virtual threads. Change one variable at a time.

## Tips & follow-ups

- Present it as a process of hypotheses and evidence, not guessing.
- Follow-up: do virtual threads solve it? They remove the thread-pool limit, but the bottleneck moves to the DB connection pool.
- **Common misconception:** spare CPU means adding instances will raise throughput. If the bottleneck is the DB or a shared lock, more instances just lengthen the queue behind it.
