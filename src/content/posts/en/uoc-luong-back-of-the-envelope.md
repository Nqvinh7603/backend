---
title: "Back-of-the-envelope estimation: numbers to know and how to calculate fast"
description: "What estimation is for in system design, the numbers to memorise (seconds per day, data type sizes, the availability nines, latencies), grouping powers of ten, Little's Law, the rule of 72, and the URL shortener redone step by step with the places where it's easy to overestimate, then using the numbers to decide on servers, caching and sharding."
date: 2026-11-18
area: system-design
level: mid
kind: practice
series: system-design
tags: [system-design, estimation, capacity-planning, littles-law, interview]
---

Estimation turns "a big system" into "100 writes and 10K reads per second, 50 TB over 4 years". This post collects the numbers worth memorising, mental-math tricks, and redoes the URL shortener to show which decision each number leads to. Read [the system design interview process](/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau) first.

:::summary
- Purpose: know **how big** the system is to decide on sharding, caching, server count; the order of magnitude matters.
- 1 day ≈ 10⁵ seconds, so **1 million/day ≈ 12/second**; always convert to "per second" first.
- Group powers of ten: M × K = G, 10⁷ × 10³ = 10¹⁰; write the unit next to every number.
- **Little's Law:** requests in flight = throughput × time in the system; gives threads, connections, servers.
- The nines: 99.9% ≈ 8.8 hours down a year, 99.99% ≈ 52 minutes, 99.999% ≈ 5 minutes.
- Trap #1: sizing for the **average** and forgetting the **peak** (usually 2–10×).

**Picture it:** shopping for a wedding, nobody counts grains of rice, but 300 or 3,000 guests decides restaurant or marquee.
:::

**At a glance:**

```mermaid
flowchart LR
  A["State your assumptions"] --> B["Convert to per second"]
  B --> C["Apply peak factor"]
  C --> D["Little's Law: threads, connections"]
  C --> E["Storage, RAM, bandwidth"]
  D --> F["Decide: servers, cache, sharding"]
  E --> F
```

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

## 1. What estimation is for

**Key idea:** estimation doesn't give the right number; it gives the right **order of magnitude** to decide expensive things like sharding.

| Goal | Question |
| --- | --- |
| Set the design's target | How many QPS must it handle? |
| Evaluate the design | Can one database cope? |
| Find bottlenecks | Reads, writes, bandwidth or storage? |
| Split data | Is partitioning or sharding needed? |

Break down by operation and data type, then add up; lean on reference systems (what one PostgreSQL usually handles).

::::deep[Principles of estimating]
- **Real-world estimates are never exact.** The goal is the size, not the last digit.
- **The 80/20 rule:** 20% of the data gets 80% of the reads, so caching that 20% absorbs most of the load.
- **Mind the resources you have:** with spare resources, overestimate by ~20%; with tight resources, prepare a fallback (fail-safe, plan B).
- This post sizes systems; estimating how long a feature will take (ranges with a confidence level, PERT, spikes, negotiating scope) is in the [estimating and breaking down work post](/en/posts/uoc-luong-va-chia-viec).
::::

## 2. Numbers to know

**Key idea:** know a few groups of numbers (time, sizes, availability, latency); the rest is multiplying powers of ten.

| Quantity | Real value | For mental math |
| --- | --- | --- |
| Seconds in a day | 86,400 | 10⁵ |
| Seconds in a month | ~2.6 million | 2.5 × 10⁶ |
| Seconds in a year | ~31.5 million | 3 × 10⁷ |
| 1 million events/day | 11.6/second | ~12/second |
| 1 billion events/day | 11,600/second | ~12K/second |

| Data type | Size |
| --- | --- |
| `int` | 4 B |
| `bigint`/`long`, `double` | 8 B |
| `boolean` | 1 B |
| `timestamp` (PostgreSQL) | 8 B |
| UUID | 16 B |
| UTF-8 character | 1 B (ASCII) up to 4 B; accented Vietnamese is usually 2–3 B |

