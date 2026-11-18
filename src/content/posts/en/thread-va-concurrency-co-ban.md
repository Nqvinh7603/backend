---
title: "Threads in Java: creating threads, the lifecycle and interruption"
description: "Processes vs threads, concurrency vs parallelism, Thread/Runnable/Callable, start vs run, the six thread states, sleep/join and stopping a thread with interruption."
date: 2026-11-17
area: concurrency
level: junior
kind: concept
series: backend-fundamentals
tags: [thread-lifecycle, runnable, callable, start-vs-run, interrupt]
---

> **Threads and concurrency in Java** series: **1. Creating threads and the lifecycle** · [2. Race conditions, volatile, deadlocks](/en/posts/race-condition-volatile-deadlock) · [3. ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread)

A Java backend is always doing many things at once: Tomcat serves hundreds of requests in parallel, HikariCP keeps a pool of connections, `@Scheduled` runs background jobs, a Kafka consumer polls for messages. All of that runs on **threads**. Most of the time the framework handles them for you, but when something goes wrong (a counter drifts, the app freezes, a queue grows until the JVM runs out of memory, user A sees user B's data), the person who understands threads is the one who finds the cause.

This is part 1 of the series and covers the foundations: how a process differs from a thread, creating threads with `Thread`, `Runnable` and `Callable`, the six thread states, and controlling threads with `sleep`, `join` and `interrupt`. [Part 2](/en/posts/race-condition-volatile-deadlock) deals with race conditions, `volatile` and deadlocks; [part 3](/en/posts/executorservice-va-virtual-thread) with thread pools, virtual threads and `ThreadLocal`. All you need beforehand is basic Java and [exceptions](/en/posts/exception-trong-java). Every demo here was run on JDK 21.

## 1. Processes, threads, concurrency and parallelism

A **process** is a running program. The operating system gives it its own memory (heap, code, file descriptors). Two processes can't read each other's memory; they have to talk through sockets, pipes or files. How the operating system manages processes, threads, scheduling and context switches is covered in [Operating systems for backend engineers: kernel, system calls, processes and threads](/en/posts/he-dieu-hanh-kernel-process-thread).

A **thread** is a path of execution inside a process, and it is **the unit the OS schedules** onto a CPU core. Threads in the same process **share the heap**; each thread has **its own stack** (local variables, method frames) and its own program counter.

| | Process | Thread |
| --- | --- | --- |
| Memory | Private, isolated | Shared heap, private stack |
| Creation cost | High (fork, new page tables) | Much lower, but still ~1 MB of stack plus an OS thread |
| Communication | IPC: sockets, pipes, files | Reading and writing shared objects on the heap |
| When one dies | Other processes are fine | An uncaught exception only kills that thread, but corrupted shared data affects the whole process |

"Listening to music while browsing the web and downloading a file" is a common way to explain multithreading, but those are three different **processes**. A proper thread example: inside **one** browser, one thread paints the UI, one downloads images, one runs JavaScript; or inside **one** JVM, each HTTP request is handled by one of Tomcat's threads.

Two terms that get mixed up:

- **Concurrency**: several tasks are *in progress* at the same time, possibly interleaved on a single core. It's about how the program is **structured**.
- **Parallelism**: several tasks *actually run at the same instant* on multiple cores. It's about **execution**.

A two-core server handling 200 requests at once has high concurrency, but its parallelism is at most 2.

### When threads actually help

- **I/O-bound** work (database calls, HTTP calls, file reads): threads spend most of their time waiting. More threads keep the CPU busy while others wait. This is the common case in backend services.
- **CPU-bound** work (image compression, encryption, number crunching): threads are always busy. More threads than cores doesn't make it faster, it just adds context switches.
- **Responsiveness**: keep slow work off a thread that must always be free to respond, such as the UI thread of a desktop or Android app, or a Netty event loop. On the backend, that's why heavy work (sending email, exporting a report) is pushed to another thread or a queue instead of running on the thread that handles the request.

The price you pay: shared data gets corrupted (race conditions), threads wait on each other forever (deadlocks), and bugs are hard to reproduce because they depend on timing. [Part 2](/en/posts/race-condition-volatile-deadlock) of this series revolves around those three.

Every Java program starts with at least one thread, called `main`, which runs the `main` method, plus a few JVM background threads (GC, JIT compiler, Finalizer, Signal Dispatcher).

## 2. Creating threads: Thread, Runnable, Callable

### `extends Thread` and `implements Runnable`

```java
// Option 1: subclass Thread
class ReportThread extends Thread {
    @Override
    public void run() {
        System.out.println("building report on " + getName());
    }
}

// Option 2: separate "the work" (Runnable) from "the worker" (Thread)
Runnable sendEmail = () -> System.out.println("sending on " + Thread.currentThread().getName());

new ReportThread().start();
new Thread(sendEmail, "mailer").start();
```

`Runnable` is a functional interface with a single `void run()`, so you can write it as a lambda.

### Two threads interleaving

Step by step: write a class that `implements Runnable`, override `run()`, create an instance, pass it to a `Thread` constructor, and call `start()`. The example runs two countdowns on two threads, pausing briefly with `Thread.sleep` on each step so you can see them interleave:

```java
public class Interleave {
    static class Countdown implements Runnable {
        private final String label;
        private final long pauseMs;

        Countdown(String label, long pauseMs) {
            this.label = label;
            this.pauseMs = pauseMs;
        }

        @Override
        public void run() {
            for (int i = 3; i >= 1; i--) {
                System.out.println(label + " " + i + " on " + Thread.currentThread().getName());
                try {
                    Thread.sleep(pauseMs);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    return;
                }
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread download = new Thread(new Countdown("download", 100), "t-download");
        Thread resize = new Thread(new Countdown("resize", 150), "t-resize");
        download.start();
        resize.start();
        System.out.println("main keeps going on " + Thread.currentThread().getName());
        download.join();
        resize.join();
        System.out.println("both done");
    }
}
```

One run:

```text
main keeps going on main
resize 3 on t-resize
download 3 on t-download
download 2 on t-download
resize 2 on t-resize
download 1 on t-download
resize 1 on t-resize
both done
```

What to notice: `main` prints its line before either thread does, because `start()` returns immediately instead of waiting for `run()` to finish. The order between `download` and `resize` is up to the OS scheduler: in this run `resize 3` came before `download 3` even though `download` was started first. On another machine or under different load the order can change. Never write code that depends on it; if you need to wait for a thread, use `join()` (section 4).

### `Callable` and `Future`: when you need a result

`Runnable.run()` returns nothing and can't throw checked exceptions. `Callable<V>.call()` returns a `V` and may `throws Exception`. You can't pass a Callable straight to `new Thread(...)`; you hand it to an `ExecutorService` ([part 3](/en/posts/executorservice-va-virtual-thread)) and get a `Future<V>` back:

```java
import java.util.concurrent.*;

public class CallableDemo {
    public static void main(String[] args) throws InterruptedException {
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            Callable<Integer> priceLookup = () -> {
                Thread.sleep(200);              // simulate an API call
                return 42_000;
            };
            Future<Integer> price = pool.submit(priceLookup);
            Future<Integer> broken = pool.submit(() -> {
                throw new IllegalStateException("upstream down");
            });

            try {
                System.out.println("price = " + price.get(1, TimeUnit.SECONDS));
                broken.get();
            } catch (ExecutionException e) {
                System.out.println("task failed: " + e.getCause());
            } catch (TimeoutException e) {
                price.cancel(true);
                System.out.println("too slow, cancelled");
            }
        }
    }
}
// price = 42000
// task failed: java.lang.IllegalStateException: upstream down
```

- `get()` blocks until the result is ready. In production code, always use the overload with a timeout.
- An exception thrown by the task is wrapped in an `ExecutionException`; the original is in `getCause()`.
- `cancel(true)` interrupts the thread running the task (the task only really stops if it respects interruption, see section 4).
- If you need to chain async steps (call A, then B, combine the results), use `CompletableFuture`; a plain `Future` only has a blocking `get()`.

:::tradeoff[`extends Thread` vs `Runnable` vs `Callable`]{level=junior}
- **`extends Thread`**: mixes "the work" and "how it runs" into one class. You lose the ability to extend anything else, it doesn't fit naturally into a thread pool, and every run needs a new thread. Almost never used in application code.
- **`Runnable`**: describes only the work, with no result and no checked exceptions. Runs on `new Thread(r)`, `executor.execute(r)` or a virtual thread. Good for fire-and-forget work.
- **`Callable<V>`**: like Runnable, but returns a result and may throw checked exceptions; submit it with `ExecutorService.submit` to get a `Future<V>`.

Rule of thumb: write tasks as `Runnable`/`Callable` and let an `ExecutorService` (or the framework) decide which thread runs them. Production code rarely calls `new Thread()` directly.
:::

### `start()` vs `run()`

```java
public class StartVsRun {
    public static void main(String[] args) throws InterruptedException {
        Runnable task = () -> System.out.println("running in: " + Thread.currentThread().getName());

        Thread t = new Thread(task, "worker-1");
        t.run();    // just a regular method call
        t.start();  // the JVM creates a new thread, which calls run()
        t.join();

        try {
            t.start(); // second time
        } catch (IllegalThreadStateException e) {
            System.out.println("start twice -> " + e.getClass().getSimpleName());
        }
    }
}
// running in: main
// running in: worker-1
// start twice -> IllegalThreadStateException
```

:::pitfall[Calling `run()` instead of `start()` doesn't create a new thread]{level=junior}
`thread.run()` is a plain method call: the code runs **on the current thread**, sequentially, with no parallelism at all. Only `thread.start()` asks the JVM to create a new OS thread and call `run()` on it. Nothing warns you about this mistake; the program still produces the right result, it's just slower and not concurrent. The giveaway is that `Thread.currentThread().getName()` inside the task prints `main` or the caller's thread name.

Also: a `Thread` object can be `start()`ed **only once**. A second call throws `IllegalThreadStateException`, even after the thread has finished. To run the work again, create a new thread, or better, submit the task to an executor.
:::

## 3. Lifecycle: the six thread states

`Thread.getState()` returns one of the six values of the `Thread.State` enum:

| State | Meaning | How a thread gets there |
| --- | --- | --- |
| `NEW` | Object created, not started yet | `new Thread(...)` |
| `RUNNABLE` | Running **or** ready to run, waiting for the OS to give it a CPU | `start()` |
| `BLOCKED` | Waiting to enter a `synchronized` block whose monitor another thread holds | Contended `synchronized` |
| `WAITING` | Waiting indefinitely until another thread wakes it up | `wait()`, `join()`, `LockSupport.park()` (which is also how `ReentrantLock.lock()` waits) |
| `TIMED_WAITING` | Like WAITING, but with a time limit | `sleep(ms)`, `wait(ms)`, `join(ms)`, `parkNanos` |
| `TERMINATED` | `run()` has finished (normally or with an exception) | End of `run()` |

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> RUNNABLE: start
  RUNNABLE --> BLOCKED: enter a held synchronized block
  BLOCKED --> RUNNABLE: monitor acquired
  RUNNABLE --> WAITING: wait / join / park
  WAITING --> RUNNABLE: notify / other thread ends / unpark
  RUNNABLE --> TIMED_WAITING: sleep / timed wait / timed join
  TIMED_WAITING --> RUNNABLE: timeout / woken up
  RUNNABLE --> TERMINATED: run returns
  TERMINATED --> [*]
```

A demo that produces all six states:

```java
public class ThreadStates {
    private static final Object LOCK = new Object();

    public static void main(String[] args) throws Exception {
        Thread sleeper = new Thread(() -> {
            try {
                Thread.sleep(500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        System.out.println("1. " + sleeper.getState());          // NEW
        sleeper.start();
        Thread.sleep(100);
        System.out.println("2. " + sleeper.getState());          // TIMED_WAITING

        Thread blocked = new Thread(() -> {
            synchronized (LOCK) { /* needs LOCK, which main is holding */ }
        });
        Thread waiter = new Thread(() -> {
            try {
                sleeper.join();                                    // waits with no time limit
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        synchronized (LOCK) {
            blocked.start();
            waiter.start();
            Thread.sleep(100);
            System.out.println("3. " + blocked.getState());      // BLOCKED
            System.out.println("4. " + waiter.getState());       // WAITING
        }

        Thread spinner = new Thread(() -> {
            long end = System.nanoTime() + 300_000_000L;
            while (System.nanoTime() < end) { /* busy computing */ }
        });
        spinner.start();
        Thread.sleep(50);
        System.out.println("5. " + spinner.getState());          // RUNNABLE

        sleeper.join();
        waiter.join();
        blocked.join();
        spinner.join();
        System.out.println("6. " + sleeper.getState());          // TERMINATED
    }
}
```

A few details interviewers like to probe:

- Java has **no** separate "RUNNING" state. Running on a CPU and queued for a CPU are both `RUNNABLE`.
- A thread **blocked on I/O** (reading a socket or a file) still reports `RUNNABLE`, because from the JVM's point of view it's inside native code. When you read a thread dump, don't assume "RUNNABLE = burning CPU".
- `BLOCKED` is only for `synchronized`. A thread waiting on a `ReentrantLock` shows `WAITING` (the lock uses `LockSupport.park`).

:::pitfall[`getState()` right after `start()` is not guaranteed to be `RUNNABLE`]{level=junior}
Many examples call `t.start()`, print `t.getState()` and annotate it "RUNNABLE". That result isn't guaranteed: when main reads the state, the new thread may not have been scheduled yet (still `RUNNABLE`), but it may also have already reached `sleep()` (`TIMED_WAITING`) or even finished (`TERMINATED`). The ordering between two unsynchronized threads is undefined.

Likewise, `Thread.sleep(100)` "to make sure the other thread got to point X" is fine in a demo only. In tests and real code, synchronize with tools that have clear semantics: `CountDownLatch`, `join()`, `Future.get()`.
:::

## 4. Controlling threads: `sleep`, `join`, `interrupt`

- `Thread.sleep(ms)`: pauses the **current** thread. It does **not release** any locks it holds.
- `t.join()` / `t.join(ms)`: the current thread waits for `t` to finish. Besides waiting, `join` guarantees that everything `t` wrote is visible once `join` returns (happens-before, see [part 2](/en/posts/race-condition-volatile-deadlock)).
- `obj.wait()` / `obj.notifyAll()`: the low-level wait/wake-up mechanism. You must hold `obj`'s monitor to call them, and `wait()` **releases** the monitor while waiting. New code almost never needs them directly; use `BlockingQueue`, `CountDownLatch` or `CompletableFuture`.

### Interruption: the only polite way to stop a thread

Java has no safe way to "kill" a thread (`Thread.stop()` has been disabled for good because it could abort a thread mid-update and corrupt data). Stopping is **cooperative** instead: thread A calls `b.interrupt()` to set B's **interrupt flag**; B is responsible for checking the flag and stopping itself.

- If B is blocked in `sleep`, `wait`, `join`, `BlockingQueue.take/poll` and similar, that method throws `InterruptedException` **and clears the flag**.
- If B is computing, nothing happens until B itself checks `Thread.currentThread().isInterrupted()`.
- Classic socket I/O (`InputStream.read`) ignores interruption; you have to close the socket or set a timeout.

A worker that does it right:

```java
import java.util.concurrent.*;

public class Interruption {
    static void pollQueue(BlockingQueue<String> queue) {
        while (!Thread.currentThread().isInterrupted()) {
            try {
                String job = queue.poll(1, TimeUnit.SECONDS);
                if (job != null) System.out.println("processing " + job);
            } catch (InterruptedException e) {
                // sleep/poll/wait clear the interrupt flag when they throw -> set it again
                Thread.currentThread().interrupt();
                System.out.println("interrupted, cleaning up");
            }
        }
        System.out.println("worker exits, flag = " + Thread.currentThread().isInterrupted());
    }

    public static void main(String[] args) throws Exception {
        BlockingQueue<String> queue = new LinkedBlockingQueue<>();
        Thread worker = new Thread(() -> pollQueue(queue), "poller");
        worker.start();
        queue.put("job-1");
        Thread.sleep(200);
        worker.interrupt();
        worker.join(2000);
        System.out.println("worker state = " + worker.getState());
    }
}
// processing job-1
// interrupted, cleaning up
// worker exits, flag = true
// worker state = TERMINATED
```

:::pitfall[Catching `InterruptedException` and just calling `printStackTrace()` swallows the stop request]{level=mid}
When `sleep`/`wait`/`poll` throws `InterruptedException`, the JVM has already **cleared the interrupt flag**. If the `catch` block only logs and carries on, the information "someone wants this thread to stop" is gone: a `while (!isInterrupted())` loop keeps going, the executor's `shutdownNow()` can't stop the task, and the app shuts down slowly or hangs.

There are only two correct ways to handle it:
1. Declare `throws InterruptedException` and let the caller decide.
2. If you can't rethrow (for example inside `Runnable.run()`), call `Thread.currentThread().interrupt()` to **restore the flag**, then get out of what you're doing.

Never wrap it in a `RuntimeException` without restoring the flag.
:::

## Exercises

### Exercise 1: Predict the output and the states

The task (paraphrased): some code creates a thread, calls `run()`, then `start()`, then `start()` again after `join()`, printing the thread name inside the task and the thread state at each step. Predict the output.

Solution: this is the `StartVsRun` demo from section 2. `run()` prints `main`; `start()` prints `worker-1`; the second `start()` throws `IllegalThreadStateException` because the thread is `TERMINATED` and a `Thread` can only be started once. For the states: `NEW` before `start()`, `TERMINATED` after `join()`; right after `start()` you **can't predict it** reliably (see the pitfall in section 3).

## Interview questions

### Junior

:::interview[What's the difference between a process and a thread?]{level=junior}
A process is a running program with its own memory, isolated from other processes. A thread is a path of execution inside a process and the unit the OS schedules; threads share the heap but each has its own stack. Threads are cheaper and communicate faster (by sharing objects), but because they share memory they need careful synchronization.
:::

:::interview[What's the difference between `start()` and `run()`?]{level=junior}
`start()` asks the JVM to create a new thread and call `run()` on it. Calling `run()` directly is just a normal method call on the current thread, with no concurrency. `start()` can only be called once per `Thread` object; a second call throws `IllegalThreadStateException`.
:::

:::interview[How do `Runnable` and `Callable` differ, and why prefer them over `extends Thread`?]{level=junior}
`Runnable.run()` returns nothing and can't throw checked exceptions. `Callable<V>.call()` returns a `V`, may throw, and is submitted via `ExecutorService.submit` to get a `Future<V>`. Both separate "the work" from "the thread that runs it", so they work with thread pools and virtual threads and don't use up your single superclass, unlike `extends Thread`.
:::

:::interview[What states can a Java thread be in?]{level=junior}
Six: `NEW` (not started), `RUNNABLE` (running or waiting for a CPU, including blocked on I/O), `BLOCKED` (waiting to enter `synchronized`), `WAITING` (`wait`, `join`, `park` with no timeout), `TIMED_WAITING` (`sleep` and the timed variants), `TERMINATED` (finished). There's no separate RUNNING state.
:::

### Mid

:::interview[How does `sleep()` differ from `wait()`?]{level=mid}
`Thread.sleep` is static, pauses the current thread, does **not release** any locks, and can be called anywhere. `obj.wait()` must be called while holding `obj`'s monitor (otherwise `IllegalMonitorStateException`), **releases** the monitor while waiting, and waits for `notify`/`notifyAll` or a timeout. `wait` must sit in a `while (!condition)` loop because of spurious wakeups. New code should use `BlockingQueue`, `CountDownLatch` or `Condition` instead of wait/notify.
:::

:::interview[How should you handle `InterruptedException`?]{level=mid}
Either rethrow it (`throws InterruptedException`), or, if you can't, call `Thread.currentThread().interrupt()` to restore the flag (the blocking method cleared it when it threw) and stop what you're doing. Never swallow it with an empty `catch` or just a log line, because then `shutdownNow()` and `Future.cancel(true)` can't stop the task.
:::

## Useful phrases for interviews

- "Concurrency is about structuring a program to deal with many things at once; parallelism is about actually running them at the same time on several cores."
- "Interruption is cooperative: if I can't rethrow `InterruptedException`, I restore the interrupt flag so the caller still knows."
- "A process has its own memory; the threads inside it share the heap, but each one has its own stack."
- "Calling `run()` directly just runs the code on the current thread; only `start()` creates a new one."
- "I write tasks as a `Runnable` or a `Callable` and let an executor decide which thread runs them."
- "There's no separate RUNNING state in Java; a thread blocked on socket I/O still shows up as RUNNABLE."
- "`sleep` keeps whatever locks it holds, while `wait` releases the monitor until it's notified."
- "I'd never coordinate threads in a test with `Thread.sleep`; a `CountDownLatch` or `join` states the intent."

---

Notes based on the Hỏi Dân IT Java Core material plus my own research, rewritten in my own words.
