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

30K read QPS is too much to put on one DB, so place a cache in front. At a hit rate of about 95%, the DB is left with about 1.5K QPS.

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

## 1. From 30K read QPS to a cache and two replicas

30K read QPS next to 300 write QPS is a 100:1 ratio, so the read path is what needs work. Put a cache in front of the DB, assume a 95% hit rate, and what still gets through is 5% × 30K = 1.5K QPS.

One primary and two replicas can carry that, so there is no need to shard yet. Keep the app stateless so you can add instances behind the load balancer.

A common mistake is to treat 95% as the share that reaches the DB. That gives 28.5K QPS, and you end up proposing shards nobody needs.

## 2. Estimate high for Kafka partitions, close for instances

Some things are expensive to change later: the number of Kafka partitions (adding some moves keys to other partitions), ID length, the shard key. For those, leave room for the next few years.

Instance count and cache size are much easier to change. Size them close to today's need and grow them when measurements say so.

## 3. Work out DB connections with Little's Law

```text
concurrency = QPS × processing time
1.5K QPS misses × 20 ms = 30 DB connections
```

30 busy connections is a reasonable number for a DB with replicas, so the design holds together. If the result were several thousand, you would go back and look at the hit rate or the query time.

## Follow-up questions

- **What if the cache dies?** All 30K QPS land on the DB, which at 20 ms per query needs 600 connections. Limit the load that reaches the DB and refill the cache gradually.
- **Is going from 90% to 95% hit rate worth it?** Yes. Misses drop from 10% to 5%, so DB load halves.
- **Trap:** Answer high QPS with microservices and the DB still receives the same number of queries. Read load is handled by a cache, replicas and stateless instances.
