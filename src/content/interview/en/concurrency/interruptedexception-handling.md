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

An interrupt is **a polite request to stop**: one thread sets a flag, the other **decides to stop itself**. Catching `InterruptedException` means **the flag is already cleared**, so you must **rethrow** or **set the flag again**.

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

## 1. What does correct handling look like?

Like a manager knocking to say "time to go": you pack up and leave yourself, nobody drags you out. But if you hear it and forget, nobody reminds you.

```java
try { Thread.sleep(1000); }
catch (InterruptedException e) {
    Thread.currentThread().interrupt();   // set the flag again
    return;                               // then stop
}
```

## 2. Who responds to an interrupt?

- `sleep`, `wait`, `join`, `BlockingQueue.take`: throw `InterruptedException` at once.
- Pure compute loops: don't stop by themselves; check `Thread.currentThread().isInterrupted()`.
- Old socket I/O: usually ignores it; close the socket or set a timeout.

## 3. Why does it matter?

A pool's `shutdownNow()` and cancelling a `Future` both rely on interrupts. Swallow the flag and tasks don't stop, so the app shuts down slowly or hangs.

## Follow-up questions

- **`Thread.interrupted()` vs `isInterrupted()`?** `interrupted()` reads and **clears** the flag; `isInterrupted()` only reads.
- **The method can't throw checked exceptions?** Set the flag again and return, or wrap in a runtime exception.
- **Trap:** "An empty catch is fine." The flag is already cleared, so the stop request is lost.
