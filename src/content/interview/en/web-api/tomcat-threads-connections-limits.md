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

**`maxThreads` (200)** is how many requests are **handled at once**, **`maxConnections` (8,192)** how many **connections are kept**. Request 201 **waits for a thread**; extra connections go to the OS queue.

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

## 1. What path does a connection take?

Like a café: there are seats (connections) and baristas (threads). A customer sitting without ordering doesn't need a barista.

```text
client → OS queue (acceptCount=100)
       → open connections (maxConnections=8192)
       → worker threads (maxThreads=200), the rest wait
```

## 2. How do connections and threads differ?

| | Connection | Request being handled |
|---|---|---|
| Costs | One socket | One thread |
| Limit | `maxConnections` | `maxThreads` |
| Idle keep-alive | Still counted | Uses no thread |

## 3. Does raising `maxThreads` help?

Only if threads mostly **wait on I/O** and **what's behind can cope**. With a 20-connection DB pool, 1,000 threads just wait. Estimate with **Little's Law**: 1,000 requests/second × 100 ms ≈ **100 threads**.

## Follow-up questions

- **What about virtual threads?** The 200-thread cap goes away, the bottleneck moves to the DB pool; use a semaphore.
- **Why do health checks fail when threads are full?** Health checks need a thread too; use a separate management port.
- **Trap:** "200 threads means at most 200 users." One thread serves many requests one after another.
