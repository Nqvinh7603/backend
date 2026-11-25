---
title: "Design principles: CAP, PACELC, scalability, performance and availability"
description: "The foundational principles of system design and the common trade-offs, CAP stated correctly (P is not optional) and PACELC, four scalability levers, performance tuning by p99 and by CPU- vs I/O-bound load, availability through MTBF/MTTR, failover, degradation, SLOs and error budgets, with an exercise computing the availability of a service chain."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [system-design, cap-theorem, scalability, availability, performance, slo]
---

Scalability, performance and availability are the three goals system design rounds probe most, and they often pull in three different directions. This post states CAP and PACELC correctly, then for each goal covers how to measure it, which levers to pull and where the trade-offs are. The numbers come from the [back-of-the-envelope estimation](/en/posts/uoc-luong-back-of-the-envelope) post.

:::summary
- CAP: during a network partition you must choose **C or A**, P can't be dropped; PACELC: otherwise choose **latency or consistency**.
- The C in CAP (every replica sees the latest value) differs from the C in ACID (no broken constraints).
- Scalability: use resources efficiently, stay **stateless**, split by data, business and operation (read/write, caching).
- Performance: set goals with **p99** and throughput, find the bottleneck, tune for CPU- or I/O-bound load.
- Availability = MTBF / (MTBF + MTTR); cutting recovery time is usually cheaper than failing less often.
- Trap #1: premature optimization, before you have measurements.

**Picture it:** a restaurant: scalability is adding kitchens when it gets busy, performance is dishes coming out fast, availability is staying open when one cook calls in sick.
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

## 1. Foundational principles and common trade-offs

**Key idea:** numeric goals first, accept trade-offs, avoid premature optimization.

| Principle | Meaning |
| --- | --- |
| Define goals first | With numbers ([the interview process](/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau)) |
| Know the limits | Even "great" technology has them |
| KISS, no premature optimization | Don't add Kafka when an outbox table is enough |
| 80/20 | 20% of the flows carry 80% of the load: optimize that 20% |
| Understand how it works | Redis is single-threaded, so `KEYS *` can freeze a node |

Common trade-off pairs: consistency–availability, consistency–performance, space–time, performance–security, complexity–flexibility, speed–quality. Many can be **resolved** by separating a coupling ([analysing trade-offs like a senior](/en/posts/phan-tich-trade-off-nhu-senior)).

::::deep[Principles and trade-off pairs]
| Trade-off pair | Example |
| --- | --- |
| Consistency vs availability | CAP: during a partition, return an error or stale data |
| Consistency vs performance | Sync vs async; strong vs eventual consistency |
| Space vs time | Caching, compression, normalization vs pre-aggregation, batch vs stream |
| Performance vs security | Encryption and per-step authorization slow requests |
| Complexity vs flexibility | Microservices are flexible but hard to operate |
| Development speed vs quality | Ship fast with tech debt, or slow and solid |

- A coupling can be separated in time, in space, or between parts and whole.
- **Trade-offs:** no option wins on every axis. Most design decisions pick one side of a few familiar pairs like those above.
- **KISS:** keep it simple, don't make people think. It goes with avoiding premature optimization and over-engineering.
- **SOLID** and **80/20** apply at system level too.
- **Understand how existing solutions work** before using them; compare a technology's limits with your needs.
::::

## 2. CAP and PACELC, stated correctly

**Key idea:** partitions will happen, so CAP asks: at that moment, **return an error (keep C) or possibly stale data (keep A)**.

| Letter | Meaning |
| --- | --- |
| C (consistency) | Reads always see the latest write (linearizability) |
| A (availability) | A live node always gives a non-error response |
| P (partition tolerance) | Keeps working when the network between nodes splits or drops messages |

```mermaid
flowchart TD
  A[Network partition?] -->|Yes| B{Choose}
  B -->|C| C[Refuse or wait: error, timeout]
  B -->|A| D[Answer now: possibly stale]
  A -->|No| E{PACELC: choose}
  E -->|L| F[Answer fast, replicate asynchronously]
  E -->|C| G[Wait for replicas to confirm, slower]
```

| System | During a partition | Normal operation |
| --- | --- | --- |
| PostgreSQL + sync standby (`synchronous_commit = on`) | PC: writes hang if the standby is gone | EC: every commit waits for the standby |
| PostgreSQL/MySQL async replicas (the default) | Failover may lose the last few transactions | EL: replica reads may be stale |
| Cassandra, DynamoDB | PA: keep accepting writes, reconcile later | EL, tunable with quorums |
| Redis Sentinel | Failover may lose writes | EL |

