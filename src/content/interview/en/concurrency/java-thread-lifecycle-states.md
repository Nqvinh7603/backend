---
title: "What states can a Java thread be in? How does start() differ from run()?"
level: junior
access: free
order: 120
subtopic: thread-basics
tags: [thread, lifecycle]
posts: [thread-va-concurrency-co-ban]
related: [process-vs-thread-java, synchronized-how-it-works, interruptedexception-handling]
quiz:
  question: "You call `t.run()` instead of `t.start()` on a freshly created `Thread`. What happens?"
  options:
    - "The code runs synchronously on the current thread; no new thread"
    - "Exactly the same as `start()`, just an older way to call it"
    - "It throws `IllegalThreadStateException` because the thread is not started"
    - "It creates a new OS thread but skips the `NEW` state"
  answer: 0
  why: "Only `start()` creates an OS thread and calls `run()` on it; calling `run()` directly is a plain method call. `IllegalThreadStateException` is what you get from calling `start()` twice."
  wrong:
    - "`run()` is not an older API: it is the body that `start()` invokes on the new thread. Called directly, no thread is created."
    - "`run()` is an ordinary method you can call at any time. That exception is thrown by a second `start()`."
    - "`run()` creates no OS thread. The `Thread` object stays in `NEW` because it was never started."
---

## Short answer

A thread has **6 states**: `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING`, `TERMINATED`. **Only `start()` creates a new thread**; calling **`run()` directly** is just a normal method call.

```mermaid
flowchart TD
  N["NEW"] -->|"start"| R["RUNNABLE"]
  R -->|"waits for synchronized monitor"| B["BLOCKED"]
  B -->|"gets the monitor"| R
  R -->|"wait, join, park"| W["WAITING"]
  R -->|"sleep, timed wait"| TW["TIMED_WAITING"]
  R -->|"run ends"| T["TERMINATED"]
```

**3 points to say:**

1. There's no separate "RUNNING" state.
2. `sleep` keeps the lock, `wait` releases it.
3. Hand work to an executor.

## 1. What are the six states?

Like an employee: just hired (`NEW`), working or ready to work (`RUNNABLE`), waiting at a locked meeting-room door (`BLOCKED`), waiting for the boss to call (`WAITING`), waiting with a deadline (`TIMED_WAITING`), left the company (`TERMINATED`).

## 2. How does `start()` differ from `run()`?

```java
Thread t = new Thread(() -> System.out.println(Thread.currentThread().getName()));
t.run();     // prints "main": runs on the current thread
t.start();   // prints "Thread-0": a new thread
t.start();   // IllegalThreadStateException: never start twice
```

## 3. `sleep()` vs `wait()`?

| | `sleep` | `wait` |
|---|---|---|
| Holds the lock | yes | releases it |
| Called where | anywhere | inside `synchronized` |
| Wakes up | time's up | `notify` or time's up |

## Follow-up questions

- **How many ways to create a thread?** `extends Thread`, `Runnable`, `Callable`; in practice give a `Runnable` to an executor.
- **What state is a thread waiting on socket I/O in?** `RUNNABLE`, because the JVM doesn't distinguish waiting on I/O.
- **Trap:** "`run()` also runs in parallel." It runs only on the calling thread.
