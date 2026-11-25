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

Tomcat, HikariCP, `@Scheduled` and Kafka consumers all run on **threads**; when a counter drifts, the app freezes or user A sees user B's data, the person who understands threads finds the cause. You need basic Java and [exceptions](/en/posts/exception-trong-java); [part 2](/en/posts/race-condition-volatile-deadlock) covers race conditions, `volatile` and deadlocks, [part 3](/en/posts/executorservice-va-virtual-thread) thread pools, virtual threads and `ThreadLocal` (demos run on JDK 21).

:::summary
- A process has its own memory; threads inside it share the heap, each with its own stack.
- Concurrency = many tasks in progress at once (structure); parallelism = really running at once on several cores (execution).
- Threads help most with I/O-bound work; for CPU-bound work, more threads than cores only adds context switches.
- Write tasks as `Runnable`/`Callable` and let an executor pick the thread; `Callable` returns a result via `Future`.
- Calling `run()` directly creates no new thread; `start()` can be called only once.
- Six states: NEW, RUNNABLE, BLOCKED, WAITING, TIMED_WAITING, TERMINATED; there is no RUNNING.
- #1 trap: catching `InterruptedException` and only logging it swallows the stop request; rethrow or restore the flag.

**Picture it:** a process is a kitchen, threads are cooks sharing the pantry (heap) but each with their own cutting board (stack); an interrupt is a "wrap it up" call, and each cook decides when to stop.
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

## 1. Processes, threads, concurrency and parallelism

**Key idea:** a thread is a path of execution inside a process that shares the heap, has its own stack and program counter, and is the unit the OS schedules onto a CPU.

| | Process | Thread |
| --- | --- | --- |
| Memory | Private, isolated | Shared heap, private stack |
| Creation cost | High (fork, new page tables) | Much lower, but still ~1 MB of stack plus an OS thread |
| Communication | IPC: sockets, pipes, files | Reading and writing shared objects on the heap |
| When one dies | Other processes are fine | An uncaught exception only kills that thread, but corrupted shared data hurts the whole process |

**Concurrency** is about **structure** (several tasks in progress, possibly interleaved on one core); **parallelism** is about **execution** (really running at once on several cores). A two-core server handling 200 requests: high concurrency, parallelism at most 2.

| Kind of work | Do threads help? |
| --- | --- |
| I/O-bound (database, HTTP, files) | Yes: threads mostly wait; the common backend case |
| CPU-bound (image compression, encryption) | Not beyond the core count, it just adds context switches |
| Responsiveness | Keep slow work off threads that must stay free (request thread, Netty event loop) |

The price: race conditions, deadlocks and timing-dependent bugs that are hard to reproduce ([part 2](/en/posts/race-condition-volatile-deadlock)).

::::deep[More thread examples and the threads the JVM starts]
- A browser example: inside **one** browser, one thread paints the UI, one downloads images, one runs JavaScript.
- Responsiveness outside the backend: the UI thread of a desktop or Android app must always be free, so slow work runs on another thread.
- Every Java program starts with at least the `main` thread, which runs the `main` method, plus a few JVM background threads (GC, JIT compiler, Finalizer, Signal Dispatcher).
- How the OS manages processes, threads and context switches (moving a CPU from one thread to another): [Operating systems for backend engineers: kernel, system calls, processes and threads](/en/posts/he-dieu-hanh-kernel-process-thread).
- "Listening to music while browsing and downloading a file" is really three **processes**. A proper thread example: inside **one** JVM, each HTTP request is handled by one of Tomcat's threads.
- I/O-bound: more threads keep the CPU busy. Sending email and exporting a report are typical slow work. A race condition is corrupted shared data; a deadlock is waiting on each other forever.
::::

## 2. Creating threads: Thread, Runnable, Callable

**Key idea:** separate "the work" (`Runnable`, or `Callable` when you need a result) from "the worker" (`Thread` or an executor); only `start()` creates a new thread.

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

