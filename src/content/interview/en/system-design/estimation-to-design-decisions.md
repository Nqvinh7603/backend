---
title: "You estimated 30K read QPS. What design decisions come next?"
level: senior
access: pro
order: 70
tags: [estimation, caching, scalability]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, littles-law-capacity-estimation, design-url-shortener]
---

## Short answer

A number only matters if it changes the design. 30K read QPS exceeds what a single database comfortably serves, so you need a cache (Redis, CDN) with a target hit rate of ~90–95% so the DB sees only 1.5–3K QPS, plus read replicas and multiple stateless instances behind a load balancer. Also look at the read/write ratio, working set size and how much headroom the peak needs.

## Deep dive

The reasoning chain to say out loud:

| Number | Design consequence |
|---|---|
| 30K read QPS, 300 write QPS | 100:1 read-heavy → optimise the read path, cache-aside |
| 20% hot working set ≈ 50 GB | Fits a few-node Redis cluster → cacheable |
| 95% hit rate → DB at 1.5K QPS | One primary + 2 replicas is enough, no sharding yet |
| 300 write QPS × 1 KB × 5 years ≈ 50 TB | Outgrows one node long-term → plan sharding/partitioning |
| p99 < 50 ms | No long synchronous call chains, cache close to clients |

Over- or tight estimate? **Overestimate** what is hard to change later: Kafka partition count, ID/code length, shard key, long-term storage; changing them later is very expensive. Estimate **tightly** what is elastic and costs money now: instance count, cache size, autoscaling. Reasonable headroom: 2–3× for peaks, 10× for schema/ID design.

Cross-check with Little's Law: 30K QPS × 5 ms (Redis) = 150 concurrent requests, easy; but 1.5K QPS of cache misses × 20 ms DB = 30 connections, so size the pool accordingly.

## Tips & follow-ups

- Say "because X, therefore Y": every number should lead to a decision; don't estimate and move on.
- Follow-up: "What if the cache dies?" 30K QPS hits the DB directly; you need request coalescing, load shedding and warm-up.
- Senior signal: distinguish reversible decisions (instance count) from irreversible ones (shard key).
- **Common misconception:** high QPS requires microservices. Scale is mostly solved with caching, replicas and stateless scaling, not by splitting services.
