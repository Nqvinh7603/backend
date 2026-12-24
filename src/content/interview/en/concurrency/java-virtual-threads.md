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

A virtual thread is **a cheap thread managed by the JVM**: on blocking I/O it **gives its real thread back** for other work. It raises **how many I/O-waiting requests run at once**; it does **not** make each request faster.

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

## 1. What is a virtual thread?

Like a restaurant: a platform thread is one waiter per table, standing idle while guests read the menu; a virtual thread is a waiter who serves other tables meanwhile.

```java
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
    exec.submit(() -> callDatabase());   // a new virtual thread per task
}
```

## 2. What does it help with, and what not?

| Work | Benefit? |
|---|---|
| Many requests waiting on DB, APIs | yes, more served at once |
| A single request | not faster |
| CPU-heavy computation | no |
| DB connection pool | size unchanged |

## 3. Traps when switching?

- A 10-connection DB pool still allows only 10 queries at once; the rest wait.
- Large `ThreadLocal`s multiply across thousands of threads.
- `synchronized` pinning the carrier was fixed in JDK 24; use Java 25 LTS.

## Follow-up questions

- **Enabling it in Spring Boot?** `spring.threads.virtual.enabled=true`.
- **Still need `CompletableFuture`?** Less; mainly for non-blocking pipelines or APIs that already return a CF.
- **Trap:** "Virtual threads make requests faster." They serve more requests at once; they don't cut the DB wait.