:::pitfall[There is no "CA" distributed system]{level=mid}
Only a **single-machine** system is "CA". With two or more nodes, the network between them will fail at some point and you must pick C or A.
:::

:::til[The C in CAP is not the C in ACID]{level=mid}
- **ACID:** no broken constraints (foreign keys, `CHECK`, non-negative balance) within **one** database.
- **CAP:** every replica returns the same latest value.

The primary can satisfy ACID's C while a lagging replica violates CAP's C.
:::

::::deep[Consistency levels and quorums]
As if there were a single copy: that is C (linearizability). With no partition, PACELC still makes you choose latency or consistency. Saying "my system is CA" in an interview usually gets challenged right away, since a single machine has no partitions between nodes. CAP's C is about many copies of the data.

CAP is often stated as "at most two of three", which invites the misreading that you can "pick CA". ACID's C means a transaction moves the database from one valid state to another, mostly as defined by the application. Synchronous PostgreSQL: the primary waits for a sync standby. Redis Sentinel replicates asynchronously, so failover may lose writes.

Between "strong" and "eventual" there are several levels, strongest first:

- **Linearizable:** reads always see the latest write in real time. The most expensive.
- **Sequential:** all nodes see the same order of writes, possibly delayed.
- **Causal:** causally related things (a reply after a comment) are seen in the right order.
- **Read-your-writes:** you always see what you just wrote. Often done by reading from the primary for a few seconds after a write, or pinning the session to one node.
- **Monotonic reads:** you never see data "go back in time" between two reads.
- **Eventual:** once writes stop, replicas eventually converge.

**Quorums** in Dynamo-style systems: N replicas, a write waits for W acknowledgements, a read asks R replicas. If **R + W > N**, the read set and write set always overlap, so a read sees the latest version (assuming no clock problems or concurrent writes). Example N = 3, W = 2, R = 2. Lowering W or R is faster and more available, at the cost of possibly stale reads.
::::

## 3. Scalability: four levers

**Key idea:** adding resources raises capacity roughly in proportion.

| Lever | What to do |
| --- | --- |
| Use resources efficiently | Few context switches, suitable data structures, compression, sequential writes |
| Stateless | No sessions in RAM: just add instances |
| Separate storage | A database per service; sharding |
| Separate business logic | By domain, importance, request source |
| Separate by operation | Write to primary, read from replicas, cache |
| Shared infrastructure | Database, LB, bandwidth, third parties can all become the bottleneck |

:::tradeoff[Scale up or scale out]{level=mid}
- **Scale up:** bigger machine, no code changes; but there's a ceiling, price grows faster than linearly, and it's still a single point of failure.
- **Scale out:** more machines, better fault tolerance; needs statelessness, and for data, sharding and distributed transactions.

Order: scale out the stateless app tier → scale up the database → replicas and caching → sharding.
:::

::::deep[Splitting business logic and scaling order]
- Split the business layer by domain (microservices, DDD); by importance (scale the core first, degrade the rest); by request source (external/internal, web/mobile).
- Split storage vertically (a database per service) and horizontally (partitioning, sharding). Resources: CPU limit context switches, RAM choose suitable data structures, disk compress and prefer sequential writes. Stateless means adding instances behind a load balancer just works; the cache is shared infrastructure too, and offloads the database.
- Scale up (vertical) has no distributed problems; scale out (horizontal) has practically no ceiling and needs load balancing.
- Scale out the app tier first because it's cheap; scale up the database to a reasonable size; shard last.
::::

## 4. Performance: measure, find the bottleneck, then optimize

**Key idea:** numeric goals (e.g. ≥ 10K QPS, p99 < 250 ms), find the bottleneck, fix that spot, measure again.

Throughput is RPS, QPS, TPS, Mbps; latency uses **p99** (99% of requests are faster than this), because the average hides the slow tail.

| | CPU-bound | I/O-bound |
| --- | --- | --- |
| Symptoms | CPU near 100% | Low CPU, threads waiting on disk, network |
| Locate it | `perf`, async-profiler, eBPF | `iostat`, `vmstat`, APM, tracing |
| Optimize | Algorithms, data structures | Batching, no N+1, indexes, non-blocking |
| Thread pool | ≈ cores (+1) | ≈ cores × (1 + wait time ÷ compute time) |

