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
---

## Short answer

`Thread.State` has **6 states**: `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING`, `TERMINATED`. **Only `start()` creates a new OS thread**; **calling `run()` directly is just a method call** on the current thread.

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

1. **6 states**, no separate "RUNNING": `RUNNABLE` covers running, ready to run, and waiting on socket I/O.
2. **`start()`** creates a new OS thread and calls `run()` on it; calling **`run()`** directly just runs on the current thread.
3. **`sleep` keeps the lock**, **`wait` releases it**; pass a `Runnable`/`Callable` to an **executor** instead of `extends Thread`.

## 1. What are the six states?

| State | When |
|---|---|
| `NEW` | after `new Thread(...)`, before `start()` |
| `RUNNABLE` | running **or** ready to run; also while waiting on socket I/O |
| `BLOCKED` | waiting to acquire a `synchronized` monitor |
| `WAITING` | `wait()`, `join()`, `LockSupport.park()` without a timeout |
| `TIMED_WAITING` | `sleep(ms)`, `wait(ms)`, `join(ms)` |
| `TERMINATED` | `run()` finished (normally or by exception) |

Java **doesn't separate** "running" from "ready": both are `RUNNABLE`. Calling `start()` twice throws `IllegalThreadStateException`.

## 2. How does `start()` differ from `run()`?

```java
Thread t = Thread.ofPlatform().name("worker").unstarted(() -> work());
t.run();     // runs work() on the current thread, no new thread
t.start();   // creates a new thread; work() runs on "worker"
t.join();    // the caller waits for t to finish
```

## 3. How does `sleep()` differ from `wait()`?

| Criterion | `sleep` | `wait` |
|---|---|---|
| Belongs to | static on `Thread` | `Object` |
| Must hold the monitor | No | Yes |
| Releases the lock while waiting | No | Yes |

## 4. How many ways can you create a thread? Which should you pick?

```java
new MyThread().start();                         // 1. extends Thread: rarely used
new Thread(() -> work()).start();               // 2. Runnable (lambda)
executor.submit(() -> compute());               // 3. Runnable/Callable via an ExecutorService
Thread.ofVirtual().start(() -> work());         // 4. virtual thread (Java 21+)
```


- **`Callable<V>`**: returns a result and can throw checked exceptions; `Runnable` can't.
- **Separating tasks from threads**: pools can be reused, testing is easier.
- **`extends Thread`**: ties the logic to the execution mechanism and uses up the single inheritance slot.
- **In production code**: almost always option 3 (a bounded pool with named threads) or option 4 for I/O-bound work.

## Follow-up questions

- **How do you run T1, T2, T3 in sequence?** Chained `join()`s, or a single-thread executor; to wait for all three, `invokeAll` or a `CountDownLatch`.
- **What is a daemon thread?** The JVM exits when all user threads finish; daemons stop abruptly without running `finally`. Use them for background work, never for writing data.
- **A thread dump with many threads `BLOCKED` on one lock?** A sign of lock contention.
- **Does `setPriority(10)` make a thread run first?** No guarantee: priority is only a hint, and HotSpot on Linux ignores it by default. Virtual threads always have priority 5.
- **Trap:** "A thread reading a socket is `WAITING`." It's `RUNNABLE`, because it sits in native I/O.
