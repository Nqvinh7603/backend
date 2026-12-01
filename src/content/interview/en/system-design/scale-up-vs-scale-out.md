---
title: "What is the difference between scaling up and scaling out? When do you choose each?"
level: junior
access: free
order: 410
subtopic: scale-reliability
tags: [scalability]
posts: [nguyen-tac-scalability-performance-availability]
related: [p99-latency-vs-average, overload-protection-traffic-spike]
quiz:
  question: "An app keeps sessions in each instance's RAM. To scale out behind a load balancer, what must change first?"
  options:
    - "Move sessions to Redis or use JWT so the app is stateless"
    - "Add RAM to each machine so it can hold more sessions"
    - "Nothing, the load balancer syncs sessions itself"
    - "Shard the database first, then add app instances"
  answer: 0
  why: "Scaling out needs any instance to serve any request, so state must leave each machine's RAM. Adding RAM is scaling up, and a load balancer does not sync sessions between machines."
---

## Short answer

**Scale up** (vertical) means a bigger machine; **scale out** (horizontal) means more machines sharing the load. Scaling up is **simple, no code changes**, but has a ceiling and stays **a single point of failure**; scaling out is nearly unlimited but needs **stateless services**, a load balancer and distributed data handling.

```mermaid
flowchart TD
  A["Stateless app tier"] -->|"scale out early"| N["Add instances behind LB"]
  D["Database"] --> Q["Tune queries, indexes"]
  Q --> U["Scale up"]
  U --> R["Read replicas, cache"]
  R --> S["Shard last"]
```

**3 points to say:**

1. **Scale up**: simple, nonlinear cost, a hardware ceiling, still **a single point of failure**.
2. **Scale out**: survives losing nodes, needs **stateless services** (session in Redis or JWT) and accepts distributed complexity.
3. Apps **scale out from day one**; the DB **scales up as long as possible**, sharding last. Scalability means **keeping performance as load grows**.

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

## Follow-up questions

- **How do you make a service stateless?** Move sessions, uploads and local caches out (Redis, S3).
- **What does scaling out cost extra?** Monitoring, deploys, load balancing, partial-failure handling.
- **Does scaling up cause downtime?** Usually: resizing a VM or adding RAM needs a restart. For a DB, upgrade a replica first, fail over to it, then upgrade the old machine; for apps, scaling out needs no stop.
- **Trap:** "Scale out is always better." For data needing strong transactions, scaling up is usually cheaper and safer for a very long time.

::::deep[Why scale-up pricing is non-linear]
A machine with double the spec usually costs more than double, and at the top of a product line prices climb steeply for specialised hardware. There's also a hard ceiling: a machine has only so many sockets and so much RAM. But before you reach it, the cost of sharding (rewriting queries, losing shared transactions, migrating data, extra operators) is usually far greater than the bill for a big machine.
::::
