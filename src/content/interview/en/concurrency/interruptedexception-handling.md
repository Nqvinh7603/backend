---
title: "How should you handle InterruptedException correctly?"
level: mid
access: free
order: 130
subtopic: thread-basics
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
---

## Short answer

Interrupt is **cooperative cancellation**: one thread sets a flag, the other **decides for itself to stop**. When you catch `InterruptedException` the **flag has already been cleared**, so you must **rethrow** it or **restore the flag** and stop.

```mermaid
flowchart TD
  A["Another thread calls interrupt"] --> B["Interrupt flag set"]
  B --> C["Blocking method throws<br/>InterruptedException, clears flag"]
  C --> D{"Can you rethrow?"}
  D -->|"yes"| E["Declare throws"]
  D -->|"no"| F["interrupt again<br/>then stop work"]
```

**3 points to say:**

1. Interrupt is a **request to stop**, not a kill: the thread checks and stops on its own.
2. Catching `InterruptedException` means **the flag is cleared**: rethrow, or call **`Thread.currentThread().interrupt()`** and stop; **never swallow** it in an empty catch.
3. A compute loop that calls no blocking method must **check `isInterrupted()` itself**.

## 1. What does correct handling look like?

```java
public void run() {
    while (!Thread.currentThread().isInterrupted()) {
        try {
            Job job = queue.take();              // blocks, responds to interrupts
            process(job);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();  // restore the flag
            return;                              // stop cleanly
        }
    }
}
```

## 2. What responds to interrupts and what doesn't?

- **Blocking methods** (`sleep`, `wait`, `join`, `BlockingQueue.take`, `Future.get`): throw `InterruptedException` and **clear the flag**.
- **Computation loops** that call no blocking methods: must **check** `isInterrupted()` themselves.
- **Classic socket I/O**: doesn't respond to interrupts; use client timeouts or close the socket. With virtual threads, many I/O operations do respond.

## 3. What if the method can't throw checked exceptions?

For example `Runnable.run`: **restore the flag** so upper layers (executor, framework) know the thread was asked to stop. Wrapping in a `RuntimeException` is fine, but **still call `interrupt()` before throwing**.

## 4. Why does this matter?

`shutdownNow()`, `Future.cancel(true)` and **Spring's graceful shutdown** all rely on interrupts. A task that swallows interrupts makes **the application unable to stop**, waiting for a timeout and then getting killed.

## Follow-up questions

- **Should you use `Thread.stop()`?** No; it's been dropped, and stopping a thread midway corrupts state.
- **How do you cancel a task in an executor?** `Future.cancel(true)` or `shutdownNow()` sends an interrupt; the task must respond as above.
- **Trap:** "`catch (InterruptedException e) { log.warn(...) }` is enough." Logging and carrying on loses the cancellation request.
