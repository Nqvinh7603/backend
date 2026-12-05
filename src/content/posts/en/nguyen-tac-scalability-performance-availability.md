---
title: "Design principles: CAP, PACELC, scalability, performance and availability"
description: "The foundational principles of system design and the common trade-offs, CAP stated correctly (P is not optional) and PACELC, four scalability levers, performance tuning by p99 and by CPU- vs I/O-bound load, availability through MTBF/MTTR, failover, degradation, SLOs and error budgets, with an exercise computing the availability of a service chain."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [system-design, cap-theorem, scalability, availability, performance, slo]
---

:::summary
```mermaid
flowchart TD
  A["Network partition?"] -->|"Yes"| B{"Choose"}
  B -->|"C"| C["Return errors, wait"]
  B -->|"A"| D["Answer now, data may be stale"]
  A -->|"No (PACELC)"| E{"Choose"}
  E -->|"L"| F["Fast, async replication"]
  E -->|"C"| G["Wait for replicas to confirm"]
```

- CAP: during a network partition you must choose **C or A**, P isn't optional; PACELC: in normal operation you choose **latency or consistency**.
- Scalability: stay **stateless**, split by data, by business area, by operation (reads/writes, cache).
- Performance: set targets in **p99** and throughput; find the bottleneck, tune for CPU- or I/O-bound load.
- Availability = MTBF / (MTBF + MTTR); cutting recovery time is usually cheaper than failing less.
- Trap number one: optimising before you have measurements.

**Read on if:** you're about to say "my system is CA" in an interview.
:::

::::sheet
### Foundational principles
**Set numeric goals** first, know every technology's limits, and accept **trade-offs**. No option wins on every axis.

- No premature optimisation before you have measurements
- KISS: no Kafka when an outbox table is enough
- 80/20: 20% of flows carry 80% of the load
- Know how it works: Redis is single-threaded, `KEYS *` hangs a node

### CAP and PACELC
Network partitions will happen, so CAP asks: during a partition, **return an error (C) or possibly stale data (A)**. PACELC adds: otherwise, choose latency or consistency.

```mermaid
flowchart TD
  A{"Partition?"} -->|yes| B{"C or A"}
  B -->|C| C["Error or wait"]
  B -->|A| D["Answer now, maybe stale"]
  A -->|no| E{"L or C"}
  E -->|L| F["Asynchronous replication"]
  E -->|C| G["Wait for replicas to confirm"]
```

### Scalability: four levers
Add resources and capacity grows roughly in step. A sensible order: scale out the **stateless** tier first, the database last.

| Lever | Example |
| --- | --- |
| Use resources efficiently | sequential writes, compression |
| Stateless | no session in instance RAM |
| Split data, domains | DB per service, sharding |
| Split reads and writes | primary writes, replicas read, cache |

### Performance: measure, then optimise
Set targets in throughput and **p99**, find the bottleneck with measurements, decide whether the load is **CPU or I/O**, fix that spot, measure again.

| | CPU-bound | I/O-bound |
| --- | --- | --- |
| Signs | CPU near 100% | low CPU, threads waiting |
| Fix | algorithms, data structures | batching, no N+1, indexes |
| Thread pool | ≈ core count | cores × (1 + wait ÷ compute) |

### Availability
**Availability = MTBF / (MTBF + MTTR)**. Recovering faster is usually cheaper than failing less. Availabilities in a chain **multiply**.

```text
Fails every 30 days, 1 hour to recover:
  720 / 721            ≈ 99.86%
Automatic failover, 5 minutes:
                       ≈ 99.99%
Chain 99.95% × 99.9% × 99.95% ≈ 99.8%
Two 99.9% copies in parallel: 99.9999%
```

### Remember
- No distributed system gets to "choose CA".
- CAP's C is not ACID's C.
- Quorum: R + W > N means reads see the latest write.
- Under overload, sacrifice minor features to save the core.
### Interview points
- State CAP? → During a partition, choose consistency or always answering.
- Why p99, not the average? → The average hides the slow requests.
- Raise 99.5% to 99.95%? → Cut MTTR, drop sync dependencies, add redundancy.
### Common mistakes
- Optimising before knowing where the bottleneck is.
- Claiming "sequential always beats concurrent" for I/O-bound work too.
- Chaining many synchronous calls in a request that needs high availability.
::::

::::lab
**Task:** Load-test MiniWallet (Phase 5, `wallet-service` behind nginx): find the knee of `POST /transfers`, add a second instance, then kill one instance under load.

