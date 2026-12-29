---
title: "Design principles: CAP, PACELC, scalability, performance and availability"
description: "Five services in a row, each above 99%, and the order flow is still down 70 hours a year. From that multiplication we get to cutting calls, adding spares, reading CAP correctly, and measuring p99 before tuning anything."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [system-design, cap-theorem, scalability, availability, performance, slo]
---

:::summary
When services call each other in a row, their uptime percentages multiply, so the cheapest way to be down less is to have fewer calls in the row and to recover faster. Once you have two copies they will lose touch at some point, and then you choose between an error and possibly old data, separately for each kind of data. When the system is slow, measure p99 and find the bottleneck before adding machines or threads.
:::

::::sheet
### General system design principles
Set numeric goals before you choose a technology. Every option has drawbacks.

- Don't optimise before you have measurements
- Don't add Kafka when an outbox table is enough
- Focus on the few flows that carry most of the load
- Redis runs commands on one thread, so `KEYS *` blocks others

### The CAP theorem and PACELC
When the network between copies breaks, **CAP** makes you choose an error (C) or possibly old data (A). **PACELC** adds that otherwise you still choose latency or consistency.

```mermaid
flowchart TD
  A{"Partition?"} -->|yes| B{"C or A"}
  B -->|C| C["Error or wait"]
  B -->|A| D["Answer now, maybe stale"]
  A -->|no| E{"L or C"}
  E -->|L| F["Asynchronous replication"]
  E -->|C| G["Wait for replicas to confirm"]
```

### Four ways to improve scalability
A scalable system handles more load with more machines. Add them to the **stateless** tier first and the database last.

| Method | Example |
| --- | --- |
| Use resources efficiently | sequential writes, compression |
| Stateless | no session in instance RAM |
| Split data, domains | DB per service, sharding |
| Split reads and writes | write to primary, read from replicas or cache |

### Measure p99 and tell CPU-bound from I/O-bound load
**p99** is the time that 99% of requests beat. Measure to find the bottleneck, see whether it is computing or waiting, then fix it.

| | CPU-bound | I/O-bound |
| --- | --- | --- |
| Signs | CPU near 100% | low CPU, threads waiting |
| Fix | algorithms, data structures | batching, no N+1, indexes |
| Thread pool | ≈ core count | cores × (1 + wait ÷ compute) |

### Calculate availability from MTBF and MTTR
Availability is MTBF / (MTBF + MTTR). Recovering faster is usually cheaper than failing less. Availabilities of services called in a row multiply.

```text
Fails every 30 days, 1 hour to recover:
  720 / 721            ≈ 99.86%
Automatic failover, 5 minutes:
                       ≈ 99.99%
Chain 99.95% × 99.9% × 99.95% ≈ 99.8%
Two 99.9% copies in parallel: 99.9999%
```

### Remember
- A distributed system can't choose CA, because networks break.
- The C in CAP is different from the C in ACID.
- With a quorum where R + W > N, reads see the latest write.
- Under overload, turn off minor features to protect the main flow.
### Interview points
- What does CAP say? → When the network breaks, choose consistency or always answering.
- Why p99 instead of the average? → The average hides the slow requests.
- How do you raise 99.5% to 99.95%? → Cut MTTR, make fewer synchronous calls, add spare copies.
### Common mistakes
- Optimising before knowing where the bottleneck is.
- Adding threads when the CPU is already near 100%.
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

Press "Place order" and the request goes through the gateway (up 99.95% of the time), order (99.9%), inventory (99.9%), payment (99.5%) and PostgreSQL (99.95%). Each of them looks fine. But they call each other in a row and one failure stops the whole flow, so the numbers multiply to about 99.2%. That's roughly 70 hours a year when customers can't order, although no team sees anything wrong with its own service.

## Make fewer synchronous calls to raise availability

In that multiplication, payment pulls the result down the most. Yet the customer doesn't need to wait for the charge before the order exists. Create the order as "awaiting payment", put the charge in a queue, and orders keep coming in even when payment is down.

```text
Ordering flow, in a row:   0.9995 × 0.999 × 0.999 × 0.995 × 0.9995 ≈ 99.2%
Payment off the synchronous path ("awaiting payment" order, handled via a queue):
                           0.9995 × 0.999 × 0.999 × 0.9995        ≈ 99.7%
Inventory, 2 copies in 2 AZs: 0.9995 × 0.999 × 0.999999 × 0.9995  ≈ 99.8%
Order 99.95%, DB 99.99% (automatic failover):                      ≈ 99.9%
```

