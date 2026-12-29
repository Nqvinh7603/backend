---
title: "Back-of-the-envelope estimation: numbers to know and how to calculate fast"
description: "A team picked 2 instances for 10,000 reads per second and went down on the first night. We redo their math step by step, from links per day to machines, connections, and the point where the data has to be split."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: practice
series: system-design
tags: [system-design, estimation, capacity-planning, littles-law, interview]
---

:::summary
You estimate to learn how big a system is. Being off by tens of percent is fine, being off by ten times is not. Convert everything to per second with a day rounded to 100,000 seconds, multiply by a peak factor, then multiply requests per second by processing time to get connections and machines.
:::

::::sheet
### What back-of-the-envelope estimation is for
A quick estimate tells you how big the system is, so you can choose caching, server count and sharding. It only needs the right **order of magnitude**.

- How many QPS the system must handle
- Whether one database can cope
- Whether the bottleneck is reads, writes, bandwidth or storage
- Whether you need partitioning or sharding

### Numbers to memorize for estimation
A day has 86,400 seconds, rounded to 10⁵ for mental math. 1 million requests a day is about 12 per second. A million 1 KB records take 1 GB.

| Availability | Downtime per year |
| --- | --- |
| 99.9% | ~8.8 hours |
| 99.99% | ~52 minutes |
| 99.999% | ~5.3 minutes |

### Steps to estimate QPS and storage
Convert everything to per second, then multiply by a **peak factor**. Rush hour is usually 2–3 times the average, a flash sale 10–100 times. Always write the units.

```mermaid
flowchart TD
  A["State your assumptions"] --> B["Convert to per second"]
  B --> C["Multiply by peak factor"]
  C --> D["Storage, RAM, bandwidth"]
  C --> E["Little's Law: threads, connections"]
  D --> F["Decide: cache, servers, sharding"]
  E --> F
```

### Calculating connections with Little's Law
**Little's Law** (L = λ × W) says that requests in progress equal requests arriving per second times processing time.

```text
2,000 query/s × 5 ms  = 10 busy connections
2,000 query/s × 50 ms = 100 connections
→ a 10x slower DB drains the pool
30K QPS × 20 ms = 600 requests in flight
```

### Worked example: estimating a URL shortener
The question gives 10 million new links a day, a read:write ratio of 100:1 and 4 years of retention. Each record is about 1.1 KB.

| Quantity | Result |
| --- | --- |
| Writes / reads | 100 TPS / 10K QPS, peak ×3 |
| 4-year storage | ~16 TB, ×3 replicas ≈ 48 TB |
| Cache 20% of one day's new links | ~2.2 GB, one Redis node |
| Code length | 7 base62 characters |

### Remember
- One database can handle 300 write TPS without sharding.
- Storage near 50 TB is the real reason to split the data.
- By the rule of 72, 25% growth a year doubles in about 2.9 years.
- Vietnamese accented letters usually take 2–3 bytes in UTF-8.
### Interview points
- How many requests per second is 1 million a day? → About 12, or 30–40 at peak.
- How much downtime does 99.99% allow? → About 52 minutes a year, so use automatic failover.
- Should you estimate high or tight? → High for hard-to-change things, tight for easy-to-add ones.
### Common mistakes
- Sizing for the average and forgetting the peak, usually 2–3 times higher.
- Mixing up KB and MB because units weren't written down.
- Sizing the cache only for new links when old ones are still read.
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

A team building a link shortener worked out 10,000 reads per second and chose 2 instances and one database. On the first campaign night the load reached 30,000. The connection pool ran dry and p99 went to 8 seconds.

There was nothing wrong with their multiplication. They stopped at the average, but systems get overloaded at rush hour. Let's redo it from the start with the numbers they had: 10 million new links a day, each read about 100 times, kept for 4 years.

## Calculate QPS and storage from daily volume

A day has 86,400 seconds. Round it to 100,000 and you can do the math in your head: 10 million links a day is 100 writes per second, times 100 is 10,000 reads. The error is about 15%, which won't change any decision.

The next step is the one that team missed: multiply by a peak factor. Rush hour is usually 2 to 3 times the average, and a flash sale can be 10 to 100 times. With 3 we get 30,000 reads and 300 writes per second.