**Write yourself:** `load/transfers.js`, the p50/p95-per-VU table, the nginx upstream (retry, removing a failed node) · **Agent may help with:** Docker Compose, the script that reads actuator metrics.

1. Write `load/transfers.js`: move 1 dong between two random accounts out of 10,000, a fresh `Idempotency-Key` per request.
2. Run 1, 10, 20, 50, 200 VUs, 15 seconds each; mid-run read `hikaricp.connections.pending`.
3. Record req/s, p50, p95; point out the VU level where req/s stops growing, what is full.
4. Add a second instance behind nginx round-robin; compare req/s at 50 VUs.
5. Set `proxy_next_upstream error timeout non_idempotent`, `max_fails=1`; run 20 VUs for 30 seconds, `kill -9` instance 2 at second 10.

### What you should see
```text
VUs  req/s  p50       p95       poolWait
  1     68  10.3ms    37.86ms      0
 10    778  9.96ms    26.95ms      0
 20    610  24.01ms   82.51ms     10
 50    726  57.48ms   139.81ms    38
200    341  557.98ms  870.38ms   190
50 VUs, 3 runs: 1 instance 765-1440 req/s, 2 instances + nginx 939-987 req/s
kill -9 instance 2 at t=10s, retry + max_fails=1: http_req_failed 0.00% (0 out of 11046)
```

### Break it
Remove the retry (`proxy_next_upstream off`, `max_fails=0`) and kill instance 2 as in step 5: nginx keeps sending half the requests to the dead node, `http_req_failed 40.71% (10796 out of 26516)`.

### Questions the agent asks you
- What does `poolWait ≈ VUs − 10` tell you? Check p50 at 200 VUs with Little's Law.
- A second instance did not raise req/s: where is the real bottleneck?
- What makes retrying a `POST` in nginx safe? When could it still move money twice?
::::

## 1. The problem

The ordering flow calls a gateway (99.95%), order (99.9%), inventory (99.9%), payment (99.5%) and PostgreSQL (99.95%) synchronously. The whole flow is only ~99.2%: about 70 hours down per year.

## 2. Key idea

Think of a restaurant: **scalability** is adding kitchens when it's busy, **performance** is dishes coming out fast, **availability** is staying open when a cook is sick. Set targets as **numbers** first.

### 2.1 CAP and PACELC, stated correctly

With two or more nodes, the network **will** sometimes split. CAP asks: at that moment do you **return errors** (keep C: reads always see the latest write) or **return possibly stale data** (keep A)? There's no "CA" distributed system. **PACELC** adds: in normal operation, latency or consistency.

| System | During a partition | Normally |
| --- | --- | --- |
| PostgreSQL + synchronous standby | C: lose the standby and writes hang | C: every commit waits for the standby |
| PostgreSQL/MySQL async replicas | failover may lose the last few transactions | L: replica reads may be stale |
| Cassandra, DynamoDB | A: still accepts writes, reconciles later | L, tunable with quorums |

CAP's C isn't ACID's C (not breaking constraints within one database). CAP is chosen **per kind of data**.

### 2.2 Three goals, which levers?

| Goal | Measured by | Levers |
| --- | --- | --- |
| **Scalability** | load grows with added resources | stateless; split reads/writes, cache; a DB per service; sharding last |
| **Performance** | **p99** (averages hide the slow tail), RPS | find the bottleneck first; CPU: algorithms; I/O: batching, indexes, no N+1 |
| **Availability** | MTBF / (MTBF + MTTR) | redundancy, health checks, automatic failover, degrade non-essentials |

| Scaling | Use when | Don't use when |
| --- | --- | --- |
| Scale up (bigger machine) | databases, before you must shard | you've hit the machine's limit, need fault tolerance |
| Scale out (more machines) | stateless application tiers | sessions still live in RAM |

Failing every 30 days with 1-hour recovery: ≈ 99.86%; 5-minute failover: ≈ 99.99%. Serial chains **multiply** availability; two 99.9% copies in parallel: 99.9999%.

## 3. Worked example

```text
Ordering flow, serial:      0.9995 × 0.999 × 0.999 × 0.995 × 0.9995 ≈ 99.2%
Payment off the sync path ("awaiting payment" order, processed via a queue):
                            0.9995 × 0.999 × 0.999 × 0.9995         ≈ 99.7%
Inventory as 2 copies in 2 AZs: 0.9995 × 0.999 × 0.999999 × 0.9995  ≈ 99.8%
Order 99.95%, DB 99.99% (automatic failover):                        ≈ 99.9%

Thread pool for I/O-bound work ≈ cores × (1 + wait time ÷ compute time)
8 cores, 45 ms waiting on the DB, 5 ms computing:  8 × (1 + 9) = 80 threads
```

