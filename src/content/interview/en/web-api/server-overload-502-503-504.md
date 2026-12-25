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

Requests **queue through several layers**: the OS queue → Tomcat → threads → the DB pool. Whichever fills up gives a different error: **connect timeout**, **504**, **503**, **502**.

```mermaid
flowchart TD
  K["kernel backlog"] -->|"full"| E1["connect timeout"]
  K --> T["Tomcat thread<br/>waits for HikariCP"]
  T -->|"slower than LB timeout"| E2["504"]
  T -->|"rejects, health fails"| E3["503"]
  T -->|"crash, reset"| E4["502"]
```


**3 points to say:**

1. App slower than the LB timeout → 504.
2. The usual bottleneck is the DB pool.
3. Fail fast, return `503` early.

## 1. Where do requests queue?

Like a busy restaurant: the line outside (backlog), tables (connections), waiters (threads) and the kitchen (DB pool). A slow kitchen backs everything up.

| Layer | Setting | Default |
|---|---|---|
| Worker threads | `server.tomcat.threads.max` | 200 |
| OS queue | `server.tomcat.accept-count` | 100 |
| DB pool | `hikari.maximum-pool-size` | 10 |

200 threads fighting over 10 DB connections is the most common bottleneck.

## 2. Where does each error come from?

- **Connect timeout**: the OS queue is full, SYN packets are dropped.
- **504**: the LB forwarded it, but the app answered too slowly.
- **503**: the LB has no healthy instances, or the app sheds load.
- **502**: the app crashed or the connection closed mid-way.

## 3. How do you handle it?

- **Fail fast**: short DB connection wait (1–3 seconds), return `503` + `Retry-After` early.
- **A light health check**, separate, so an overloaded instance isn't restarted in a chain.
- **Measure** `tomcat.threads.busy`, `hikaricp.connections.pending`, p99 latency.

## Follow-up questions

- **Raise threads or pool size?** Usually worse: more load on an already choked DB.
- **Do virtual threads solve it?** No; the bottleneck moves to the DB pool.
- **Trap:** "504 means the load balancer failed." Usually the app is too slow.
