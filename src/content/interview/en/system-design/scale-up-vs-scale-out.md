---
title: "What is the difference between scaling up and scaling out? When do you choose each?"
level: junior
access: free
order: 410
subtopic: scale-reliability
tags: [scalability]
posts: [nguyen-tac-scalability-performance-availability]
related: [p99-latency-vs-average, overload-protection-traffic-spike]
---

## Short answer

**Scale up** (vertical) means upgrading one machine: more CPU, RAM, faster disks. **Scale out** (horizontal) means adding machines and splitting the load. Scale up is **simple with no code changes**, but has a hardware ceiling and remains **a single point of failure**. Scale out is nearly unlimited and improves availability, but needs **stateless services**, a load balancer and distributed data handling.

## 1. How do they compare?

| | Scale up | Scale out |
|---|---|---|
| How | A bigger machine | More machines |
| Code changes | None | Stateless, session stored outside |
| Limit | Finite hardware, non-linear price | Coordination cost, distributed data |
| Availability | Single point of failure | Survives losing a node |
| Fits | Relational DB early on | App tier, caches, NoSQL |

## 2. How are they combined in practice?

- **App tier**: scale out from the start; stateless is easy (sessions in Redis or JWT).
- **Database**: scale up as long as possible; one Postgres on a 64 vCPU, 512 GB RAM machine handles a lot.

## 3. In what order do you scale a database?

1. Tune **queries/indexes**.
2. **Scale up**.
3. **Read replicas** (scale out reads).
4. **Cache**.
5. **Partition/shard** (scale out writes), last, because you lose joins and cross-shard transactions and operations get harder.

## 4. How does scalability differ from performance?

- **Performance**: how fast one request is.
- **Scalability**: keeping that performance as load grows.
- Fast for 1 user but slow for 1,000 users is a **scalability** problem.

## Summary

- Scale up: simple, has a ceiling, single point of failure.
- Scale out: nearly unlimited, needs statelessness and distributed complexity.
- Scale the app out early; scale the DB up as long as you can, shard last.
- Scalability means holding performance as load grows.

## Follow-up questions

- **How do you make a service stateless?** Move sessions, uploads and local caches out (Redis, S3).
- **What does scaling out cost extra?** Monitoring, deploys, load balancing, partial-failure handling.
- **Does scaling up cause downtime?** Usually: resizing a VM or adding RAM needs a restart. For a DB, upgrade a replica first, fail over to it, then upgrade the old machine; for apps, scaling out needs no stop.
- **Trap:** "Scale out is always better." For data needing strong transactions, scaling up is usually cheaper and safer for a very long time.

::::deep[Why scale-up pricing is non-linear]
A machine with double the spec usually costs more than double, and at the top of a product line prices climb steeply for specialised hardware. There's also a hard ceiling: a machine has only so many sockets and so much RAM. But before you reach it, the cost of sharding (rewriting queries, losing shared transactions, migrating data, extra operators) is usually far greater than the bill for a big machine.
::::
