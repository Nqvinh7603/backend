---
title: "What do Java 21 virtual threads help with, what don't they, and do you still need CompletableFuture?"
level: senior
access: pro
order: 170
tags: [virtual-thread, java-21, loom]
posts: [executorservice-va-virtual-thread, he-dieu-hanh-kernel-process-thread, completablefuture-va-lap-trinh-bat-dong-bo]
related: [thread-pool-sizing, completablefuture-vs-future, threadlocal-leak-context-propagation, process-vs-thread-java]
---

## Short answer

Virtual threads are JVM-managed threads, very cheap (hundreds of bytes to a few KB), scheduled M:N onto a few carrier threads (a ForkJoinPool sized to the core count). When one blocks on I/O, the JVM unmounts it so the carrier can run something else. They raise throughput for I/O-bound work while you keep writing readable blocking code; they don't make CPU-bound work faster and don't remove downstream limits like the DB connection pool.

## Deep dive

```java
try (var exec = Executors.newVirtualThreadPerTaskExecutor()) {
  var a = exec.submit(() -> userClient.get(id));
  var b = exec.submit(() -> orderClient.list(id));
  return new View(a.get(), b.get());
}
```

**What they help with**: thread-per-request scales to tens of thousands of concurrent requests without going reactive. Spring Boot 3.2+ (and Boot 4): `spring.threads.virtual.enabled=true`.

**Pitfalls**:
- **Pinning**: on Java 21–23, blocking inside `synchronized` or a native call holds the carrier; JDK 24 (JEP 491) fixed the `synchronized` case; pinning remains when native code calls back into Java and blocks, or when blocking in a class initializer. Detect it with the JFR event `jdk.VirtualThreadPinned` (the `jdk.tracePinnedThreads` flag was removed in 24).
- **Don't pool virtual threads**: create one per task. Limit concurrency with a `Semaphore`, not a pool size.
- **Pushing load downstream**: 10,000 virtual threads hitting a DB with 20 Hikari connections means 9,980 threads waiting for a connection and timing out.
- Large ThreadLocals multiplied by a huge thread count cost memory.
- CPU-bound work still belongs on a platform-thread pool sized to the cores.

**Do you still need CompletableFuture?** For I/O-heavy business code, usually not: virtual threads with blocking code perform about the same while being easier to read, with clearer stack traces and debugging. CF remains useful for non-blocking pipelines, composing APIs that already return CFs, or older Java versions. Structured concurrency (`StructuredTaskScope`, still a preview as of JDK 27, final in JDK 28) ties subtasks' lifetime to the block that created them: if one branch fails, the others are cancelled, with no orphaned background tasks as with CF.

## Tips & follow-ups

- Follow-up: "Versus WebFlux?" → both solve I/O concurrency; virtual threads keep imperative code, reactive still shines at backpressure and streaming.
- Senior signal: say you'd measure before and after, and check pinning with JFR during migration.
- **Common misconception:** virtual threads make each request faster. Per-request latency is unchanged; what grows is how many concurrent requests you can serve.
