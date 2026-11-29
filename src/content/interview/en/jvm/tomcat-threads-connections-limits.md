---
title: "Tomcat has 200 threads by default: what happens to request 201 and connection 9,000?"
level: senior
access: pro
order: 340
subtopic: production-troubleshooting
tags: [tomcat, thread-pool, connections, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [io-models-blocking-epoll-virtual-threads, file-descriptor-too-many-open-files, java-high-cpu-hang-troubleshooting]
---

## Short answer

Tomcat NIO separates two limits: **`maxThreads` (default 200)** is the number of requests **processed concurrently**; **`maxConnections` (default 8,192)** is the number of **TCP connections held**, watched by a poller using epoll. **Request 201 isn't rejected**: it queues for a free thread and latency rises. **Connections from 8,193 on** sit in **the kernel backlog** (`acceptCount`, default 100); when the backlog is full, clients get **timeouts or connection refused**. Connection 9,000 most likely times out.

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

## Summary

- `maxThreads` = concurrent requests; `maxConnections` = held connections.
- Request 201: queued and slower, not rejected.
- Connections over `maxConnections`: into the kernel backlog; when full, timeout/refused.
- Size threads with Little's Law; the downstream is the real limit.

## Follow-up questions

- **Why do health checks fail when threads are exhausted?** Health checks need a thread too; consider a separate management port.
- **How should the load balancer be configured?** Bounded timeouts and retries, so it doesn't amplify load on an overloaded server.
- **Trap:** "200 threads means at most 200 users." One thread serves many requests in sequence, and idle connections take no thread.
