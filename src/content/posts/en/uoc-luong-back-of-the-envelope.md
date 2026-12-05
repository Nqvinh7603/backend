---
title: "Back-of-the-envelope estimation: numbers to know and how to calculate fast"
description: "What estimation is for in system design, the numbers to memorise (seconds per day, data type sizes, the availability nines, latencies), grouping powers of ten, Little's Law, the rule of 72, and the URL shortener redone step by step with the places where it's easy to overestimate, then using the numbers to decide on servers, caching and sharding."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: practice
series: system-design
tags: [system-design, estimation, capacity-planning, littles-law, interview]
---

Estimation turns "a big system" into "100 writes and 10K reads per second, 50 TB over 4 years". This post collects the numbers worth memorising, mental-math tricks, and redoes the URL shortener to show which decision each number leads to. Read [the system design interview process](/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau) first.

:::summary
```mermaid
flowchart LR
  A["State your assumptions"] --> B["Convert to per second"]
  B --> C["Multiply by the peak factor"]
  C --> D["Little's Law: threads, connections"]
  D --> E["Storage, cache, bandwidth"]
  E --> F["Decision"]
```

- The goal: know **how big** the system is to decide on sharding, caches and server counts; you need the right **order of magnitude**.
- 1 day ≈ 10⁵ seconds, so **1 million/day ≈ 12/second**; always convert to "per second" first.
- Combine powers of 10: M × K = G; write the unit next to every number.
- **Little's Law**: requests in flight = throughput × processing time; it gives threads, connections, servers.
- Common trap: computing from the **average** and forgetting the **peak** (often 2–10× higher).

**Read on if:** you expect the "estimation" part of a system design interview.
:::

::::sheet
### What estimation is for
Estimation tells you **how big** the system is: find bottlenecks, decide on caching, server count, sharding. It needn't be exact, just the right **order of magnitude**.

- Set the target: how many QPS to handle
- Evaluate: can one database cope
- Find bottlenecks: reads, writes, bandwidth or storage
- Decide whether to partition or shard

### Numbers to memorize
1 day ≈ 10⁵ seconds, so **1 million/day ≈ 12/second**. Group powers of 10: **M × K = G** (a million 1 KB records is 1 GB).

| Availability | Downtime per year |
| --- | --- |
| 99.9% | ~8.8 hours |
| 99.99% | ~52 minutes |
| 99.999% | ~5.3 minutes |

### The mental-math routine
Write the unit next to every number, convert to **per second** first, then multiply by a **peak** factor (rush hour 2–3x, flash sales 10–100x).

```mermaid
flowchart TD
  A["State your assumptions"] --> B["Convert to per second"]
  B --> C["Multiply by peak factor"]
  C --> D["Storage, RAM, bandwidth"]
  C --> E["Little's Law: threads, connections"]
  D --> F["Decide: cache, servers, sharding"]
  E --> F
```

### Little's Law
**L = λ × W**: requests in flight = arrival rate × time in the system. It gives you threads, connections, servers.

```text
2,000 query/s × 5 ms  = 10 busy connections
2,000 query/s × 50 ms = 100 connections
→ a 10x slower DB drains the pool
30K QPS × 20 ms = 600 requests in flight
```

### Worked example: URL shortener
Given: 10 million writes/day, read:write 100:1, kept 4 years. Each record is **~1.1 KB**; every number leads to a decision.

| Quantity | Result |
| --- | --- |
| Writes / reads | 100 TPS / 10K QPS, peak ×3 |
| 4-year storage | ~17.6 TB, ×3 replicas ≈ 53 TB |
| Cache 20% | ~2.2 GB, one Redis node |
| Code length | 7 base62 characters |

### Remember
- 300 write TPS: no sharding needed for writes.
- 53 TB is the real reason to split the data.
- Rule of 72: 25% growth a year doubles in ~2.9 years.
- Vietnamese accented letters take 2–3 bytes in UTF-8, not 1.
### Interview points
- 1 million requests/day per second? → About 12, peak 30–40.
- Downtime allowed at 99.99%? → ~52 minutes a year; needs automatic failover.
- Overestimate or estimate tight? → Over for hard-to-change things, tight for easy ones.
### Common mistakes
- Sizing for the average and forgetting the peak, often 2–10x.
- Mixing up KB and MB because units weren't written down.
- Sizing the cache by new links instead of the links being read.
::::

