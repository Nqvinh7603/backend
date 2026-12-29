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
### How process and thread memory differ
A **process** is a running program with its own memory. A **thread** is a path of execution inside a process. Threads share the heap, and each has its own stack.

| | Process | Thread |
| --- | --- | --- |
| Memory | Private, isolated | Shared heap, own stack |
| Creation cost | High | ~1 MB stack + OS thread |
| Communication | IPC: socket, pipe | Shared heap objects |

### When to use multiple threads
**Concurrency** is having many tasks in progress; **parallelism** is running them at the same instant on several cores. A 2-core server with 200 requests runs at most 2 in parallel.

- I/O-bound work (DB, HTTP) mostly waits, so more threads help
- CPU-bound work gains only context switches beyond the core count
- Slow work such as sending email belongs on another thread

### Creating a thread with Runnable, Callable and start()
Write the work as a `Runnable`, or a `Callable` if it returns a result through a `Future`. Only `start()` creates a new thread.

```java
Thread t = new Thread(task, "worker-1");
t.run();   // runs on main, no new thread
t.start(); // JVM creates a thread, calls run()
t.join();
t.start(); // IllegalThreadStateException
```

### The six thread states
Java has no RUNNING state. A thread that is running or waiting for a CPU is `RUNNABLE`, and `BLOCKED` is only for threads waiting on `synchronized`.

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

### Stopping a thread with interrupt()
`interrupt()` only sets a flag, and the other thread has to check it and stop itself. A waiting method such as `sleep` clears the flag and throws `InterruptedException`.

- Option 1 is to declare `throws InterruptedException`
- Option 2 is to call `Thread.currentThread().interrupt()`, then exit
- An ordinary thread reading a socket ignores it, so set timeouts
- `sleep` keeps its locks, while `wait` releases the monitor

### Remember
- Threads share the heap, and each has its own stack.
- A thread waiting on a socket read still shows `RUNNABLE` in thread dumps.
- A thread waiting for a `ReentrantLock` shows `WAITING`, not `BLOCKED`.
- Always call `Future.get()` with a timeout.
### Interview points
- How does `start()` differ from `run()`? → `start()` creates a thread; `run()` is a plain call.
- How many thread states are there? → Six, with no separate RUNNING state.
- How do you handle `InterruptedException`? → Rethrow it, or restore the flag and exit.
### Common mistakes
- Catching `InterruptedException` and only logging it, so `shutdownNow()` can't stop the task.
- Assuming `getState()` right after `start()` is always `RUNNABLE`.
- Using `Thread.sleep` to wait for a thread instead of `join()` or `CountDownLatch`.
::::

A service has a worker that takes jobs off a queue: sending emails, producing invoices. On every deploy, Kubernetes tells the old pod to stop and gives it 30 seconds. The worker doesn't stop. When the 30 seconds are up the process is killed, 40 half-done jobs are done again on the new pod, and some customers get the same email twice.

The author did call `shutdownNow()`, as the documentation says. To see why it had no effect, you need to know how a thread runs and how it stops.

## Creating a new thread with start()

A running program is a process, with memory of its own. Inside it are threads, each a line of work that runs independently. Threads share the objects on the heap, while each keeps its local variables on its own stack. Every request that reaches Tomcat is picked up by one thread, which handles it from start to finish.

You write the work as a `Runnable`, or a `Callable` if it has to return a result. You hand it to a thread with `start()`:

```java
Runnable task = () -> System.out.println("on " + Thread.currentThread().getName());
Thread t = new Thread(task, "worker-1");
t.run();    // "on main": no new thread
t.start();  // "on worker-1"; a second start() throws IllegalThreadStateException
```

Call `run()` by mistake and the result is still right, but the work happens on the current thread and the caller has to wait for it. It is hard to spot because the program reports no error. Print the thread name and you will know.

In real code you rarely write `new Thread` yourself. One thread per request means thousands of them at busy times, each needing up to 1 MB of stack. Give the work to an `ExecutorService`, which keeps a number of threads ready and reuses them. For work that mostly waits on the network, use virtual threads, available since Java 21. [Part 3](https://steelreed.com/en/posts/executorservice-va-virtual-thread/) covers both.

## Stopping a thread with interrupt()

Java used to have `Thread.stop()` and dropped it, because cutting off a thread while it is changing shared data leaves that data half-done. What remains is asking the thread to stop itself. `interrupt()` sets a flag on the other thread to signal that request. That thread has to check the flag and exit by itself.

If the thread is waiting, for example in `sleep` or `queue.take()`, it is woken by an `InterruptedException`. This is where the common bug comes from: by the time the exception is thrown, the flag has been cleared. If the code catches it, writes a log line and loops again, the request to stop is lost. All `shutdownNow()` does is call `interrupt()`, so a worker like that runs forever.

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

## Reading thread states in a thread dump

When a service hangs, you take a thread dump with `jstack <pid>` and see a state next to each thread. There are six states, and four of them are the ones you will meet most.

`RUNNABLE` is the easiest to misread. It covers threads that are computing, threads waiting for their turn on a CPU, and also threads waiting for data from a socket, because the JVM can't tell the difference. Look at the top line of the stack: `NioSocketImpl.read` means it is waiting for the network.

`BLOCKED` means waiting to enter a `synchronized` block that someone else holds. `WAITING` is waiting with no time limit, as in `join()`, `queue.take()` or waiting for a `ReentrantLock`. `TIMED_WAITING` is the same with a limit, as in `sleep`. A pool with nothing to do shows many `WAITING` threads, and that is fine.

One dump only shows the state at one moment. Take two or three, a few seconds apart, and suspect the threads that are on the same line of code in all of them.

## Waiting for another thread with join() and CountDownLatch

Tests often contain `Thread.sleep(500)` to let another thread finish. It is long enough on your machine, and on a slower CI machine the test fails now and then. Say what you are waiting for: `t.join()` waits for the thread to end, a `CountDownLatch` waits for a milestone, `future.get(2, TimeUnit.SECONDS)` waits for a result. Always use the version with a time limit, so that a broken test fails and doesn't hang.

## Exercises

### Exercise 1: Fix a worker that ignores shutdownNow()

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

### Exercise 2: 200 RUNNABLE threads waiting on the payment service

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
