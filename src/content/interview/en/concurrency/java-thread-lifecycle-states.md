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

A thread has six states, from `NEW` to `TERMINATED`. Only `start()` creates a new thread. Call `run()` directly and the code runs right there on the calling thread.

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

## 1. Reading thread states in a thread dump

The app hangs, you run `jstack <pid>`, and every thread comes with a `java.lang.Thread.State` line. Look it up here:

| State | What the thread is doing |
|---|---|
| `NEW` | created, `start()` not called yet |
| `RUNNABLE` | running, or waiting for a CPU |
| `BLOCKED` | waiting to enter a `synchronized` block |
| `WAITING` | waiting with no limit: `wait()`, `join()` |
| `TIMED_WAITING` | waiting with a limit: `sleep(1000)` |
| `TERMINATED` | `run()` has finished |

If many threads are `BLOCKED` on one lock, go and find the thread that holds it.

## 2. `start()` creates a new thread, `run()` doesn't

```java
Thread t = new Thread(() -> System.out.println(Thread.currentThread().getName()));
t.run();     // prints "main": runs on the current thread
t.start();   // prints "Thread-0": a new thread
t.start();   // IllegalThreadStateException: never start twice
```

`t.run()` is an ordinary method call, and `t` is still `NEW` when it returns. That's why the `start()` right after it is legal.

## 3. `sleep()` keeps the lock, `wait()` releases it

Call `Thread.sleep(1000)` inside a `synchronized` block and nobody else gets in for that whole second, because `sleep` doesn't release the lock. `lock.wait()` releases it first, then waits for a `notify` or a timeout. In return, you may only call `wait` while holding that same object's lock. To wait for a condition another thread will create, use `wait`.

## Follow-up questions

- **How many ways to create a thread?** Extend `Thread`, or pass a `Runnable` to one. At work you mostly hand a `Runnable` or `Callable` to an executor.
- **What state is a thread waiting on socket I/O in?** A platform thread shows `RUNNABLE`, because the JVM can't tell it is waiting inside an OS call.
- **Trap:** Type `run()` by mistake and the code still works and gives the right result, only one task after another. No error tells you.
