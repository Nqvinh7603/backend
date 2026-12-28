---
title: "How should you handle InterruptedException correctly?"
level: mid
access: pro
order: 130
subtopic: thread-basics
tier: extended
tags: [interrupt, thread, cancellation]
posts: [thread-va-concurrency-co-ban]
related: [java-thread-lifecycle-states, executorservice-thread-pool-basics]
quiz:
  question: "A task catches `InterruptedException` around `Thread.sleep()`, but the method may not throw checked exceptions. What belongs in the catch?"
  options:
    - "Call `Thread.currentThread().interrupt()`, then exit the task"
    - "Leave it empty; the loop will see the interrupt flag later"
    - "Log at DEBUG and carry on with the loop as before"
    - "Call `Thread.interrupted()` to make sure the flag is set"
  answer: 0
  why: "By the time `InterruptedException` is thrown the interrupt flag is already cleared, so an empty catch loses the stop request. `Thread.interrupted()` also clears the flag, the opposite of what you need."
  wrong:
    - "The flag was cleared when the exception was thrown, so a later check in the loop sees `false`."
    - "Carrying on ignores the stop request: `shutdownNow()` or `cancel(true)` can no longer stop this task."
    - "`Thread.interrupted()` reads and clears the flag; it never sets it. Setting it takes `interrupt()`."
---

## Short answer

An interrupt is a request to stop, and the thread that receives it decides to stop itself. When `InterruptedException` is thrown the flag is already cleared, so rethrow it or set the flag again.

```mermaid
flowchart TD
  A["Another thread calls interrupt"] --> B["Interrupt flag set"]
  B --> C["Blocking method throws<br/>InterruptedException, clears flag"]
  C --> D{"Can you rethrow?"}
  D -->|"yes"| E["Declare throws"]
  D -->|"no"| F["interrupt again<br/>then stop work"]
```

**3 points to say:**

1. An interrupt does not kill a thread.
2. Never leave the catch empty.
3. Compute loops check the flag themselves.

## 1. Set the interrupt flag again in the catch

The application is shutting down, and the pool calls `shutdownNow()` while a worker is inside `Thread.sleep(1000)`. `sleep` stops waiting at once, clears the interrupt flag and throws `InterruptedException`.

If the method can declare `throws InterruptedException`, let the exception travel up. If it can't, as in `Runnable.run()`, do this:

```java
try { Thread.sleep(1000); }
catch (InterruptedException e) {
    Thread.currentThread().interrupt();   // set the flag again
    return;                               // then stop
}
```

With the flag set again, the calling code can still tell that a stop was requested.

## 2. Which code responds to an interrupt and which doesn't

- `sleep`, `wait`, `join` and `BlockingQueue.take` throw `InterruptedException` at once.
- A pure compute loop doesn't stop by itself; check `Thread.currentThread().isInterrupted()` on each pass.
- Reading a `java.net.Socket` on a platform thread doesn't respond; close the socket or set a read timeout.

## 3. Swallowing the interrupt defeats `shutdownNow()`

`shutdownNow()` and `Future.cancel(true)` only send an interrupt; neither can force a task to stop. If the task catches the exception and carries on, the pool thread stays alive and the JVM doesn't exit. On Kubernetes the pod waits out the default 30 seconds and is then killed, cutting off whatever was in progress.

## Follow-up questions

- **How does `Thread.interrupted()` differ from `isInterrupted()`?** `interrupted()` reads and clears the flag; `isInterrupted()` only reads.
- **You want to report the failure but can't throw a checked exception?** Set the flag again first, then wrap it in a runtime exception.
- **Trap:** Leaving the catch empty and relying on an outer `while (!isInterrupted())`. The flag has been cleared, so that condition stays true and the loop keeps running.