`main` prints its line before either thread because `start()` returns immediately. The order between the two threads is up to the OS; to wait for one, use `join()` (section 4).

::::deep[Demo: two interleaving countdown threads and their output]
Two countdowns on two threads, each pausing with `Thread.sleep` so you can see them interleave:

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

The steps: a class that `implements Runnable`, override `run()`, pass an instance to a `Thread` constructor, call `start()`. `start()` doesn't wait for `run()`. In the output, `resize 3` came before `download 3` even though `download` started first: don't rely on the order.
::::

### `Callable` and `Future`: when you need a result

`Callable<V>.call()` returns a `V` and may `throws Exception`; hand it to an `ExecutorService` ([part 3](/en/posts/executorservice-va-virtual-thread)) to get a `Future<V>`:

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

- `get()` blocks until the result is ready; in production always use the timeout overload.
- An exception in the task is wrapped in `ExecutionException`; the original is in `getCause()`.
- `cancel(true)` interrupts the thread running the task (it only stops if the task respects interruption).

:::tradeoff[`extends Thread` vs `Runnable` vs `Callable`]{level=junior}
| | Traits | Use when |
| --- | --- | --- |
| `extends Thread` | Mixes work with how it runs, uses up your superclass, doesn't fit a pool | Almost never |
| `Runnable` | No result, no checked exceptions | Fire-and-forget: `new Thread(r)`, `executor.execute(r)`, a virtual thread |
| `Callable<V>` | Returns a result, may throw checked exceptions | `ExecutorService.submit` to get a `Future<V>` |

Production code rarely calls `new Thread()` directly.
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
`thread.run()` runs **on the current thread**, sequentially: the result is still correct, just not concurrent; the giveaway is `Thread.currentThread().getName()` printing `main`. A second `start()` throws `IllegalThreadStateException`, even after the thread has finished.
:::

::::deep[More on Runnable, Callable and start]
- `Runnable.run()` returns nothing and can't throw checked exceptions. You can't pass a Callable to `new Thread(...)`.
- To chain async steps, use `CompletableFuture`; a plain `Future` only has a blocking `get()`. Chaining steps, combining results, errors and timeouts are in [part 4](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo).
- `extends Thread`: every run needs a new thread. Rule of thumb: write tasks as `Runnable`/`Callable` and let an `ExecutorService` (or the framework) pick the thread.
- Only `thread.start()` asks the JVM to create a new OS thread and call `run()` on it. Calling `run()` fails silently, just slower; the printed name may also be the caller's thread name.
- A `Thread` object can be `start()`ed **only once**; to run again, create a new thread, or better, submit the task to an executor.
::::

## 3. Lifecycle: the six thread states

**Key idea:** there is no RUNNING, I/O still shows RUNNABLE, and BLOCKED is only for `synchronized`.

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

A thread blocked on I/O (socket, file) reports `RUNNABLE` because it's in native code: in a thread dump, don't assume "RUNNABLE = burning CPU". A thread waiting on a `ReentrantLock` shows `WAITING`.

::::deep[Demo producing all six states, and the state-reading trap]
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

:::pitfall[`getState()` right after `start()` is not guaranteed to be `RUNNABLE`]{level=junior}
Many examples call `t.start()`, print `t.getState()` and label it "RUNNABLE". That isn't guaranteed: when main reads it, the new thread may not be scheduled yet (`RUNNABLE`), may have reached `sleep()` (`TIMED_WAITING`) or may have finished (`TERMINATED`). Ordering between two unsynchronized threads is undefined.

Likewise, `Thread.sleep(100)` "to make sure the other thread reached point X" is fine in a demo only. In tests and real code, synchronize with tools that have clear semantics: `CountDownLatch`, `join()`, `Future.get()`.
:::

- Running on a CPU and queued for one are both `RUNNABLE`. `Thread.getState()` returns one of six values. `ReentrantLock` waits with `LockSupport.park`.
::::

## 4. Controlling threads: `sleep`, `join`, `interrupt`

