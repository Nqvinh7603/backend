---
title: "Tomcat has 200 threads by default: what happens to request 201 and connection 9,000?"
level: senior
access: pro
order: 460
subtopic: failure-handling
tags: [tomcat, thread-pool, connections, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [io-models-blocking-epoll-virtual-threads, file-descriptor-too-many-open-files, java-high-cpu-hang-troubleshooting]
quiz:
  question: "Tomcat with `maxThreads=200` has all 200 threads busy. A 201st request arrives on an already open connection. What happens?"
  options:
    - "It is rejected at once with `503 Service Unavailable`"
    - "Tomcat creates a 201st thread beyond the limit"
    - "It waits in a queue until a thread frees up; latency rises"
    - "The connection is reset immediately"
  answer: 2
  why: "`maxThreads` caps concurrent request processing, not connections; the 201st request waits for a free thread. Refusals or timeouts only happen past `maxConnections` with a full backlog too."
---

## Short answer

**`maxThreads` (200)** is how many requests are **processed concurrently**, **`maxConnections` (8,192)** is how many **TCP connections are held**. Request 201 **waits in line for a thread**; connections beyond 8,192 sit in the **kernel backlog** (`acceptCount` 100), and once it's full clients time out, so connection 9,000 most likely times out.

```mermaid
flowchart TD
  C["client"] --> Q["kernel backlog<br/>acceptCount 100"]
  Q --> A["Acceptor + Poller<br/>maxConnections 8192"]
  A --> E["Executor<br/>maxThreads 200"]
  Q -->|"backlog full"| X["timeout or refused"]
  E -->|"all threads busy"| W["request waits"]
```

**3 points to say:**

1. **Request 201 is not rejected**: it waits for a free thread and latency rises; idle keep-alive connections count as connections but **hold no thread**.
2. Beyond `maxConnections` → **kernel backlog**; when that is full the client gets a **timeout or connection refused**.
3. Size threads with **Little's Law** (1,000 req/s × 100 ms ≈ 100); the **downstream** such as the DB pool is the real limit, even with virtual threads.

## 1. What path does a connection take?

```text
client ──► kernel accept queue (acceptCount=100, capped by somaxconn)
        ──► Acceptor: at most maxConnections=8192 open sockets
        ──► Poller (epoll): which sockets have data
        ──► Executor: maxThreads=200 process requests, the rest queue
```

Spring Boot: `server.tomcat.threads.max`, `server.tomcat.max-connections`, `server.tomcat.accept-count`.

## 2. How do connections differ from threads?

| Criterion | Connection | Request in progress |
|---|---|---|
| Costs | an fd, socket memory | a thread |
| Limit | `maxConnections` | `maxThreads` |
| Idle keep-alive connection | still counts | takes no thread |

That's NIO's advantage over one thread per connection.

## 3. Does raising `maxThreads` fix it?

Only if threads mostly **wait on I/O** and **the downstream can take it**. With a DB pool of 20 connections, 1,000 threads just wait in `getConnection`.

- **Little's Law**: concurrency = throughput × latency. 1,000 req/s × 100 ms ≈ **100 threads**.
- **Timeouts on downstream calls** so threads aren't held forever.
- **Watch** `tomcat.threads.busy` and the queue length.

## 4. What about virtual threads?

Spring Boot 3.2+ with `spring.threads.virtual.enabled=true`: every request runs on a virtual thread, so **the 200-thread limit stops being the bottleneck**. The bottleneck moves to real resources: connection pools, downstream rate limits, CPU. Use **semaphores or bulkheads** so you don't crush the DB.

## Follow-up questions

- **Why do health checks fail when threads are exhausted?** Health checks need a thread too; consider a separate management port.
- **How should the load balancer be configured?** Bounded timeouts and retries, so it doesn't amplify load on an overloaded server.
- **Trap:** "200 threads means at most 200 users." One thread serves many requests in sequence, and idle connections take no thread.
