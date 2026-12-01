---
title: "What do Java 21 virtual threads help with, what don't they, and do you still need CompletableFuture?"
level: senior
access: pro
order: 440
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
---

## Short answer

A virtual thread is a **cheap thread managed by the JVM**, running **M:N** on a few carrier threads: when it hits blocking I/O it **unmounts from the carrier** so the carrier can run other work. It raises **how many I/O-waiting requests you serve at once**; it does **not** cut latency, speed up CPU work, or enlarge the DB connection pool.

```mermaid
flowchart TD
  V["Thousands of virtual threads"] -->|"mount"| C["A few carrier threads<br/>about core count"]
  C -->|"hits blocking I/O"| U["Unmount, free carrier"]
  U -->|"I/O done"| C
  C --> D["Still compete for DB pool<br/>cap with Semaphore"]
```

**3 points to say:**

1. Raises **throughput for I/O-bound work** while keeping readable blocking code; it does **not** help CPU-heavy work or a single request's latency.
2. **Never pool virtual threads**: create one per task and cap the layer below with a **`Semaphore`**; pinning by `synchronized` was fixed in **JDK 24 (JEP 491)**, so use Java 25 LTS.
3. **CompletableFuture** is still needed only for non-blocking pipelines, APIs that already return a CF, or older Java.

## 1. What is a virtual thread?

- **Cheap**: a few hundred bytes to a few KB each; you can create hundreds of thousands.
- **M:N**: many virtual threads run on a few **carrier threads** (a `ForkJoinPool` sized to the core count).
- **Unmount**: while waiting on I/O, the virtual thread leaves its carrier; the carrier runs another virtual thread.

```java
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
    var user   = exec.submit(() -> userClient.get(id));
    var orders = exec.submit(() -> orderClient.list(id));
    return new View(user.get(), orders.get());   // blocking code that still scales
}
```

Spring Boot 3.2+ (Boot 4 too): `spring.threads.virtual.enabled=true`.

## 2. What do they help with, and what not?

| Situation | Helps? | Why |
|---|---|---|
| Tens of thousands of requests waiting on HTTP/DB | Yes | A waiting thread doesn't hold a carrier |
| Latency of a single request | No | The request still waits on I/O as before |
| CPU-heavy work (compression, crypto, computation) | No | You still only have as many cores |
| DB calls with a 20-connection pool | No | 10,000 threads still fight over 20 connections |

## 3. What are the traps when switching?

- **Pinning** (holding the carrier): on Java 21–23, blocking inside `synchronized` pins the carrier. **JDK 24 (JEP 491)** fixed this, so Java 25 LTS is the version to use.
- **Don't pool virtual threads**: create one per task. Limit concurrency with a `Semaphore`, not with a pool size.
- **Pushing load onto dependencies**: threads are cheap but the DB is not; you still need limits on the layer below.
- **Large ThreadLocals** multiplied by a huge number of threads eat memory.

```java
Semaphore db = new Semaphore(20);       // matches the Hikari pool size
db.acquire();
try { repo.save(order); } finally { db.release(); }
```

## 4. Do you still need CompletableFuture?

For business code that calls I/O, **usually not**: virtual threads plus blocking code give similar performance with clearer stack traces and debugging. CompletableFuture still fits when you need a non-blocking pipeline, when an existing API already returns `CompletableFuture`, or when you still run an old Java.

## Follow-up questions

- **Compared with WebFlux?** Both solve I/O concurrency; virtual threads keep imperative code, reactive is still strong at backpressure and streaming.
- **How do you migrate safely?** Measure before and after, turn on JFR to catch pinning, and check the limits of the DB pool and HTTP clients.
- **Where does CPU-heavy work go?** A platform thread pool sized to the core count.
- **Trap:** "Virtual threads make each request faster." Per-request latency doesn't change; what grows is the number of concurrent requests.

::::deep[Remaining pinning, detection tools and structured concurrency]
- **Pinning still happens after JEP 491** when native code calls back into Java and then blocks, or when blocking inside a class initializer.
- **Detection**: the JFR event `jdk.VirtualThreadPinned`. The `jdk.tracePinnedThreads` flag was removed in JDK 24.
- **Structured concurrency** (`StructuredTaskScope`): still a preview up to JDK 27, final in JDK 28. It ties the lifetime of child tasks to the block of code that created them: if one branch fails, the others are cancelled, with no tasks leaking in the background as with CompletableFuture.
::::
