---
title: "What states can a Java thread be in? How does start() differ from run()?"
level: junior
access: free
order: 20
tags: [thread, lifecycle]
posts: [thread-va-concurrency-co-ban]
related: [process-vs-thread-java, synchronized-how-it-works, interruptedexception-handling]
---

## Short answer

`Thread.State` has **6 states**: `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING`, `TERMINATED`. **`start()` creates a new OS thread** and calls `run()` on it; **calling `run()` directly is just a normal method call** on the current thread. Pass a `Runnable`/`Callable` to an executor instead of `extends Thread`.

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

## 4. `Runnable`, `Callable` or `extends Thread`?

- **`Callable<V>`**: returns a result and can throw checked exceptions; `Runnable` can't.
- **Separating tasks from threads**: pools can be reused, testing is easier.
- **`extends Thread`**: ties the logic to the execution mechanism.

## Summary

- 6 states; there is no separate "RUNNING".
- `start()` creates a thread; `run()` is just a method call.
- `sleep` keeps the lock; `wait` releases it.
- Hand tasks to an executor; don't `extends Thread`.

## Follow-up questions

- **How do you run T1, T2, T3 in sequence?** Chained `join()`s, or a single-thread executor; to wait for all three, `invokeAll` or a `CountDownLatch`.
- **What is a daemon thread?** The JVM exits when all user threads finish; daemons stop abruptly without running `finally`. Use them for background work, never for writing data.
- **A thread dump with many threads `BLOCKED` on one lock?** A sign of lock contention.
- **Trap:** "A thread reading a socket is `WAITING`." It's `RUNNABLE`, because it sits in native I/O.
