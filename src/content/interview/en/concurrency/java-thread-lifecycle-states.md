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

`Thread.State` has six values: `NEW`, `RUNNABLE`, `BLOCKED`, `WAITING`, `TIMED_WAITING`, `TERMINATED`. `start()` creates a new OS thread and calls `run()` on it; calling `run()` directly is just a normal method call on the current thread. Prefer passing a `Runnable`/`Callable` to an executor over `extends Thread`.

## Deep dive

- `NEW`: created with `new Thread(...)` but not started. Calling `start()` twice throws `IllegalThreadStateException`.
- `RUNNABLE`: running or ready to run; Java doesn't separate "running" from "ready". A thread blocked reading a socket also shows as `RUNNABLE`.
- `BLOCKED`: waiting to acquire a `synchronized` monitor.
- `WAITING`: `wait()`, `join()`, `LockSupport.park()` without a timeout.
- `TIMED_WAITING`: `sleep(ms)`, `wait(ms)`, `join(ms)`.
- `TERMINATED`: `run()` has finished (normally or with an exception).

**`sleep()` vs `wait()`**: `sleep` is a static method on `Thread` and keeps any locks; `wait` is on `Object`, must be called while holding the monitor, and releases it while waiting.

**`Runnable` vs `Callable`**: `Callable<V>` returns a result and can throw checked exceptions. Separating the task from the thread lets you reuse pools and makes testing easier; `extends Thread` couples business logic to the execution mechanism.

**Daemon threads**: the JVM exits once all user (non-daemon) threads are done; daemon threads are killed abruptly without running `finally`. Use them for background housekeeping, never for writing data.

```java
Thread t = Thread.ofPlatform().name("worker").start(() -> work());
t.join(); // main waits for t
```

## Tips & follow-ups

- Follow-up: "How do you run T1, T2, T3 in order?" → chain `join()` calls, or just a single-thread executor; to wait for all three use `invokeAll` or a `CountDownLatch`.
- In a thread dump, many threads `BLOCKED` on the same lock indicate lock contention.
- **Common misconception:** a thread reading a socket is `WAITING`. It's actually `RUNNABLE` because it's inside native I/O.