Synchronous calls are the first thing to cut when you need high availability. Under overload, **sacrifice the pawn to save the rook**: turn off recommendations and reviews with feature flags to keep ordering alive.

::::deep[Consistency, tail latency and error budgets]
- **Consistency levels** from strong to weak: linearizable, sequential, causal, read-your-writes (read from the primary for a few seconds after writing), monotonic reads, eventual.
- **Quorums**: N replicas, writes wait for W, reads ask R; if **R + W > N** the read and write sets overlap. N = 3, W = 2, R = 2 is common.
- **Tail latency multiplies with fan-out**: if each call is slow 1% of the time, a request fanning out to 100 calls hits at least one slow call ~63% of the time. Reduce it with hedged requests, budget-based timeouts, less fan-out.
- **SLI / SLO / SLA**: a measured number / an internal target / a contract with penalties, looser than the SLO. **Error budget** = 100% − SLO: 99.9% over 30 days is ~43 minutes. When it's spent, stop shipping features. Alert on **burn rate**: burning 2% of the monthly budget in an hour is worth waking someone up.
- **Choose "boring" technology** the team knows: fewer unknown unknowns.
::::

## 4. Working with AI

**Delegate to AI:** chain availability calculations, thread-pool and capacity estimates, load tests with p99 thresholds.

**Check yourself:**

- [ ] Targets have numbers: p99, RPS, availability.
- [ ] No "CA system"; each kind of data states whether it picks C or A under partition.
- [ ] The bottleneck was measured before adding a cache, broker or shards.
- [ ] Synchronous calls on the main path are counted; there's a list of features you can switch off.

## 5. Exercises

### Exercise 1: C or A for three features

Under partition, should these favour consistency or availability: (a) a shopping cart, (b) a wallet balance, (c) a like counter? AI proposes "Cassandra for everything, since AP tolerates failures well". How do you answer?

::::deep[Solution to Exercise 1]
- **(a) Cart: A.** Let people add items even when replicas aren't in sync, merge later. Losing an "add to cart" is worse than a duplicate item (the classic Amazon Dynamo example).
- **(b) Wallet balance: C.** Rejecting a transaction beats spending money twice. Write through one primary with a non-negative balance constraint, and read from the primary when deciding.
- **(c) Likes: A.** Being a few off for a few seconds goes unnoticed; distributed counters merged later.
- One AP store for all three is wrong for (b).
::::

### Exercise 2: Read the "more threads for speed" incident

An image-processing service (CPU-bound) runs on 4 cores with p99 300 ms. AI raises the pool from 4 to 64 threads "to process more in parallel"; p99 goes to 900 ms and throughput doesn't change. Why?

::::deep[Solution to Exercise 2]
- Pure CPU work: only 4 cores really run, the other 60 threads queue and compete, adding context switches and cache misses. Throughput is capped by cores, and each job's latency grows because time is sliced.
- Fix: pool ≈ cores (4–5), a bounded queue, reject early (429) when full. To go faster, optimise the algorithm or scale out.
- By contrast, I/O-bound work (a 45 ms DB call) is what needs many threads or virtual threads.
::::

## Summary

- CAP: under partition choose C or A; PACELC: normally choose latency or consistency.
- CAP's C isn't ACID's C; choose per kind of data.
- Scale out stateless tiers first, shard the database last.
- Measure p99, find the bottleneck, then optimise.
- Availability multiplies along a chain; cut MTTR and synchronous calls.

Further reading: [Trade-off analysis like a senior](/en/posts/phan-tich-trade-off-nhu-senior).

## Useful phrases for interviews

- "During a network partition we have to choose between consistency and availability."
- "There's no such thing as a CA distributed system; partitions will happen."
- "Without a partition, the trade-off becomes latency versus consistency."
- "Keeping the service stateless lets us scale out behind a load balancer."
- "I'd rather measure first than do premature optimization."
- "Fan-out turns tail latency into the common case, so I track p99."
- "This workload is I/O-bound, so a bigger thread pool or non-blocking I/O helps; more CPU won't."
- "Automatic failover brings our MTTR down to a few minutes."
- "Under overload we degrade gracefully by turning off recommendations."
- "Once the error budget is spent, we freeze feature releases."