**Key idea:** `sleep` pauses the current thread, `join` waits for another to finish; stopping a thread only works through `interrupt()`, and the other thread has to cooperate.

| Method | What to remember |
| --- | --- |
| `Thread.sleep(ms)` | Does **not release** any locks it holds |
| `t.join()` / `t.join(ms)` | Once it returns, everything `t` wrote is visible (happens-before, [part 2](/en/posts/race-condition-volatile-deadlock)) |
| `obj.wait()` / `obj.notifyAll()` | You must hold the monitor; `wait()` **releases** it; new code uses `BlockingQueue`, `CountDownLatch`, `CompletableFuture` |

### Interruption: the only polite way to stop a thread

`Thread.stop()` has been disabled for good because it could corrupt data. A calls `b.interrupt()` to set B's **interrupt flag**; B checks it and stops itself.

| What B is doing | What happens |
| --- | --- |
| Blocked in `sleep`, `wait`, `join`, `BlockingQueue.take/poll`... | The method throws `InterruptedException` **and clears the flag** |
| Computing | Nothing, until B checks `Thread.currentThread().isInterrupted()` itself |
| Classic socket I/O (`InputStream.read`) | Ignores it; close the socket or set a timeout |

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
The JVM has already **cleared the flag** when it throws; if you only log and carry on, `shutdownNow()` can't stop the task, and the app shuts down slowly or hangs. Two correct ways: declare `throws InterruptedException`, or call `Thread.currentThread().interrupt()` to **restore the flag** and get out.
:::

::::deep[More on interruption]
- Java has no safe way to "kill" a thread: `Thread.stop()` could abort mid-update. Stopping is **cooperative** instead.
- When `sleep`/`wait`/`poll` throws `InterruptedException` and the `catch` only logs and carries on, the "please stop" signal is gone. A `while (!isInterrupted())` loop then keeps going. Option 1 lets the caller decide; option 2 is for when you can't rethrow (for example inside `Runnable.run()`).
- Never wrap it in a `RuntimeException` without restoring the flag.
- `wait()`/`notifyAll()` are the low-level wait/wake-up on `obj`'s monitor.
::::

## Exercises

### Exercise 1: Predict the output and the states

The task: some code creates a thread, calls `run()`, then `start()`, then `start()` again after `join()`, printing the thread name inside the task and the thread state at each step. Predict the output.

::::deep[Solution to Exercise 1]
This is the `StartVsRun` demo from section 2. `run()` prints `main`; `start()` prints `worker-1`; the second `start()` throws `IllegalThreadStateException` because the thread is `TERMINATED` and a `Thread` can only be started once. States: `NEW` before `start()`, `TERMINATED` after `join()`; right after `start()` you **can't predict it** reliably (see the pitfall in section 3).
::::

## Remember

- [ ] How processes and threads differ in memory, creation cost and communication.
- [ ] Concurrency vs parallelism; when more threads don't help.
- [ ] Why `run()` creates no new thread, and why a second `start()` throws.
- [ ] The six states, and why a thread waiting on I/O is still RUNNABLE.
- [ ] The two correct ways to handle `InterruptedException`.
- [ ] Write tasks as `Runnable`/`Callable` and let an executor pick the thread.

## Useful phrases for interviews

- "Concurrency is about structuring a program to deal with many things at once; parallelism is about actually running them at the same time on several cores."
- "Interruption is cooperative: if I can't rethrow `InterruptedException`, I restore the interrupt flag so the caller still knows."
- "A process has its own memory; the threads inside it share the heap, but each one has its own stack."
- "Calling `run()` directly just runs the code on the current thread; only `start()` creates a new one."
- "I write tasks as a `Runnable` or a `Callable` and let an executor decide which thread runs them."
- "There's no separate RUNNING state in Java; a thread blocked on socket I/O still shows up as RUNNABLE."
- "`sleep` keeps whatever locks it holds, while `wait` releases the monitor until it's notified."
- "I'd never coordinate threads in a test with `Thread.sleep`; a `CountDownLatch` or `join` states the intent."
