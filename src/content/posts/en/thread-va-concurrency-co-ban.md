---
title: "Threads in Java: creating threads, the lifecycle and interruption"
description: "Every deploy sends a few emails twice, because a worker that is told to stop doesn't stop. For people new to threads: when one is really created, how to ask it to stop, and how to read a thread dump where all 200 threads say RUNNABLE while the CPU is almost idle."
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
Only `start()` creates a new thread; `run()` is an ordinary method call. To stop a thread you set its interrupt flag and it stops itself, so code that catches `InterruptedException` and carries on can never be shut down. In a thread dump, `RUNNABLE` includes threads that are just waiting for the network.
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

A service has a worker that takes jobs off a queue: sending emails, producing invoices. On every deploy, Kubernetes tells the old pod to stop and gives it 30 seconds. The worker doesn't stop. When the 30 seconds are up the process is killed, 40 half-done jobs are done again on the new pod, and some customers get the same email twice.

The author did call `shutdownNow()`, as the documentation says. To see why it had no effect, you need to know how a thread runs and how it stops.

## start() creates a thread, run() doesn't

A running program is a process, with memory of its own. Inside it are threads, each a line of work that runs independently. Threads share the objects on the heap, while each keeps its local variables on its own stack. Every request that reaches Tomcat is picked up by one thread, which handles it from start to finish.

You write the work as a `Runnable`, or a `Callable` if it has to return a result. You hand it to a thread with `start()`:

```java
Runnable task = () -> System.out.println("on " + Thread.currentThread().getName());
Thread t = new Thread(task, "worker-1");
t.run();    // "on main": no new thread
t.start();  // "on worker-1"; a second start() throws IllegalThreadStateException
```

Call `run()` by mistake and the result is still right, but the work happens on the current thread and the caller has to wait for it. It is hard to spot because nothing complains. Print the thread name and you will know.

In real code you rarely write `new Thread` yourself. One thread per request means thousands of them at busy times, each needing up to 1 MB of stack. Give the work to an `ExecutorService`, which keeps a number of threads ready and reuses them. For work that mostly waits on the network, use virtual threads, available since Java 21. [Part 3](https://steelreed.com/en/posts/executorservice-va-virtual-thread/) covers both.

## Nobody can stop a thread for you

Java used to have `Thread.stop()` and dropped it, because cutting off a thread while it is changing shared data leaves that data half-done. What remains is asking. `interrupt()` sets a flag on the other thread that says "please finish up". That thread has to check the flag and leave by itself.

If the thread is waiting, for example in `sleep` or `queue.take()`, it is woken by an `InterruptedException`. Here is where people trip: once the exception is thrown, the flag is cleared. Catch it, write a log line, go round the loop again, and the message is gone. All `shutdownNow()` does is call `interrupt()`, so a worker like that runs forever.

A correct loop looks like this:

```java
public void run() {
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
```

If your method isn't the outermost loop, it is simpler: declare `throws InterruptedException` and let the caller deal with it.

There is one case where the flag doesn't help. An ordinary thread waiting to read from a socket doesn't react to `interrupt()`. That is why every HTTP and database call needs a timeout; without one, the worker can be stuck there for more than 30 seconds.

## 200 RUNNABLE threads and 4% CPU

When a service hangs, you take a thread dump with `jstack <pid>` and see a state next to each thread. There are six states, and four of them are the ones you will meet most.

`RUNNABLE` is the easiest to misread. It covers threads that are computing, threads waiting for their turn on a CPU, and also threads waiting for data from a socket, because the JVM can't tell the difference. Look at the top line of the stack: `NioSocketImpl.read` means it is waiting for the network.

`BLOCKED` means waiting to enter a `synchronized` block that someone else holds. `WAITING` is waiting with no time limit, as in `join()`, `queue.take()` or waiting for a `ReentrantLock`. `TIMED_WAITING` is the same with a limit, as in `sleep`. A pool with nothing to do shows many `WAITING` threads, and that is fine.

One dump is only a snapshot. Take two or three, a few seconds apart, and suspect the threads that sit in the same place in all of them.

## Waiting for each other without guessing the time

Tests often contain `Thread.sleep(500)` to let another thread finish. It is long enough on your machine, and on a slower CI machine the test fails now and then. Say what you are waiting for: `t.join()` waits for the thread to end, a `CountDownLatch` waits for a milestone, `future.get(2, TimeUnit.SECONDS)` waits for a result. Always use the version with a time limit, so that a broken test fails and doesn't hang.

## Exercises

### Exercise 1: The worker that hears stop and carries on

This is the worker from the start of the post. Its author wrote "stops cleanly on `shutdownNow()`". Write a test that proves otherwise, then fix it.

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

::::deep[Solution to Exercise 1]
`take()` throws an `InterruptedException` and clears the flag; the `catch` writes a log line and goes back to `while (true)`. The request to stop is sent only once, and it is lost.

Test: submit the worker to `Executors.newSingleThreadExecutor()`, call `shutdownNow()`, then `assertTrue(pool.awaitTermination(2, TimeUnit.SECONDS))`. With this code the test is red.

Rewrite it as the loop above and the test goes green. If `process(job)` makes HTTP calls, set a read timeout well below 30 seconds. And since the process can still be killed halfway, the email step should check whether this job's id has already been sent.
::::

### Exercise 2: Raise the pool to 400

p99 goes from 200 ms to 30 s, with CPU at 4%. In the thread dump all 200 `http-nio-8080-exec-*` threads are `RUNNABLE`, with `NioSocketImpl.read` on top and a call to the payment service below it. A colleague says "200 threads are burning CPU, raise the pool to 400". What do you answer, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
If they were burning CPU, it wouldn't be at 4%. All 200 threads are waiting for the payment service to answer. With 400, you would have 400 threads waiting, and the service that is already slow would get twice as many calls.

In the first 15 minutes, take two more dumps to be sure the threads aren't moving, open the payment service's dashboard, then make the payment flow fail fast (with a circuit breaker if you have one) so that the other APIs have threads to run on.

The real fix is a connect timeout and a read timeout on the HTTP client. Also limit how many calls can go to payments at once, for example 50, so that the next time it slows down the other 150 threads can still serve requests.
::::

## Useful phrases for interviews

- "Concurrency is about structuring a program to deal with many things at once; parallelism is about actually running them at the same time on several cores."
- "Interruption is cooperative: if I can't rethrow `InterruptedException`, I restore the interrupt flag so the caller still knows."
- "A process has its own memory; the threads inside it share the heap, but each one has its own stack."
- "Calling `run()` directly just runs the code on the current thread; only `start()` creates a new one."
- "I write tasks as a `Runnable` or a `Callable` and let an executor decide which thread runs them."
- "There's no separate RUNNING state in Java; a thread blocked on socket I/O still shows up as RUNNABLE."
- "`sleep` keeps whatever locks it holds, while `wait` releases the monitor until it's notified."
- "I'd never coordinate threads in a test with `Thread.sleep`; a `CountDownLatch` or `join` states the intent."
