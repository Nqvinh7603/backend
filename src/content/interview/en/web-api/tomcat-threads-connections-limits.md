---
title: "Tomcat has 200 threads by default: what happens to request 201 and connection 9,000?"
level: senior
access: max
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
  wrong:
    - "Tomcat does not answer `503` when threads run out. The request waits, and the client just sees it slower."
    - "`maxThreads` is a hard cap on the pool. Tomcat creates no thread beyond that number."
    - "A connection that was accepted stays open. A lack of threads does not make Tomcat reset it."
---

## Short answer

`maxThreads` (200) is how many requests are processed at once, `maxConnections` (8,192) is how many connections Tomcat keeps. Request 201 waits for a free thread. Extra connections sit in the OS queue, and once that is full, clients time out or get refused.

```mermaid
flowchart TD
  C["client"] --> Q["kernel backlog<br/>acceptCount 100"]
  Q --> A["Acceptor + Poller<br/>maxConnections 8192"]
  A --> E["Executor<br/>maxThreads 200"]
  Q -->|"backlog full"| X["timeout or refused"]
  E -->|"all threads busy"| W["request waits"]
```

**3 points to say:**

1. Request 201 waits; it isn't rejected.
2. Idle connections don't use threads.
3. The real limit is usually the DB pool.

## 1. Connection 9,000 is past both `maxConnections` and `acceptCount`

```text
client → OS queue (acceptCount=100)
       → open connections (maxConnections=8192)
       → worker threads (maxThreads=200), the rest wait
```

Suppose 9,000 clients hold connections at the same time. Tomcat accepts the first 8,192 and about 100 more sit in the kernel queue. Connection 9,000 has nowhere to go, so the client gets a connect timeout or a refusal, depending on the operating system.

Request 201 already has a connection and only lacks a thread. It stands in the executor's queue and the client sees higher latency.

## 2. An idle keep-alive connection uses no thread

Each connection costs one socket and always counts toward `maxConnections`, even when it sends nothing. A thread is assigned only when a request arrives, and it returns to the pool once the response is sent.

That is how 200 threads can serve thousands of connections. The `Poller` thread watches the idle ones and calls a worker only when data arrives.

## 3. Work out `maxThreads` with Little's Law before raising it

A service takes 1,000 requests a second at 100 ms each, so on average 1,000 × 0.1 = 100 requests are in progress. 200 threads are enough.

Raising `maxThreads` only helps when threads mostly wait on I/O and the systems behind can take more. With 20 connections in the DB pool, 1,000 threads can still run only 20 SQL statements at once.

## Follow-up questions

- **What if you turn on virtual threads?** The 200-thread cap goes away and requests pile up at the DB pool, so you need a semaphore to hold some back.
- **Why do health checks fail when threads are full?** A health check needs a thread too. Move it to a separate management port.
- **Trap:** Concluding that 200 threads can serve only 200 users is wrong. One thread handles request after request.
