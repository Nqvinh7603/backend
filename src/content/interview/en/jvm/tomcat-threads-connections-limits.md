---
title: "Tomcat has 200 threads by default: what happens to request 201 and connection 9,000?"
level: senior
access: pro
order: 110
tags: [tomcat, thread-pool, connections, virtual-threads]
posts: [io-model-epoll-va-file-descriptor]
related: [io-models-blocking-epoll-virtual-threads, file-descriptor-too-many-open-files, java-high-cpu-hang-troubleshooting]
---

## Short answer

Tomcat's NIO connector separates two limits: `maxThreads` (default 200) is how many requests are processed concurrently, while `maxConnections` (default 8,192) is how many TCP connections it holds, watched by a poller using epoll. Request 201 isn't rejected: the connection is accepted and the request waits in the executor's queue for a free thread, so latency grows. From connection 8,193 on, Tomcat stops calling `accept` and new connections sit in the kernel backlog (`acceptCount`, default 100, capped by `somaxconn`); once the backlog fills, clients get timeouts or connection refused. So connection 9,000 most likely times out while connecting.

## Deep dive

```text
client ──► kernel accept queue (acceptCount=100)
        ──► Acceptor: up to maxConnections=8192 open sockets
        ──► Poller (epoll): which sockets have data
        ──► Executor: maxThreads=200 process requests, the rest queue
```

In Spring Boot, set `server.tomcat.threads.max`, `server.tomcat.max-connections`, `server.tomcat.accept-count`. With keep-alive, many idle connections cost only fds and memory, not threads; that's NIO's win over thread-per-connection.

### How to tune
- Raising `maxThreads` only helps when threads mostly wait on I/O and downstreams can take it; with a 20-connection DB pool, 1,000 threads just wait in `getConnection`.
- Use Little's Law: concurrency = throughput × latency. 1,000 req/s × 100 ms ≈ 100 busy threads.
- Put timeouts on downstream calls so threads aren't held forever; monitor `tomcat.threads.busy` and queue length.

### With virtual threads
Spring Boot 3.2+ with `spring.threads.virtual.enabled=true` runs each Tomcat request on a virtual thread, so the 200-thread limit stops being the bottleneck. The bottleneck moves to real resources: connection pools, downstream rate limits, CPU. Use semaphores or bulkheads so you don't flatten the DB.

## Tips & follow-ups

- Bonus points: clearly separate "connections" (fds, epoll) from "requests in progress" (threads).
- Follow-up: "Why do health checks fail when threads are exhausted?" → they need a thread too; consider a separate management port.
- Load balancers should have timeouts and bounded retries, so they don't amplify load on an already overloaded server.
- **Common misconception:** "200 threads means at most 200 users". A thread serves many requests in sequence, and idle connections don't hold threads.
