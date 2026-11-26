---
title: "How should you handle InterruptedException correctly?"
level: mid
access: free
order: 100
tags: [interrupt, thread, cancellation]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics]
---

## Short answer

Interruption is cooperative cancellation: one thread sets a flag, the other decides to stop. When you catch `InterruptedException` the interrupt flag has already been cleared, so either rethrow it, or restore the flag with `Thread.currentThread().interrupt()` and stop what you're doing. Never swallow it in an empty catch.

## Deep dive

```java
public void run() {
  while (!Thread.currentThread().isInterrupted()) {
    try {
      Job job = queue.take();         // blocks, responds to interrupt
      process(job);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt(); // restore the flag
      return;                             // exit cleanly
    }
  }
}
```

- Blocking methods such as `sleep`, `wait`, `join`, `BlockingQueue.take`, `Future.get` throw `InterruptedException` and clear the flag.
- A compute loop that never calls a blocking method must check `isInterrupted()` itself.
- Classic socket I/O doesn't respond to interrupts; use client timeouts or close the socket. With virtual threads many I/O operations do respond to interrupts.
- If a method can't throw checked exceptions (e.g. `Runnable.run`), restore the flag so upper layers (executor, framework) know a stop was requested.

Why it matters: `shutdownNow()`, `Future.cancel(true)` and Spring's graceful shutdown all rely on interruption. A task that swallows interrupts keeps the app from shutting down until it hits a timeout and gets killed.

## Tips & follow-ups

- Follow-up: "Should you use `Thread.stop()`?" → no; it's removed, and stopping a thread mid-operation corrupts state.
- Wrapping it in a `RuntimeException` is fine, but call `interrupt()` before throwing.
- **Common misconception:** `catch (InterruptedException e) { log.warn(...) }` is enough. Logging and carrying on loses the cancellation request.