::::lab
**Task:** Estimate MiniWallet for 1 million users (Phase 5, `wallet-service`), then measure the real bytes per ledger row and one instance's throughput.

**Write yourself:** the estimate table, the size SQL, the comparison · **Agent may help with:** the k6 script, the commands that start Postgres/Redis, the `generate_series` query.

1. Work it out on paper: 30% active per day, 2 transfers each → transfers/day, TPS, peak ×10, ledger per year at 40 bytes/row.
2. Insert 500,000 `transfer` and 1,000,000 `ledger_entry` rows with `generate_series`, then `VACUUM ANALYZE`.
3. Divide `pg_total_relation_size` by the row count, split heap and index; redo the yearly storage.
4. Run k6 with 50 VUs for 20 seconds on `POST /transfers` (10,000 accounts); note req/s and p95.
5. Put the estimate next to the measurement and explain the gaps.

### What you should see
```text
   relname    |  rows   | heap  | indexes | total  | bytes_per_row
 ledger_entry | 1000000 | 65 MB | 60 MB   | 125 MB |           131
 transfer     |  500000 | 37 MB | 11 MB   | 47 MB  |            99
k6 50 VUs: http_reqs 808/s  p(50)=50.87ms p(95)=126.85ms  http_req_failed 0.00%
estimate: 600k transfers/day, peak 70 TPS, ledger 438M rows/year x 40 B = 17.5 GB
measured: ledger 131 B/row = 57 GB/year (+ transfer 22 GB); 1 instance ~800 TPS = 11x peak
```

### Break it
Drop the `ledger_entry (account_id, id)` index to get the row near 40 bytes: it is still 90 bytes/row (tuple header, line pointer, `numeric`, primary key), and one account's history goes from a Bitmap Index Scan in 0.35 ms to a Parallel Seq Scan in 15.8 ms at 1 million rows.

### Questions the agent asks you
- A 40-byte estimate became 131 measured bytes: how much of it is index?
- Is 800 TPS measured on a laptop enough to say "no sharding yet"?
- Where does peak ×10 come from? What about payday?
::::

## 1. The problem

A team sizes a URL shortener for **10K read QPS** and picks 2 instances and one database. The campaign peak is 30K QPS. On the first night the connection pool drains and p99 hits 8 seconds; they had sized for the average.

## 2. Key idea

Shopping for a wedding, you don't count grains of rice, but you must know whether it's 300 or 3,000 guests: a restaurant or a marquee. Estimation doesn't give the exact number; it gives the right order of magnitude for expensive decisions.

| Numbers to memorize | Value for mental math |
| --- | --- |
| Seconds in a day / a year | 10⁵ / 3 × 10⁷ |
| 1 million / 1 billion events per day | ~12 / ~12K per second |
| `int` / `long`, `timestamp` / UUID | 4 / 8 / 16 bytes |
| 99.9% / 99.99% / 99.999% availability | ~8.8 hours / ~52 minutes / ~5 minutes down per year |
| K, M, G, T, P | 10³, 10⁶, 10⁹, 10¹², 10¹⁵ (M × K = G) |

### 2.1 Quick-math tricks

- **Convert to per second** first, then derive storage and bandwidth.
- **Multiply by the peak factor**: rush hour 2–3×, flash sales 10–100×.
- **Missing data? Assume and say it**: "assume each record is 1 KB".
- **Little's Law** `L = λ × W`: 2,000 queries/s × 5 ms = 10 in flight; latency at 50 ms means 100 connections.

### 2.2 From numbers to decisions

| Number (URL shortener) | Decision |
| --- | --- |
| 30K read QPS at peak | a 90% Redis hit rate leaves ~3K QPS; one primary + 1–2 replicas |
| 300 write TPS | one primary database is plenty; no sharding needed for writes |
| ~50 TB after 4 years (3 replicas included) | the real reason to split data |
| 30K × 20 ms = 600 concurrent requests | 100 per instance → 6, plus headroom → 7–8 instances |

Overestimate what's **hard to change** (shard keys, code length); estimate tightly what's **easy to add** (stateless instances, cache nodes).

## 3. In Java