Adding machines comes after that step. Two copies of inventory in two places, each at 99.9%, are down only when both are down, which works out to 99.9999%. The calculation holds when the copies fail independently. The same bug in a new deploy takes both down at once.

There's another direction people forget: recover faster. A database that fails once every 30 days and takes 1 hour to bring back is up 99.86%. Let it fail just as often but switch to a standby automatically within 5 minutes, and you get 99.99%. Making it fail less often usually costs much more.

## Choose consistency or availability with CAP and PACELC

Having a spare means the data is in two places, and sooner or later the network between them will break for a while (a network partition). CAP is about exactly that moment. A machine gets a read and can't ask the other one, so it has two options: return an error to be sure it never serves old data (choosing C), or return what it has even though it may be old (choosing A).

```mermaid
flowchart TD
  A["Network partition?"] -->|"Yes"| B{"Choose"}
  B -->|"C"| C["Return errors, wait"]
  B -->|"A"| D["Answer now, data may be stale"]
  A -->|"No (PACELC)"| E{"Choose"}
  E -->|"L"| F["Fast, async replication"]
  E -->|"C"| G["Wait for replicas to confirm"]
```

You don't get to choose whether the network breaks, so "my system is CA" is a wrong answer in an interview. PACELC adds the other half: when the network is fine you still choose between answering quickly and waiting for the copies to agree. PostgreSQL with a synchronous standby waits, and if the standby dies, writes hang. With asynchronous replicas it's quick, but reading a replica may show old data. Cassandra lets you adjust this per query.

Choose separately for each kind of data. For a wallet balance, an error is better than a wrong number, while nobody notices a like count that's off by a few. This C is also different from the C in ACID, which means keeping the constraints inside one database valid.

## Scale out the stateless application tier before the database

When more customers arrive, the application tier is the easiest place to grow, as long as it keeps nothing of its own in RAM. With sessions in Redis, any machine can serve anyone. The database comes last: buy a bigger machine, add a cache, add replicas for reads, and [shard](https://steelreed.com/en/posts/sharding-chon-shard-key-va-resharding/) only when nothing else is left.

Some evenings get so busy that you can't add machines in time. Prepare feature flags that turn off product recommendations and reviews, so the capacity goes to ordering.

## Measure p99 and tell CPU from I/O load before optimising

An average response time of 80 ms is good, but 1% of your customers may still be waiting 3 seconds. That's why people look at p99, the time that 99% of requests beat. If a page calls 100 services in parallel and each is slow 1% of the time, 63% of page views hit at least one slow call.

Once you've found the slow spot, see whether it is computing or waiting. A CPU near 100% is computing, more threads would only compete with each other, and you have to fix the algorithm or add cores. A low CPU with slow requests is waiting for the database or the network, and that's when batching queries, adding indexes and having more threads help. A quick way to size the pool:

```text
threads ≈ cores × (1 + wait time ÷ run time)
8 cores, 45 ms waiting for the DB, 5 ms running:  8 × (1 + 9) = 80 threads
```

Check that the database can take 80 queries at once.

## Exercises

### Exercise 1: Choose C or A for a cart, a balance and a like count

When the copies lose touch, do you choose being right or always answering for (a) a shopping cart, (b) a wallet balance, (c) a like count? The AI suggests Cassandra for all three "because it tolerates failures well". What do you think?

::::deep[Solution to Exercise 1]
(a) Always answer. Let customers keep adding items and merge the two carts when the network is back. An extra item can be removed by the customer, but losing one they just added is annoying. This is the famous example from Amazon Dynamo.

(b) Be right. Refusing a transaction beats letting someone spend the same money twice. Write through one primary with a constraint that the balance can't go negative, and read from the primary when deciding.

(c) Always answer, count separately and merge later.

One approach for all three is wrong for (b). Cassandra can be set to stronger consistency, but for balances a database with transactions is simpler and safer.
::::

### Exercise 2: A bigger thread pool makes image processing slower

An image-processing service runs on 4 cores with a p99 of 300 ms. The AI raises the pool from 4 to 64 threads "to do more in parallel". p99 becomes 900 ms and the number of images per second stays the same. Why, and how do you fix it?

::::deep[Solution to Exercise 2]
Processing images is computation. 4 cores run only 4 jobs at a time, so 64 threads have to share them, each job is interrupted along the way, and all of them take longer. The total per second is still set by the 4 cores.

Bring the pool back to 4 or 5, put a limit on the queue, and return 429 early when it's full. To really go faster, improve the algorithm or add machines. Many threads, or virtual threads, only suit work that spends most of its time waiting.
::::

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