:::pitfall["Sequential is always faster than concurrent" only holds for pure CPU work]{level=mid}
If A waits 45 ms on the database out of every 50 ms, running sequentially leaves the CPU idle 90% of the time; interleaving lets B use the CPU while A waits. CPU-bound work: **threads shouldn't exceed the core count**; I/O-bound work needs concurrency.
:::

::::deep[Bottlenecks, the communication layer and tail latency]
- The original argument: on one core, running A then B is always faster than interleaving because interleaving costs context switches; true only when A and B only use CPU. CPU-bound: CPU near 100%, little waiting; locate with profilers; non-blocking I/O for I/O-bound load.
- Check a p99 target with a load test that fails when it misses the SLO, without the tool under-reporting p99 (coordinated omission): see [Performance testing](/en/posts/performance-test-load-stress-soak). Max is for reference only because one unlucky request skews it.
- Common APMs: New Relic, Datadog. Less work on the critical path means moving it to async processing; optimization is a loop, not a step; I/O tuning includes optimizing the callee (indexes).
- Communication layer: non-blocking, batching, compression, a compact serialization format, a suitable network I/O model (the [synchronous communication](/en/posts/giao-tiep-dong-bo-rest-grpc-http2) post).
- Four bottleneck groups: **CPU** (context switches, I/O wait), **memory** (size, swapping), **disk** (IOPS depend on hardware, sequential writes are far faster than random, fragmentation), **network** (bandwidth, I/O model). How to measure each: the [I/O model](/en/posts/io-model-epoll-va-file-descriptor) post.

**Why p99, and how tail latency multiplies under fan-out.** A user request often calls many services or shards in parallel and waits for the slowest. If each call has a 1% chance of being slow (beyond p99), a request that makes 100 calls is slow with probability 1 − 0.99¹⁰⁰ ≈ **63%**. Each component's tail becomes the whole system's body.

Ways to shrink the tail:

- **Hedged requests:** if no reply arrives by the p95 mark, send the request to another replica and take whichever answers first.
- **Deadline budgets:** split the request's total time across its steps, so later steps know how much is left.
- **Less fan-out:** precompute or denormalize so a request touches fewer nodes.
- **Watch GC pauses and noisy neighbours:** two common causes of long tails on the JVM and in the cloud.
::::

## 5. Availability: design for failure

**Key idea:** everything fails: redundancy, fast detection, fast switchover, sacrifice the extras to protect the core.

MTBF: time between failures; MTTR: time to recover. Failing every 30 days with 1 hour to recover → 720 / 721 ≈ 99.86%; automatic failover in 5 minutes → ≈ 99.99%.

| Group | Mechanism | Example |
| --- | --- | --- |
| Redundancy | Leader election, consensus | Raft (etcd, Kafka KRaft), Paxos |
| | Promote a standby | Redis Sentinel, Patroni |
| Protection | Timeouts, degradation, rate limiting | [timeouts, retries, circuit breakers](/en/posts/timeout-retry-va-circuit-breaker) |
| Detection | Heartbeats, health checks | LB drops dead nodes |
| Operations | Canary, blue-green | 1–5% of traffic first |
| | Chaos engineering | Kill nodes on purpose |

```mermaid
flowchart LR
  H[Heartbeat lost] --> D[Failure detected]
  D --> E[Elect a new leader or promote a standby]
  E --> R[Reroute traffic]
  R --> M[System keeps running, fix the dead node later]
```

:::tradeoff[Redundancy costs money, and "sacrifice a pawn to save the rook"]{level=senior}
Redundancy means paying for machines that wait: two availability zones nearly double the cost. Under overload, **sacrifice a pawn to save the rook**: switch off recommendations, reviews and viewing history to keep ordering and payment alive, via feature flags chosen in advance.
:::

A chain in series **multiplies**: 0.9995 × 0.999 × 0.9995 ≈ 99.8%. Two 99.9% copies in parallel: 1 − 0.001² = 99.9999%. Every synchronous dependency is an availability debt.

::::deep[Availability details, SLI, SLO, SLA and error budgets]
- Reducing MTTR is usually much cheaper than making hardware fail less.
- Full mechanisms: leader election via a consensus protocol; promoting a standby (Patroni for PostgreSQL); the load balancer drops nodes that don't answer; canary sends the new version 1–5% of traffic first. Paxos is older and harder than Raft. Chaos engineering kills nodes on purpose to prove failover works.
- Recommendations are a typical "pawn"; a feature flag is the switch that turns it off. Multiple regions add consistency problems on top. Decide the "pawns" in advance instead of debating it mid-incident; the saying comes from chess.
- The chain above: gateway 99.95%, service 99.9%, database 99.95% in series; the parallel copies must be independent.

