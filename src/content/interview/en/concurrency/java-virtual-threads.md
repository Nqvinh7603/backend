---
title: "What do Java 21 virtual threads help with, what don't they, and do you still need CompletableFuture?"
level: senior
access: pro_only
order: 460
subtopic: async-virtual-threads
tags: [virtual-thread, java-21, loom]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [thread-pool-sizing, completablefuture-vs-future, threadlocal-leak-context-propagation, process-vs-thread-java]
quiz:
  question: "You move a service to virtual threads. Requests mostly wait on the DB, and the Hikari pool has 10 connections. What is true?"
  options:
    - "Each request gets lower latency because virtual threads run code faster"
    - "More requests can wait at once, but the DB still runs only 10 queries"
    - "Virtual threads should go into a fixed pool so they can be reused"
    - "Hikari grows its connections to match the number of virtual threads"
  answer: 1
  why: "Virtual threads raise how many I/O-waiting tasks run at once; they do not make a single request faster or change the DB pool size. They are cheap, so create one per task instead of pooling."
  wrong:
    - "Virtual threads run the same code on the same CPUs at the same speed. They are only cheaper while waiting."
    - "Pools exist to reuse expensive things, and virtual threads are cheap: create one per task. To limit, use a `Semaphore`."
    - "Hikari stops at `maximumPoolSize`. Extra threads wait for a connection and time out if it takes too long."
---

## Short answer

A virtual thread is a cheap thread managed by the JVM. On blocking I/O it hands its real thread to other work. More requests can wait at the same time, but no single request gets faster.

```mermaid
flowchart TD
  V["Thousands of virtual threads"] -->|"mount"| C["A few carrier threads<br/>about core count"]
  C -->|"hits blocking I/O"| U["Unmount, free carrier"]
  U -->|"I/O done"| C
  C --> D["Still compete for DB pool<br/>cap with Semaphore"]
```

**3 points to say:**

1. Don't pool virtual threads.
2. Limit resources with a `Semaphore`.
3. CPU-heavy work is not faster.

## 1. How virtual threads help with waiting on I/O

Tomcat allows 200 threads by default. If every request waits one second for a partner API, the server handles just 200 requests per second while the CPU sits almost idle. A virtual thread gives its real thread (the carrier) back while it waits, so a few carriers can serve thousands of waiting requests.

```java
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
    exec.submit(() -> callDatabase());   // a new virtual thread per task
}
```

They are so cheap to create that each task gets its own and throws it away afterwards.

## 2. The DB pool and CPU are still the limit

After the switch, the bottleneck moves down to the DB. With 10 connections in Hikari only 10 queries run at once; the 11th request waits, and times out if it waits too long. The old 200 threads were quietly limiting load for you. Now you have to put a `Semaphore` in front of any API or resource that has a limit.

CPU-heavy work such as resizing images gains nothing, since the number of cores is the same.

## 3. Check `ThreadLocal` and `synchronized` before enabling

A `ThreadLocal` holding a large object is multiplied across thousands of threads. On Java 21, waiting on I/O inside a `synchronized` block also pins the carrier. JDK 24 fixed that, so run on Java 25 LTS.

## Follow-up questions

- **Enabling it in Spring Boot?** `spring.threads.virtual.enabled=true`.
- **Still need `CompletableFuture`?** Less often. Plain blocking calls are easier to read; keep it for combining several results or when a library already returns one.
- **Trap:** Promising lower latency. A 50 ms query still takes 50 ms; only the number of requests waiting at once goes up.
