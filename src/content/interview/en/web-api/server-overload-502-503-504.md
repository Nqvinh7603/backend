---
title: "A Spring Boot service is overloaded: where do requests queue, and why do clients see connect timeouts, 502, 503 or 504?"
level: senior
access: pro
order: 450
subtopic: failure-handling
tags: [performance, tomcat, load-balancer, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [timeout-budget-sync-service-calls, l4-vs-l7-load-balancer, stale-tcp-connections-after-db-failover]
---

## Short answer

Requests **queue at several layers**: the kernel accept queue (backlog), Tomcat's connection queue (`max-connections`, `accept-count`), the thread pool (`threads.max`), then downstream resource pools like HikariCP. Each full layer produces a different symptom: full backlog → **connect timeout**; app slower than the LB timeout → **504**; no healthy backend or the app deliberately rejects → **503**; the backend closes/resets the connection → **502**.

## 1. What are the queues in Tomcat (Spring Boot 3 and 4)?

| Layer | Setting | Default | When full |
|---|---|---|---|
| Worker threads | `server.tomcat.threads.max` | 200 | Connections wait for a thread |
| Held connections | `server.tomcat.max-connections` | 8192 | No more accepts |
| OS backlog | `server.tomcat.accept-count` | 100 | SYNs dropped → connect timeout |
| DB pool | `hikari.maximum-pool-size` | 10 | Threads wait `connection-timeout` 30s |

The usual bottleneck is the **10-connection DB pool**: 200 threads fight over it, latency soars, and it spreads up the layers.

## 2. Where does each error come from?

- **Connect timeout**: the client hits the app directly, the backlog is full, SYNs are dropped.
- **504 Gateway Timeout**: the LB sent the request but the app didn't answer within the LB timeout (e.g. 60s).
- **503 Service Unavailable**: the LB has no healthy targets (health checks fail because the health endpoint queues too), or the app is load shedding on purpose.
- **502 Bad Gateway**: the app crashed/OOMed, the connection was reset, or the app's keep-alive closed before the LB's.

## 3. How do you handle it?

- **Fail fast** instead of queueing long: bound the queues, short Hikari `connection-timeout` (1–3s), return `503` + `Retry-After` early.
- **Lightweight health checks** separated from the main thread pool (a separate management port), so an overloaded instance doesn't trigger cascading restarts.
- **Measure**: `tomcat.threads.busy`, `hikaricp.connections.pending`, p99 latency; scale on saturation, not just CPU.

## Summary

- Queues: backlog → Tomcat connections → threads → DB pool.
- Connect timeout: full backlog; 504: slow app; 503: no healthy target/rejection; 502: broken connection.
- Fail fast, return 503 + Retry-After.
- Separate health checks, measure saturation.

## Follow-up questions

- **What does Little's law say?** Concurrency = throughput × latency; 10× latency needs 10× concurrency for the same throughput.
- **Raise `threads.max` or the pool size?** Usually worse: it pushes more load onto a DB that's already choking.
- **Do virtual threads fix it?** They remove the thread limit, but the bottleneck moves to the DB pool; you still need concurrency limits.
- **Trap:** "A 504 means the LB is broken." It usually means the backend is too slow; check app latency before blaming infrastructure.
