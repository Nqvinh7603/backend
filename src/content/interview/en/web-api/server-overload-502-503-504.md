---
title: "A Spring Boot service is overloaded: where do requests queue, and why do clients see connect timeouts, 502, 503 or 504?"
level: senior
access: max
order: 450
subtopic: failure-handling
tier: core
tags: [performance, tomcat, load-balancer, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [timeout-budget-sync-service-calls, l4-vs-l7-load-balancer, stale-tcp-connections-after-db-failover]
quiz:
  question: "A Spring Boot app behind a load balancer takes too long on a request, exceeding the LB timeout. What does the client see?"
  options:
    - "`502 Bad Gateway`"
    - "`503 Service Unavailable`"
    - "A connect timeout on the client side"
    - "`504 Gateway Timeout`"
  answer: 3
  why: "The LB forwarded the request but waited past its timeout, so it returns `504`. `502` is when the connection to the app is closed or reset; `503` means no healthy target or load shedding; a connect timeout means a full backlog."
  wrong:
    - "`502` is when the connection to the app is closed or reset, or the response is invalid. Here the app is alive, just slow."
    - "`503` is for no healthy target or deliberate load shedding. Here the request was accepted and is being processed."
    - "A connect timeout means the TCP connection could not be opened. Here it opened and the request was sent; only the response is late."
---

## Short answer

Requests queue in the OS, then for a Tomcat thread, then for the DB pool. An app slower than the LB timeout gives `504`, load shedding gives `503`, a broken connection gives `502`, and a full OS queue gives a connect timeout.

```mermaid
flowchart TD
  K["kernel backlog"] -->|"full"| E1["connect timeout"]
  K --> T["Tomcat thread<br/>waits for HikariCP"]
  T -->|"slower than LB timeout"| E2["504"]
  T -->|"rejects, health fails"| E3["503"]
  T -->|"crash, reset"| E4["502"]
```

**3 points to say:**

1. An app slower than the LB timeout gives `504`.
2. The usual bottleneck is the DB pool.
3. Fail fast, return `503` early.

## 1. 200 Tomcat threads compete for 10 DB connections

When a SQL query slows down, the first ten requests hold all ten HikariCP connections. Later requests still get a thread but stand waiting for a connection, until all 200 threads are busy. From then on new requests wait for a thread, and new connections back up into the OS queue.

| Layer | Setting | Default |
|---|---|---|
| OS queue | `server.tomcat.accept-count` | 100 |
| Worker threads | `server.tomcat.threads.max` | 200 |
| DB pool | `spring.datasource.hikari.maximum-pool-size` | 10 |

## 2. The error code tells you which layer failed

- `504`: the LB forwarded the request but the app answered too slowly.
- `503`: the LB has no healthy instance, or the app is shedding load.
- `502`: the app crashed or the connection closed midway.
- Connect timeout: the OS queue is full, so SYN packets are dropped. Clients see this when they call the app directly; behind an LB they usually get `504`.

## 3. Shorten the connection wait and return `503` early

HikariCP waits 30 seconds for a connection by default. Lower `connection-timeout` to 1–3 seconds and return `503` with `Retry-After` when it expires, so threads are released sooner.

Keep the health check light and on its own port. If it has to wait for a thread too, the overloaded instance gets restarted and its load moves to the others.

Watch `tomcat.threads.busy`, `hikaricp.connections.pending` and p99 latency to see the queue growing before errors appear.

## Follow-up questions

- **Can you raise the thread count or pool size?** That usually makes it worse, because a struggling DB gets even more load.
- **Do virtual threads solve it?** No, requests still wait at the DB pool.
- **Trap:** Seeing `504` and going off to fix the load balancer wastes time. The LB is only reporting that it waited too long; the cause is usually the app or the DB behind it.
