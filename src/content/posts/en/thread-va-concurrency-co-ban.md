---
title: "Threads in Java: creating threads, the lifecycle and interruption"
description: "What a thread is and how it differs from a process, concurrency vs parallelism, Thread/Runnable/Callable, start vs run, the six states you see in a thread dump, stopping a thread with interruption, and how to review AI-written multithreaded code."
date: 2026-11-17
area: concurrency
level: junior
access: pro
kind: concept
series: backend-fundamentals
tags: [thread-lifecycle, runnable, callable, start-vs-run, interrupt]
---

> **Threads and concurrency in Java** series: **1. Creating threads and the lifecycle** · [2. Race conditions, volatile, deadlocks](/en/posts/race-condition-volatile-deadlock) · [3. ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread) · [4. CompletableFuture](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
```mermaid
flowchart LR
  T["Task: Runnable, Callable"] --> E["Executor picks a thread"]
  E --> S["start: NEW to RUNNABLE"]
  S --> W["Waiting: BLOCKED, WAITING"]
  W --> X["interrupt: the task stops itself"]
```

- A **thread** is a line of execution inside a process: shared heap, own stack; the OS schedules each thread onto a CPU.
- Write tasks as `Runnable`/`Callable` and let an executor pick the thread; only `start()` creates a new thread, and only once.
- 6 states, no RUNNING; a thread waiting on a socket still reports `RUNNABLE`.
- There's no safe way to kill a thread: `interrupt()` only sets a flag, and the task must check it and stop itself.
- Catching `InterruptedException` and only logging it **swallows the stop request**: rethrow or restore the flag.

**Read on if:** you read thread dumps without being sure what `RUNNABLE` means, or your service shuts down slowly during deploys.
:::

::::sheet
### Processes and threads
A **process** is a running program with its own memory. A **thread** is a path of execution inside a process: threads share the heap, each has its own stack.

| | Process | Thread |
| --- | --- | --- |
| Memory | Private, isolated | Shared heap, own stack |
| Creation cost | High | ~1 MB stack + OS thread |
| Communication | IPC: socket, pipe | Shared heap objects |

### Concurrency and when threads help
**Concurrency**: many tasks in progress at once (structure). **Parallelism**: truly running at the same instant on several cores. 2 cores, 200 requests: parallelism is at most 2.

- I/O bound (DB, HTTP): threads mostly wait, more threads help
- CPU bound: beyond the core count, only more context switches
- Responsiveness: move slow work like sending email elsewhere

### Runnable, Callable and start
Write tasks as `Runnable` (no result) or `Callable` (result via a **Future**) and let an executor pick the thread. Only **start()** creates a new thread.

```java
Thread t = new Thread(task, "worker-1");
t.run();   // runs on main, no new thread
t.start(); // JVM creates a thread, calls run()
t.join();
t.start(); // IllegalThreadStateException
```

### The six thread states
`getState()` returns one of 6 values. There is no RUNNING: running or waiting for a CPU are both **RUNNABLE**; **BLOCKED** is only for `synchronized`.

```mermaid
flowchart TD
  N["NEW"] -->|start| R["RUNNABLE"]
  R -->|"synchronized held"| B["BLOCKED"]
  R -->|"wait, join, park"| W["WAITING"]
  R -->|"sleep, join(ms)"| T["TIMED_WAITING"]
  B --> R
  W --> R
  T --> R
  R -->|"run ends"| X["TERMINATED"]
```

### Stopping a thread with interrupt
There is no safe way to kill a thread. `interrupt()` only sets a **flag**; the other thread checks it and stops itself. Blocking methods throw **InterruptedException** and clear the flag.

- Option 1: declare `throws InterruptedException`
- Option 2: call `Thread.currentThread().interrupt()`, then exit
- Classic socket I/O ignores it: close the socket, set timeouts
- `sleep` keeps locks, `wait` releases the monitor

### Remember
- Threads share the heap; each has its own stack.
- A thread blocked on I/O still shows `RUNNABLE` in thread dumps.
- A thread waiting on `ReentrantLock` shows `WAITING`, not `BLOCKED`.
- In production always call `Future.get()` with a timeout.
### Interview points
- `start()` vs `run()`? → `start` creates a thread; `run` is a plain call.
- How many thread states? → Six, and no separate RUNNING state.
- Handling `InterruptedException`? → Rethrow it, or restore the interrupt flag.
### Common mistakes
- Catching `InterruptedException` and only logging: `shutdownNow()` can't stop the task.
- Assuming `getState()` right after `start()` is always `RUNNABLE`.
- Using `Thread.sleep` to synchronize instead of `CountDownLatch` or `join()`.
::::

## 1. The problem

A rolling deploy gives a pod 30 seconds to stop. A worker catches `InterruptedException`, logs it and keeps going, so `shutdownNow()` can't stop it. After 30 seconds Kubernetes kills the process: **40 half-done jobs** run again, and some emails go out twice.

## 2. Key idea

A process is a kitchen; threads are cooks sharing the pantry (heap), each with their own cutting board (stack). Nobody snatches the knife from a cook's hand: there's only a "take a break" call, and each cook picks when to stop. Snatching it mid-cut leaves shared data half-done; that's why `Thread.stop()` was removed.

| State | Meaning |
| --- | --- |
| `NEW` | object created, not `start()`ed |
| `RUNNABLE` | running **or** ready; also while blocked on a socket |
| `BLOCKED` | waiting to enter a held `synchronized` |
| `WAITING` / `TIMED_WAITING` | `join()`, `wait()`, `LockSupport.park` (incl. `ReentrantLock`), `sleep` |
| `TERMINATED` | `run()` finished |

### 2.1 How to run and how to wait

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `new Thread(...)` | demos, one background thread for the app's lifetime | a thread per request |
| `ExecutorService`, framework pools | most backend code | you haven't thought about shutdown |
| Virtual threads | many I/O-bound tasks | heavy computation |
| `Thread.sleep` "to be safe" | demos | tests and real code: `join()`, `CountDownLatch`, `Future.get(timeout)` |
| `interrupt()` | tasks that honor the interrupt flag | tasks blocked on a classic socket: set timeouts, close the socket |

### 2.2 Common traps

- `run()` runs **on the current thread**: results are right, only parallelism is lost. The sign: the thread name prints `main`.
- `getState()` right after `start()` isn't guaranteed to be `RUNNABLE`: the new thread may already be in `sleep()` or done.
- `sleep` doesn't release held locks; `wait()` does.
- `Future.get()` without a timeout hangs forever if the task hangs.

## 3. In Java

```java
Runnable task = () -> System.out.println("on " + Thread.currentThread().getName());
Thread t = new Thread(task, "worker-1");
t.run();    // "on main": no new thread
t.start();  // "on worker-1"; a second start() throws IllegalThreadStateException

public void run() {                                  // a correct worker loop
    while (!Thread.currentThread().isInterrupted()) {
        try {
            String job = queue.poll(1, TimeUnit.SECONDS);
            if (job != null) process(job);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();      // poll cleared the flag: restore it
            return;                                  // then actually stop
        }
    }
}
// shutdownNow() -> awaitTermination(2s) returns true
```

Other languages: Go can't stop a goroutine from outside, so pass a `context.Context` and check `ctx.Done()`; C# uses `CancellationToken`; Node.js uses `AbortController`.

::::deep[Process, thread, concurrency, parallelism]
| | Process | Thread |
| --- | --- | --- |
| Memory | its own | shared heap, own stack |
| Creation cost | large | smaller, still ~1 MB of stack + one OS thread |
| Communication | IPC: sockets, pipes, files | reading/writing shared heap objects |

**Concurrency** is several tasks making progress interleaved; **parallelism** is several tasks running at once on several cores. More threads help with I/O waits; for computation, more than the core count is useless. In one JVM, each HTTP request is handled by a Tomcat thread.
::::

## 4. Working with AI

**Give the AI:** shutdown tests for workers, summarizing a 500-thread dump into groups by state and stack.

**Check in AI-written code:**

- [ ] No `new Thread(...)` on the request path.
- [ ] Every `catch (InterruptedException e)` either rethrows or calls `Thread.currentThread().interrupt()`.
- [ ] No `run()` where parallelism was intended.
- [ ] Tests don't wait with `Thread.sleep`.
- [ ] `Future.get()` has a timeout; blocking I/O has a read timeout; threads are named.

## 5. Exercises

### Exercise 1: A "clean shutdown" worker

The AI wrote a worker, described as "stops cleanly on `shutdownNow()`". The pod still always gets killed after 30 seconds.

```java
public void run() {
    while (true) {
        try {
            String job = queue.take();
            process(job);
        } catch (InterruptedException e) {
            log.warn("interrupted, continue");
        }
    }
}
```

Find the bug, name a test that proves it, and fix it.

::::deep[Solution to Exercise 1]
- **Bug**: `take()` throws `InterruptedException` **and clears the flag**; the `catch` only logs and returns to `while (true)`. The loop never checks the flag.
- **Test**: submit the worker to `newSingleThreadExecutor()`, call `shutdownNow()`, `assertTrue(pool.awaitTermination(2, SECONDS))`: red with the current code.
- **Fix**: the loop from section 3. If `process(job)` makes HTTP calls, set a read timeout, since interrupts can't cut a classic socket.
::::

### Exercise 2: Reading a thread dump

p99 went from 200 ms to 30 s, CPU at 4%. Thread dump: all 200/200 `http-nio-8080-exec-*` threads are `RUNNABLE`, with `NioSocketImpl.read` on top under a call to the payment service. A colleague says "200 threads are burning CPU, raise the pool to 400". Diagnose, the 15-minute action, the root fix.

::::deep[Solution to Exercise 2]
- `RUNNABLE` includes threads blocked on I/O; 4% CPU means nobody is burning CPU. All 200 threads are waiting on the payment service.
- Raising the pool only adds 200 more waiting threads and more load on the slow service.
- **15 minutes**: take 2–3 dumps a few seconds apart to confirm no progress, check the payment service's dashboard, enable a circuit breaker or fail fast on the payment flow.
- **Root fix**: connect and read timeouts on the HTTP client, a limit on concurrent calls (bulkhead).
::::

## Summary

- Write tasks as `Runnable`/`Callable`; only `start()` creates a new thread.
- 6 states, no RUNNING; waiting on I/O is still `RUNNABLE`.
- Threads stop cooperatively: `interrupt()` sets a flag, the task stops itself.
- On `InterruptedException`: rethrow or restore the flag.
- Synchronize with `join`, latches, `Future.get(timeout)`, never `sleep`.

Read more: [Race conditions, volatile, deadlocks](/en/posts/race-condition-volatile-deadlock).

## Useful phrases for interviews

- "Concurrency is about structuring a program to deal with many things at once; parallelism is about actually running them at the same time on several cores."
- "Interruption is cooperative: if I can't rethrow `InterruptedException`, I restore the interrupt flag so the caller still knows."
- "A process has its own memory; the threads inside it share the heap, but each one has its own stack."
- "Calling `run()` directly just runs the code on the current thread; only `start()` creates a new one."
- "I write tasks as a `Runnable` or a `Callable` and let an executor decide which thread runs them."
- "There's no separate RUNNING state in Java; a thread blocked on socket I/O still shows up as RUNNABLE."
- "`sleep` keeps whatever locks it holds, while `wait` releases the monitor until it's notified."
- "I'd never coordinate threads in a test with `Thread.sleep`; a `CountDownLatch` or `join` states the intent."
