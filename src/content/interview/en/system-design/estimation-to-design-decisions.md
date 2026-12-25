---
status: hidden
title: "You estimated 30K read QPS. What design decisions come next?"
level: senior
access: pro
order: 330
subtopic: estimation
tier: extended
tags: [estimation, caching, scalability]
posts: [uoc-luong-back-of-the-envelope]
related: [back-of-envelope-qps-and-downtime, littles-law-capacity-estimation, design-url-shortener]
quiz:
  question: "You estimate 30K read QPS, and the cache reaches a ~95% hit rate. Roughly how many read QPS actually hit the DB?"
  options:
    - "30K QPS, because a cache does not reduce read load"
    - "About 28.5K QPS"
    - "About 15K QPS"
    - "About 1.5K QPS"
  answer: 3
  why: "Only misses reach the DB: 5% × 30K = 1.5K QPS, within reach of one DB with read replicas. Mistaking 95% for the share that hits the DB gives 28.5K and leads to needless sharding."
  wrong:
    - "A cache hit is answered from the cache and never reaches the DB. That is the whole point of a cache."
    - "28.5K is 95% of 30K, the part served by the cache. The DB gets the other 5%."
    - "15K would match a 50% hit rate. At 95% only 5% of requests miss."
---

## Short answer

A number only matters if it **changes the design**. 30K read QPS exceeds one DB, so add a **cache** at ~95% hit rate to leave the DB **~1.5K QPS**.

```mermaid
flowchart TD
  A["30K read QPS"] -->|"beyond one DB"| B["Cache, 95% hit rate"]
  B --> C["DB left with ~1.5K QPS"]
  C --> D["1 primary, 2 replicas"]
  A -->|"many instances"| E["Stateless app behind LB"]
```


**3 points to say:**

1. Each number leads to a decision.
2. The DB only sees the misses.
3. Generous for hard-to-change, tight for elastic.

## 1. How do numbers become decisions?

Like counting party guests: 30 people you cook at home, 300 you book a restaurant.

| Number | Consequence |
|---|---|
| 30K reads, 300 writes QPS | Read-heavy → optimize the read path |
| 95% hit rate | DB sees **5% × 30K = 1.5K QPS** |
| 1.5K QPS | One primary + 2 replicas, no sharding yet |

Mistaking 95% as the DB share gives 28.5K and **needless sharding**.

## 2. Estimate generously or tightly?

- **Generously** for hard-to-change things: Kafka partitions, ID length, shard key.
- **Tightly** for elastic things: instance count, cache size.

## 3. Cross-check with Little's Law

```text
concurrency = QPS × processing time
1.5K QPS misses × 20 ms = 30 DB connections
```

## Follow-up questions

- **What if the cache dies?** 30K QPS hits the DB; you need load limits and warm-up.
- **From 90% to 95% hit rate?** Misses drop from 10% to 5%: DB load halves.
- **Trap:** "High QPS needs microservices." Scale is mostly solved by cache, replicas, stateless instances.
