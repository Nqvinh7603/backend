---
title: "What is the difference between scaling up and scaling out? When do you choose each?"
level: junior
access: free
order: 80
tags: [scalability]
posts: [nguyen-tac-scalability-performance-availability]
related: [p99-latency-vs-average, overload-protection-traffic-spike]
---

## Short answer

Scaling up (vertical) means upgrading one machine: more CPU, RAM, faster disks. Scaling out (horizontal) means adding machines and spreading load across them. Scaling up is simple and needs no code change, but has a hardware ceiling and remains a single point of failure. Scaling out is almost unlimited and improves availability, but requires stateless services, a load balancer and handling distributed data.

## Deep dive

| | Scale up | Scale out |
|---|---|---|
| How | Bigger machine | More machines |
| Code change | None | Stateless, external session |
| Limit | Hardware ceiling, non-linear price | Coordination cost, distributed data |
| Availability | Single point of failure | Survives node loss |
| Fits | Relational DB early on | App tier, caches, NoSQL |

In practice you combine them: scale the application tier out from day one (easy because it is stateless, with sessions in Redis or JWTs); scale the database up as long as possible, because one Postgres on a 64 vCPU, 512 GB machine handles a lot; then add read replicas (scale out reads), and only then shard (scale out writes), because sharding loses joins and cross-shard transactions and adds operational complexity.

Scalability is not performance: performance is how fast one request is; scalability is whether the system keeps that performance as load grows. A system that is fast for 1 user but slow for 1,000 has a scalability problem.

## Tips & follow-ups

- Follow-up: "How do you make a service stateless?" Move sessions, uploads and local caches out (Redis, S3).
- Good signal: give the database scaling order: optimise queries/indexes → scale up → read replicas → cache → partition/shard.
- Mention the cost: scaling out needs more monitoring, deployment, load balancing and partial-failure handling.
- **Common misconception:** scaling out is always better. For data that needs strong transactions, scaling up is often cheaper and safer for a long time.