For storage, group the thousands: a million records of 1 KB is 1 GB. A link takes about 1.1 KB, so that's 11 GB a day, 16 TB in four years, and 48 TB with three copies. If the question doesn't give you a record size, guess one and say you're guessing.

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

The usual mistake here is mixing up KB and MB: you're a thousand times off and the number looks perfectly normal. Write the unit next to every number, and in code put it in the variable name as above.

## Calculate instances and connections with Little's Law

Knowing there are 30,000 requests per second still doesn't tell you how many machines you need. You also need to know how long each one takes to process. If each takes 20 ms, then at any given moment 30,000 × 0.02 = 600 requests are being processed. This multiplication is called Little's Law, written `L = λ × W`.

If one instance can hold about 100 requests at once, you need 6, plus one spare makes 7. That team had 2.

The same formula shows how a pool runs dry. With 2,000 queries per second at 5 ms each, only 10 connections are busy. Let the database slow down to 50 ms: the number of requests hasn't changed, but now you need 100 connections. Latecomers queue, their waiting time is added on top of the processing time, and everything keeps getting slower. So when a pool runs dry, check whether queries have become unusually slow before you make the pool bigger.

## Use the estimate to choose caching, replicas and sharding

Only calculate numbers that affect the design. Here, 30,000 reads is the reason to put Redis in front: at a 90% hit rate the database sees 3,000 reads per second, which a primary with one or two replicas can handle. 300 writes is easy for one database, so don't shard because of that. Storage is what will eventually force you to split the data, but in the first year each copy only reaches 4 TB, so there is time to prepare.

Estimate high for things that are hard to change later, such as the length of the short code or the key you split data by. You can add instances and cache nodes any time, so estimate those tightly.

When you compare options you'll also need a few numbers about speed. The order of magnitude is enough:

| Operation | Takes about |
| --- | --- |
| Read from RAM | 100 ns |
| Read a random 4 KB from an NVMe SSD | 10–100 µs |
| One round trip inside a datacenter | 0.5 ms |
| Simple indexed query on PostgreSQL | 1 ms |
| One round trip Hanoi – Singapore | 30–50 ms |

The last row is often forgotten in a design: calling a database in Singapore 5 times in a row costs at least 150 ms before any work gets done.

## Exercises

### Exercise 1: Estimate a system that receives driver locations

At rush hour 500,000 drivers are online, each sending a location every 4 seconds (lat, lng, time, id). Work out writes per second, inbound bandwidth, and storage for 30 days of history. The AI suggests writing straight into PostgreSQL. What do you think?

::::deep[Solution to Exercise 1]
Writes at peak are 500,000 ÷ 4 = 125,000 per second. The actual data is only 4 fields × 8 bytes = 32 bytes per record, but the packet on the wire is about 200 bytes, so inbound bandwidth is 25 MB/s.

For 30 days of history use the average, about a third of the peak: 40,000/s × 100,000 s × 30 days × 32 bytes, which is around 3.5 to 4 TB before indexes and copies.

125,000 writes per second is far beyond one PostgreSQL. Split it in two: the current location lives in Redis (GEO), new values overwriting old ones; history goes through Kafka and is written in batches to an analytics store. The transactional database only receives events such as "picked up".
::::

### Exercise 2: Calculate the connection pool size

The peak is 1,500 requests/s with 2 queries each, p50 is 4 ms, p99 is 40 ms, and there are 6 instances. How big should each instance's pool be?

::::deep[Solution to Exercise 2]
The whole cluster runs 3,000 queries per second. At p50 that is 3,000 × 0.004 = 12 busy connections, at p99 it is 120. Spread over 6 instances, each needs between 2 and 20.

Choose 10 to 15, with a connection timeout of a few hundred ms so that congestion turns into an early error. Look at the database side too: 6 × 15 = 90, already close to PostgreSQL's default `max_connections` of 100. Adding more instances means putting PgBouncer in between.
::::

The [URL shortener design](https://steelreed.com/en/posts/thiet-ke-url-shortener/) reuses these numbers to choose each component.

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