```java
long writesPerDay   = 10_000_000L;
long secondsPerDay  = 100_000L;                          // rounded from 86,400
long writeQps       = writesPerDay / secondsPerDay;      // 100
long readQpsPeak    = writeQps * 100 * 3;                // read:write 100:1, peak x3 = 30,000
long recordBytes    = 1_100;                             // 1 KB URL + code + user_id + 3 timestamps
long storageBytes   = recordBytes * writesPerDay * 365 * 4 * 3;  // 4 years, 3 replicas ≈ 48 TB
double latencySec   = 0.020;
double inFlight     = readQpsPeak * latencySec;          // Little's Law: 600 concurrent requests
long instances      = (long) Math.ceil(inFlight / 100) + 1;     // 100 per instance + 1 spare = 7
double codes        = Math.pow(62, 7);                   // 3.5 × 10¹²: 7 base62 chars is plenty
```

Other languages: the math is identical; what matters is units in the variable names.

::::deep[Latencies worth memorizing]
| Operation | Order of magnitude |
| --- | --- |
| L1 cache read | ~1 ns |
| RAM read | ~100 ns |
| Random 4 KB read from NVMe SSD | ~10–100 µs |
| Round trip within a datacenter | ~0.5 ms |
| Simple indexed PostgreSQL query | ~1 ms |
| Round trip Hanoi – Singapore | ~30–50 ms |

CPU-bound work: threads ≈ cores. I/O-bound work: threads ≈ cores × (1 + wait time / compute time), which is Little's Law applied to one CPU.
::::

## 4. Working with AI

**Give the AI:** building the estimation table from your assumptions, checking power-of-ten arithmetic, unit conversions.

**Check in the AI's estimate:**

- [ ] Every number has a unit; no mixing KB with MB, bits with bytes.
- [ ] There's a peak factor, not just averages.
- [ ] Assumptions are explicit (record size, read:write ratio, retention).
- [ ] Each number leads to a concrete decision.

## 5. Exercises

### Exercise 1: Driver locations

500K drivers online at peak, each sending a location every 4 seconds (lat, lng, timestamp, id). Compute write QPS, inbound bandwidth, and storage for 30 days of history. The AI suggests "write straight into PostgreSQL". What do you think?

::::deep[Solution to Exercise 1]
- **Write QPS**: 5 × 10⁵ ÷ 4 = **125K/s** at peak.
- **One record**: 4 fields × 8 B = 32 B; the actual packet ~200 B.
- **Inbound bandwidth**: 125K × 200 B = 25 MB/s.
- **30 days**: average ~1/3 of peak → ~40K/s × 10⁵ × 30 × 32 B ≈ 3.5–4 TB, before indexes and replicas.

125K writes/s far exceeds one PostgreSQL. Split it: **current location** in Redis (GEO), overwritten; **history** through Kafka, batch-written to an analytics store. The transactional database only receives business events like "picked up".
::::

### Exercise 2: Connection pool size

1,500 requests/s at peak, 2 queries per request, p50 = 4 ms, p99 = 40 ms, 6 instances. How big is each instance's pool?

::::deep[Solution to Exercise 2]
- λ = 1,500 × 2 = 3,000 queries/s across the cluster.
- At p50: 3,000 × 0.004 = 12 busy connections; at p99: 3,000 × 0.04 = 120.
- Across 6 instances: 2 to 20 each. Choose **10–15**, with a connection-acquire timeout of a few hundred ms to fail fast.
- Database side: 6 × 15 = 90, close to PostgreSQL's default `max_connections` of 100; more instances need PgBouncer.
::::

## Summary

- 1 day ≈ 10⁵ seconds; 1 million/day ≈ 12/second.
- Always apply a peak factor; never design for the average.
- Little's Law gives connections, threads, instances.
- Write units next to every number and state assumptions.
- Overestimate what's hard to change, estimate tightly what's easy to add.

Read more: [Designing a URL shortener](/en/posts/thiet-ke-url-shortener).

## Useful phrases for interviews

- "Let me do a quick back-of-the-envelope estimate before choosing components."
- "A day is roughly ten to the fifth seconds, so ten million writes a day is about a hundred per second."
- "I'll assume peak traffic is about three times the average."
- "With a 100 to 1 read-to-write ratio, this is a read-heavy system."
- "I only need the right order of magnitude here, not an exact number."
- "With a replication factor of three, we're looking at roughly fifty terabytes."
- "By Little's Law, 30K QPS at 20 milliseconds means about 600 requests in flight."
- "Seven base62 characters give us plenty of headroom."
- "Writes alone don't justify sharding; storage growth does."
- "As a rule of thumb, one Redis node handles about a hundred thousand operations per second."