- **SLI** (service level indicator): a measured number. For example, the fraction of requests that return no 5xx and finish under 300 ms.
- **SLO** (objective): the internal target for an SLI. For example, 99.9% of requests over 30 days meet the SLI.
- **SLA** (agreement): a commitment to customers, with penalties. Always looser than the SLO (e.g. SLA 99.5% when the SLO is 99.9%) to leave a buffer.

**Error budget** = 100% − SLO. At 99.9% over 30 days, the budget is ~43 minutes of failure, or 0.1% of requests. The team may "spend" it on releases and experiments. When it runs out, feature releases stop and the effort goes into stability. This turns the "fast or stable" argument into one number both sides watch.

Alerting on **burn rate** (how fast the budget is spent) beats instantaneous thresholds: burning 2% of the monthly budget in 1 hour is worth waking someone up; a stray minute of errors isn't.
::::

## 6. Choosing technology

**Key idea:** prefer "boring", proven technology the team already knows; each team has only a few "innovation tokens".

Old technology has many "known unknowns" (documented bugs with workarounds) and few "unknown unknowns". To check a project is alive: commit and release frequency, number of contributors (sites like Open Hub aggregate this).

::::deep[Checking that a technology is alive]
- Pick technology with a large community and active development; don't spend "innovation tokens" where they make no difference.
- New technology is the opposite: few "known unknowns", many "unknown unknowns".
- One more signal: whether issues get answers.
::::

## Exercises

### Exercise 1: Availability of a call chain

**Task:** an order request passes through an API gateway (99.95%), the order service (99.9%), synchronously calls the inventory service (99.9%) and the payment service (99.5%), and all share one PostgreSQL (99.95%). Compute the availability of the ordering flow and propose how to get it above 99.9%.

::::deep[Solution to exercise 1]
In series, so multiply: 0.9995 × 0.999 × 0.999 × 0.995 × 0.9995 ≈ **0.9920**, i.e. ~99.2%, about 70 hours of downtime a year. The main culprit is payment at 99.5%.

How to raise it:

- **Take payment off the synchronous path:** create the order as "awaiting payment", process payment asynchronously through a queue and report the result later. The flow becomes ≈ 0.9995 × 0.999 × 0.999 × 0.9995 ≈ 99.7%.
- **Inventory:** make reservation asynchronous, or run 2 copies in 2 AZs. Two 99.9% copies in parallel → ~99.9999%, and the chain becomes ≈ 0.9995 × 0.999 × 0.9995 ≈ 99.8%.
- **Order service and database:** multiple instances and automatic failover (Patroni) to cut MTTR. With order at 99.95% and the database at 99.99%, the chain reaches ≈ 99.9%.

Lesson: the number of services called synchronously in one request is the first thing to cut when you need high availability.
::::

### Exercise 2: Choosing C or A for three features

**Task:** during a partition, should each feature favour consistency or availability? (a) shopping cart, (b) wallet balance, (c) like counter.

::::deep[Solution to exercise 2]
- **(a) Shopping cart: A.** Let items be added even if replicas aren't in sync and merge later (union of the two carts). Losing an add-to-cart is much worse than a duplicated item. This is the classic Amazon Dynamo example.
- **(b) Wallet balance: C.** Refusing a payment beats spending the same money twice. Write through one primary with a non-negative balance constraint, and read the balance for decisions from the primary.
- **(c) Likes: A.** Being off by a few for a few seconds goes unnoticed. Count in several places and merge (distributed counters, CRDTs).

One system often makes all three choices at once: CAP is decided **per kind of data**, not for the whole system.
::::

## Remember

- [ ] State CAP correctly (during a partition choose C or A) and explain the "ELC" half of PACELC.
- [ ] Tell the C in CAP from the C in ACID.
- [ ] List the four scalability levers and the order a system scales from small to large.
- [ ] Explain why p99 is used, and how tuning differs for CPU-bound and I/O-bound load.
- [ ] Compute availability from MTBF/MTTR, for chains in series and in parallel.
- [ ] Know in advance which extra features can be switched off under overload.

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