| Availability | Downtime per year | Per month |
| --- | --- | --- |
| 99% | ~3.65 days | ~7.2 hours |
| 99.9% | ~8.8 hours | ~43 minutes |
| 99.95% | ~4.4 hours | ~22 minutes |
| 99.99% | ~52 minutes | ~4.3 minutes |
| 99.999% | ~5.3 minutes | ~26 seconds |
| 99.9999% | ~31 seconds | ~2.6 seconds |

K = 10³, M = 10⁶, G = 10⁹, T = 10¹², P = 10¹⁵. Trick: **M × K = G** (a million records × 1 KB = 1 GB).

:::pitfall[A UTF-8 character isn't always 1 byte]{level=junior}
"á" is 2 bytes, "ệ" 3, an emoji 4: a 1,000-character Vietnamese post can take 1.3–1.5 KB.
:::

::::deep[Latency, capacity and UTF-8 in MySQL]
The common line "UTF-8 character: 1B" is only true for English letters and digits. In MySQL, `VARCHAR(255)` with `utf8mb4` can take up to 1,020 bytes, which matters for index length limits.

Latency numbers worth knowing (orders of magnitude, modern hardware):

| Operation | Time |
| --- | --- |
| L1 cache read | ~1 ns |
| RAM read | ~100 ns |
| 4 KB random read from NVMe SSD | ~20–100 µs |
| 1 MB sequential read from SSD | ~0.1–0.3 ms |
| Round trip within a datacenter | ~0.5 ms |
| A Redis `GET` over the internal network | ~0.2–0.5 ms |
| PostgreSQL primary-key lookup (data in RAM) | ~0.5–1 ms |
| HDD seek | ~5–10 ms |
| Round trip Vietnam – US | ~150–250 ms |

Per-node capacity (rough, benchmark your real load):

- One Spring Boot instance doing simple CRUD: around 1K–5K RPS, depending on CPU and how heavy the logic is.
- One PostgreSQL or MySQL node: tens of thousands of QPS for simple indexed reads; a few thousand TPS for writes with an fsync per commit (group commit helps a lot).
- One Redis node: around 100K commands/second for O(1) commands; much more with pipelining.
- One Kafka broker: hundreds of MB/second of sequential writes.

That gives a quick rule: below a few thousand write TPS, one primary database with replicas is usually enough; above that, or once data passes a few TB, sharding comes up.
::::

## 3. Quick calculation tricks

**Key idea:** round, group exponents, convert to per second, apply a peak factor; when information is missing, assume and say so.

| Trick | Example |
| --- | --- |
| Write the unit next to every number | Mixing up KB and MB is the most common mistake |
| Round to powers of 2 or 10 | 86,400 becomes 10⁵ |
| Group exponents | 10⁶ ÷ 10² × 10³ = 10^(6 − 2 + 3) = 10⁷ |
| Convert to OPS first | Then storage and bandwidth |
| Apply a peak factor | Peak hours 2–3×, flash sale 10–100× |
| Assume when missing | "I'll assume 1 KB per record" and keep going |

:::til[Little's Law: one multiplication gives threads, connections, servers]{level=mid}
**L = λ × W**: jobs in the system = arrival rate × time in the system. 2,000 queries/second × 5 ms = 10 at once; at 50 ms latency you need 100 connections.
:::

**Rule of 72:** doubling time ≈ 72 ÷ (growth rate in %). Data growing 20%/year doubles in about 3.6 years.

::::deep[Little's Law and the rule of 72 in detail]
- Rounding: keep 1.1 KB's coefficient and group the exponents.
- Little's Law: L is the number of jobs in the system, λ is requests per second, W is the time each job spends in the system. The example: 2,000 × 0.005 = 10. A pool of 10 connections is just enough, which is how a slowing database drains the application's pool. The law holds for any stable system, regardless of the distribution. What HikariCP does when the pool runs dry, and how to size it, is in [Connection pooling and HikariCP](/en/posts/connection-pool-hikaricp).
- Rule of 72 at 20%/year: the exact answer is ~3.8. Use it to answer "how long will current capacity last".
::::

## 4. Worked example: URL shortener

**Key idea:** from four assumptions you derive QPS, storage, cache memory, bandwidth and code length.

The prompt's assumptions: **10 million** writes/day, **100:1** read:write, short code **at most 8 characters**, links kept **4 years**.

| Step | Calculation | Result |
| --- | --- | --- |
| Writes | 10⁷/day ÷ 10⁵ seconds = 10² | **100 TPS** (peak ×3 ~300) |
| Reads | 100 × 100 | **10K QPS** (peak ~30K) |
| One record | URL 1 KB + code 10 B + `user_id` 16 B + 3 timestamps × 8 B | **~1.1 KB** |
| Storage for 4 years | 1.1 KB × 10⁷ × 400 days × 4 = 17.6 × 10¹² | **~17.6 TB**, ×3 replicas ≈ **53 TB** |
| Cache | 10⁷ × 1.1 KB × 0.2 = 0.22 × 10¹⁰ | **~2.2 GB**, one Redis node |
| Bandwidth in / out | 10K × 1 KB; 10K × (1 + 1.1) KB | **~10 MB/s / ~15–21 MB/s** |
| Code length | need ≈ 1.5 × 10¹⁰ codes; 62⁷ ≈ 3.5 × 10¹² | **7** base62 characters |

:::pitfall[Three corrections to the estimate above]{level=mid}
- **No peak load:** size servers and cache for 30K QPS, not 10K.
- **Egress is a bit high:** a redirect only sends a `Location` header, ~13 MB/s.
- **Cache sized on new links, not hot links:** count distinct links read per day and take 20%.
:::

::::deep[URL shortener step by step]
- The timestamps are `created_at`, `expires_at`, `updated_at`, 8 B each.
- Storage: (1.1 × 4 × 4) × 10^(3 + 7 + 2) = 17.6 TB. A year is rounded to 400 days to make the multiplication easy (the real figure is ~16 TB).
- Cache: apply 80/20 to one day of new links with a 1-day TTL.
- Bandwidth: ignore writes; they're 1% of reads. A GET request is about 1 KB (no cookies or tokens). A rough calculation puts egress at 21 MB/s.
- Code length: 10⁷ × 365 × 4 ≈ 1.5 × 10¹⁰. 62⁶ ≈ 5.7 × 10¹⁰ (~4× headroom), 62⁷ gives ~240× headroom; 7 characters is still under the 8-character limit.
- Peak: the estimate stops at the 10K QPS average; the design has to survive the peak, at least 2–3×.
- Egress: a redirect is a `301`/`302` response with a `Location` header holding the long URL; it doesn't send the whole 1.1 KB record plus another 1 KB. Roughly 1–1.3 KB per response. Overestimating beats underestimating, but say that you're doing it.
- Cache: what gets read most is whatever is going viral, possibly created last week. Even at 10× (22 GB), one Redis node holds it, so the conclusion stands.
::::

## 5. From numbers to decisions

**Key idea:** state the decision right after each calculation: how many servers, whether to cache, whether to shard.

| Number | Decision |
| --- | --- |
| 30K read QPS at peak | Redis at 90% hit ratio leaves ~3K QPS; one primary + 1–2 replicas |
| 300 write TPS | One primary easily handles it, **no sharding needed for writes** |
| 53 TB after 4 years | The real reason to split data: partition by time, or Cassandra, DynamoDB |
| 30K QPS × 20 ms = 600 requests in flight | 100 requests/instance → 6, plus spare → **7–8 instances** |

:::tradeoff[Overestimate or underestimate]{level=senior}
Overestimate what's **hard to change** (schema, shard key, code length); size tightly what's **easy to add** (stateless instances, cache nodes). Underestimating is cheap at first, but the outage arrives exactly when business is best.
:::

::::deep[Decision details and sizing a thread pool]
- 30K QPS: one PostgreSQL shouldn't take that directly. A single PostgreSQL node is comfortable at a few TB; for 53 TB, partition by time and drop expired partitions, or use a distributed key-value store, since access is by key only.
- Instances: 200 Tomcat threads per instance kept under 50% → 100 requests/instance; spare capacity for one node failing. This number is still a hypothesis to confirm with a capacity test, as in [Performance testing](/en/posts/performance-test-load-stress-soak).
- Overestimating: safe, with room for peaks and growth; the cost is infrastructure money and extra complexity (early sharding is the most expensive thing to undo). With spare resources add ~20%; with tight ones, have a plan B such as shedding non-core features under overload.

Two common performance formulas follow directly from Little's Law for a CPU:

- **CPU-bound work:** threads ≈ number of cores (+1 to cover a thread stalled on a page fault). More threads only add context switches.
- **I/O-bound work:** threads ≈ cores × (1 + wait time ÷ CPU time).

Example: 8 cores, each request uses 5 ms of CPU and waits 45 ms on the database and other APIs → 8 × (1 + 45/5) = 80 threads to keep the CPU busy. More just queues requests in RAM; fewer leaves the CPU idle while requests wait.

With virtual threads (Java 21) the thread limit mostly disappears, but the limit moves to the resource behind it: the database connection pool is still sized with Little's Law, as in section 3. Details in [ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread).
::::

## Exercises

### Exercise 1: Estimating driver location updates

**Task:** a food delivery app has 500K drivers online at peak, each sending a location every 4 seconds (latitude, longitude, timestamp, driver id). Compute write QPS, ingress bandwidth, and storage for 30 days of history. Should this go straight into PostgreSQL?

::::deep[Solution to exercise 1]
- **Write QPS:** 5 × 10⁵ ÷ 4 = **125K writes/second** at peak.
- **One record:** lat and lng 8 B each, timestamp 8 B, id 8 B → 32 B of data; the real packet with headers is about 200 B.
- **Ingress:** 125K × 200 B = 25 MB/s.
- **30 days of history:** assume the average is a third of peak → ~40K/second × 10⁵ seconds × 30 days × 32 B ≈ 3.5–4 TB of raw data, before indexes and replicas.

Decision: 125K writes/second is far beyond one PostgreSQL. Split two needs: **current location** only needs the latest value, so keep it in Redis (GEO or a hash per driver) and overwrite; **history** goes through Kafka and is batch-written to an analytics store (ClickHouse, object storage). The transactional database only gets business events like "picked up".
::::

### Exercise 2: How long will the disk last

**Task:** a database uses 4 TB on a 10 TB disk and grows 25% a year. When does it hit 80% of the disk?

::::deep[Solution to exercise 2]
80% is 8 TB, i.e. double today. Rule of 72: 72 ÷ 25 ≈ **2.9 years**. Exactly: ln 2 ÷ ln 1.25 ≈ 3.1 years. Conclusion: about two and a half years to plan, since moving data (partitioning, archiving, new disks) also takes months.
::::

### Exercise 3: Connection pool size

**Task:** a service gets 1,500 requests/second at peak, each running 2 queries, with query p50 = 4 ms and p99 = 40 ms. What pool size per instance is reasonable across 6 instances?

::::deep[Solution to exercise 3]
- λ = 1,500 × 2 = 3,000 queries/second across the cluster.
- At p50: L = 3,000 × 0.004 = 12 busy connections. At bad moments (p99): 3,000 × 0.04 = 120.
- Across 6 instances: 2 to 20 per instance. Pick about **10–15**, with a short connection-acquire timeout (a few hundred ms) so requests fail fast when the database slows down instead of tying up every thread.
- Check the database side: 6 × 15 = 90 connections, under PostgreSQL's default `max_connections` of 100 but close; more instances will need PgBouncer.
::::

## Remember

- [ ] How much 10 million/day is per second, then the peak factor.
- [ ] How much downtime a year 99.9% and 99.99% allow.
- [ ] Little's Law gives connections, threads, servers from QPS and latency.
- [ ] Redo the URL shortener: QPS, storage, cache, bandwidth, code length.
- [ ] Which decision each number leads to (cache, replicas, sharding, instance count).
- [ ] Overestimate what's hard to change, size tightly what's easy to add.

Further reading for the AI era: [LLM API cost and latency](/en/posts/chi-phi-va-do-tre-llm-api), token budgets, prompt caching and batching.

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
