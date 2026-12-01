---
title: "You estimated 30K read QPS. What design decisions come next?"
level: senior
access: pro
order: 330
subtopic: estimation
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
---

## Short answer

A number only matters when **it changes the design**. 30K read QPS is beyond a single DB, so you need a **cache** at ~90–95% hit rate to leave the DB only **1.5–3K QPS**, plus read replicas and stateless instances behind a load balancer.

```mermaid
flowchart TD
  A["30K read QPS"] -->|"beyond one DB"| B["Cache, 95% hit rate"]
  B --> C["DB left with ~1.5K QPS"]
  C --> D["1 primary, 2 replicas"]
  A -->|"many instances"| E["Stateless app behind LB"]
```

**3 points to say:**

1. Every number leads to **a decision**: look at the read/write ratio, the **working set**, and headroom for the peak.
2. **Overestimate what's hard to change** (Kafka partitions, ID length, shard key), **estimate tightly what scales elastically** (instances, cache).
3. Cross-check with **Little's Law** to get connection and thread counts.

## 1. How do numbers turn into decisions?

| Number | Design consequence |
|---|---|
| 30K read QPS, 300 write QPS | 100:1 read-heavy → optimise the read path, cache-aside |
| Hot working set 20% ≈ 50 GB | Fits a small Redis cluster → cacheable |
| 95% hit rate → DB 1.5K QPS | One primary + 2 replicas, no sharding yet |
| 300 write QPS × 1 KB × 5 years ≈ 50 TB | Outgrows one node long term → plan sharding/partitioning |
| p99 < 50 ms | No long synchronous call chains, cache close to the client |

Speak in **"because X, therefore Y"**: never estimate and then drop the number.

## 2. Overestimate or estimate tightly?

| **Overestimate** | Estimate **tightly** |
|---|---|
| Hard to change later: Kafka partition count, ID/code length, shard key, long-term storage | Elastic and billed now: instance count, cache size, autoscaling |
| ~10× headroom for schema/IDs | 2–3× headroom for peaks |

## 3. Cross-check with Little's Law

```text
concurrency = QPS × service time
30K QPS × 5 ms (Redis)      = 150 concurrent requests   // easy
1.5K QPS misses × 20 ms (DB) = 30 connections           // size the pool accordingly
```

## Follow-up questions

- **What if the cache dies?** 30K QPS hit the DB directly; you need request coalescing, load limiting, warm-up.
- **Which decisions need the most care?** Irreversible ones (shard key), unlike reversible ones (instance count).
- **Trap:** "High QPS means microservices." Scale is mostly solved with caches, replicas and stateless scaling, not by splitting services.

::::deep[Why hit rate matters more than it looks]
DB load is proportional to **miss rate**, not hit rate. Going from 90% to 95% sounds like a 5% gain, but misses drop from 10% to 5%: DB load **halves** (3K → 1.5K QPS). Conversely, on a cold start or a cache flush the miss rate can approach 100% for minutes, so you need warm-up and load limiting before treating the cache as "always there".
::::
