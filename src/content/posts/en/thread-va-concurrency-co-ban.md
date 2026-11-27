---
title: "Threads in Java: creating threads, the lifecycle and interruption"
description: "What a thread is and how it differs from a process, concurrency vs parallelism, Thread/Runnable/Callable, start vs run, the six states you see in a thread dump, stopping a thread with interruption, and how to review AI-written multithreaded code."
date: 2026-11-17
area: concurrency
level: junior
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
  S --> I["interrupt: a request, the task stops itself"]
```

- A thread is a path of execution inside a process: shared heap, own stack; the OS schedules each thread onto a CPU.
- Write tasks as `Runnable`/`Callable` and let an executor pick the thread; only `start()` creates a thread, and only once.
- Six states, no RUNNING; a thread waiting on a socket still reports `RUNNABLE`, one waiting on a `ReentrantLock` reports `WAITING`.
- There's no safe way to kill a thread: `interrupt()` only sets a flag, and the task must check it and stop itself.
- Catching `InterruptedException` and only logging it swallows the stop request: rethrow it or restore the flag.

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

## 1. The real problem

A rolling deploy gives each pod 30 seconds to shut down. The queue worker catches `InterruptedException`, logs it and keeps going, so `shutdownNow()` can't stop it. After 30 seconds Kubernetes kills the process: 40 half-done jobs are rerun and a few emails go out twice.

## 2. Why it happens

**Key idea:** a thread is an OS resource that nobody outside can safely stop mid-flight; every language stops work cooperatively.

Picture a process as a kitchen and threads as cooks sharing the pantry (heap), each with their own cutting board (stack). Nobody snatches the knife from a cook; there's only a "wrap it up" call, and each cook decides when to stop. Snatching it mid-dish leaves the shared food half-made: that's why `Thread.stop()` is gone.

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> RUNNABLE: start
  RUNNABLE --> BLOCKED: entering a held synchronized block
  BLOCKED --> RUNNABLE: monitor acquired
  RUNNABLE --> WAITING: wait / join / park
  WAITING --> RUNNABLE: notify / other thread ends / unpark
  RUNNABLE --> TIMED_WAITING: sleep / timed wait / timed join
  TIMED_WAITING --> RUNNABLE: time is up / woken up
  RUNNABLE --> TERMINATED: run returns
  TERMINATED --> [*]
```

| Question | The answer in any language |
| --- | --- |
| How a thread differs from a process | A process has its own memory; threads share memory, so they're cheaper but can step on each other |
| Do more threads make it faster | For work that waits on I/O, yes; for computation, not beyond the core count |
| Stopping work in progress | Send a cancellation signal and let the work check it: Go has `context`, C# has `CancellationToken`, Node.js has `AbortController` |
| Work blocked on a socket | The signal often can't reach it; you need a timeout or to close the connection |

## 3. Mental model

**Key idea:** separate the work (the task) from the worker (the thread); a pool or framework owns the threads, and every task must answer "when asked to stop, where do I stop".

Before writing multithreaded code, ask three questions: does this work wait on I/O or compute, who owns the thread, and where does the task check for a stop signal.

| Option | Use when | Don't use when |
| --- | --- | --- |
| `new Thread(...)` directly | demos, one background thread that lives as long as the app | one thread per request, or you need a cap |
| `ExecutorService`, the framework's pool | most backend code | you haven't thought about shutdown |
| Virtual threads ([part 3](/en/posts/executorservice-va-virtual-thread)) | lots of work waiting on I/O | heavy computation |
| `Thread.sleep` to "wait to be safe" | demos | tests and real code: use `join()`, `CountDownLatch`, `Future.get(timeout)` |
| `interrupt()` | stopping a task that honours the interrupt flag | a task blocked on a classic socket: set a timeout, close the socket |

## 4. In Java

**Key idea:** a task is a `Runnable` or `Callable`; `start()` creates the thread; a worker loop checks the interrupt flag and restores it when it catches `InterruptedException`.

```java
Runnable task = () -> System.out.println("on " + Thread.currentThread().getName());
Thread t = new Thread(task, "worker-1");
t.run();    // runs on main, no new thread
t.start();  // the JVM creates a thread that calls run(); a second start() throws IllegalThreadStateException

void pollQueue(BlockingQueue<String> queue) {
    while (!Thread.currentThread().isInterrupted()) {
        try {
            String job = queue.poll(1, TimeUnit.SECONDS);
            if (job != null) process(job);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // poll cleared the flag: restore it so the loop exits
        }
    }
}
```

Other languages: Go can't stop a goroutine from outside, so you pass a `context.Context` and check `ctx.Done()`; C# uses `CancellationToken`; Node.js is single-threaded and cancels with `AbortController`. The demos below run on JDK 21; `Thread.stop()` no longer exists from JDK 26 on.

::::deep[Processes, threads, concurrency and parallelism]
A thread is a path of execution inside a process that shares the heap, has its own stack and program counter, and is the unit the OS schedules onto a CPU.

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

Tomcat, HikariCP, `@Scheduled` and Kafka consumers all run on **threads**; when a counter drifts, the app freezes or user A sees user B's data, the person who understands threads finds the cause. You need basic Java and [exceptions](/en/posts/exception-trong-java); [part 2](/en/posts/race-condition-volatile-deadlock) covers race conditions, `volatile` and deadlocks, [part 3](/en/posts/executorservice-va-virtual-thread) thread pools, virtual threads and `ThreadLocal` (demos run on JDK 21).
::::

::::deep[More thread examples and the threads the JVM starts]
- A browser example: inside **one** browser, one thread paints the UI, one downloads images, one runs JavaScript.
- Responsiveness outside the backend: the UI thread of a desktop or Android app must always be free, so slow work runs on another thread.
- Every Java program starts with at least the `main` thread, which runs the `main` method, plus a few JVM background threads (GC, JIT compiler, Finalizer, Signal Dispatcher).
- How the OS manages processes, threads and context switches (moving a CPU from one thread to another): [Operating systems for backend engineers: kernel, system calls, processes and threads](/en/posts/he-dieu-hanh-kernel-process-thread).
- "Listening to music while browsing and downloading a file" is really three **processes**. A proper thread example: inside **one** JVM, each HTTP request is handled by one of Tomcat's threads.
- I/O-bound: more threads keep the CPU busy. Sending email and exporting a report are typical slow work. A race condition is corrupted shared data; a deadlock is waiting on each other forever.
::::

::::deep[Creating threads: `extends Thread` and `implements Runnable`]
Separate "the work" (`Runnable`, or `Callable` when you need a result) from "the worker" (`Thread` or an executor); only `start()` creates a new thread.

**`extends Thread` and `implements Runnable`**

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

**Two threads interleaving**

`main` prints its line before either thread because `start()` returns immediately. The order between the two threads is up to the OS; to wait for one, use `join()` (section 4).
::::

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

::::deep[`Callable` and `Future`: when you need a result]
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
::::

::::deep[`start()` vs `run()`: the demo and the trap]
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
::::

::::deep[More on Runnable, Callable and start]
- `Runnable.run()` returns nothing and can't throw checked exceptions. You can't pass a Callable to `new Thread(...)`.
- To chain async steps, use `CompletableFuture`; a plain `Future` only has a blocking `get()`. Chaining steps, combining results, errors and timeouts are in [part 4](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo).
- `extends Thread`: every run needs a new thread. Rule of thumb: write tasks as `Runnable`/`Callable` and let an `ExecutorService` (or the framework) pick the thread.
- Only `thread.start()` asks the JVM to create a new OS thread and call `run()` on it. Calling `run()` fails silently, just slower; the printed name may also be the caller's thread name.
- A `Thread` object can be `start()`ed **only once**; to run again, create a new thread, or better, submit the task to an executor.
::::

::::deep[The six thread states in a table]
There is no RUNNING, I/O is still RUNNABLE, and BLOCKED is only for `synchronized`.

| State | Meaning | How a thread gets there |
| --- | --- | --- |
| `NEW` | Object created, not started yet | `new Thread(...)` |
| `RUNNABLE` | Running **or** ready to run, waiting for the OS to give it a CPU | `start()` |
| `BLOCKED` | Waiting to enter a `synchronized` block whose monitor another thread holds | Contended `synchronized` |
| `WAITING` | Waiting indefinitely until another thread wakes it up | `wait()`, `join()`, `LockSupport.park()` (which is also how `ReentrantLock.lock()` waits) |
| `TIMED_WAITING` | Like WAITING, but with a time limit | `sleep(ms)`, `wait(ms)`, `join(ms)`, `parkNanos` |
| `TERMINATED` | `run()` has finished (normally or with an exception) | End of `run()` |

A thread blocked on I/O (socket, file) reports `RUNNABLE` because it's in native code: in a thread dump, don't assume "RUNNABLE = burning CPU". A thread waiting on a `ReentrantLock` shows `WAITING`.
::::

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

::::deep[`sleep`, `join`, `wait` and `interrupt`: table, demo, trap]
`sleep` pauses the current thread, `join` waits for another to finish; the only way to stop a thread is `interrupt()`, and the other thread has to cooperate.

| Method | What to remember |
| --- | --- |
| `Thread.sleep(ms)` | Does **not release** any locks it holds |
| `t.join()` / `t.join(ms)` | Once it returns, everything `t` wrote is visible (happens-before, [part 2](/en/posts/race-condition-volatile-deadlock)) |
| `obj.wait()` / `obj.notifyAll()` | You must hold the monitor; `wait()` **releases** it; new code uses `BlockingQueue`, `CountDownLatch`, `CompletableFuture` |

**Interruption: the only polite way to stop a thread**

`Thread.stop()` could abort a thread mid-update and corrupt data: since JDK 20 it only throws `UnsupportedOperationException`, and JDK 26 removed it. A calls `b.interrupt()` to set B's **interrupt flag**; B checks it and stops itself.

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
::::

::::deep[More on interruption]
- Java has no safe way to "kill" a thread: `Thread.stop()` could abort mid-update. Stopping is **cooperative** instead.
- When `sleep`/`wait`/`poll` throws `InterruptedException` and the `catch` only logs and carries on, the "please stop" signal is gone. A `while (!isInterrupted())` loop then keeps going. Option 1 lets the caller decide; option 2 is for when you can't rethrow (for example inside `Runnable.run()`).
- Never wrap it in a `RuntimeException` without restoring the flag.
- `wait()`/`notifyAll()` are the low-level wait/wake-up on `obj`'s monitor.
::::

## 5. Working with AI

**Key idea:** AI writes thread code that runs right away; what it tends to miss is the stop path, the timeouts and places that synchronise with `sleep`.

**Give to the AI:** a demo that produces all six states, a shutdown test for a worker, a summary of a 500-thread dump grouped by state and stack trace.

**Check yourself in AI-written code:**

- [ ] No `new Thread(...)` on the request path; threads come from a bounded executor.
- [ ] Every `catch (InterruptedException e)` either rethrows or calls `Thread.currentThread().interrupt()`.
- [ ] No wrapping `InterruptedException` in a `RuntimeException` without restoring the flag.
- [ ] No `run()` where parallel execution was intended.
- [ ] Tests don't wait with `Thread.sleep`; they use `join`, `CountDownLatch`, `Future.get(timeout)`.
- [ ] `Future.get()` always has a timeout; blocking I/O has a read timeout.
- [ ] Threads are named so the thread dump is readable.

**Sample prompt:**

```text
Here is a worker reading a BlockingQueue, running in a pod with 30 seconds to shut down.
1. List every place it can block (poll, take, sleep, I/O) and how each reacts to an interrupt.
2. Point out every catch of InterruptedException that loses the interrupt flag.
3. Write a JUnit test: call shutdownNow(); awaitTermination(2s) must return true.
Don't change the code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** practise reading and judgement: review an AI-written worker, read a thread dump, review a flaky test.

### Exercise 1: Review the "clean shutdown" worker an AI wrote

An AI produced the worker below, described as "stops cleanly on `shutdownNow()`". On every deploy the pod is killed after 30 seconds. Find the bug, name a test that proves it, then fix it.

```java
public void run() {
    while (true) {
        try {
            String job = queue.take();
            process(job);
        } catch (InterruptedException e) {
            log.warn("interrupted, continue", e);
        }
    }
}
```

::::deep[Solution to Exercise 1]
- The bug: `take()` throws `InterruptedException` **and clears the flag**; the `catch` only logs and goes back into `while (true)`, so the stop request is lost for good. The loop never checks the flag either.
- The test: submit the worker to `Executors.newSingleThreadExecutor()`, call `shutdownNow()`, then `assertTrue(pool.awaitTermination(2, TimeUnit.SECONDS))`. The current code makes it fail.
- The fix: `while (!Thread.currentThread().isInterrupted())`, and in the `catch` call `Thread.currentThread().interrupt()` then `return` (or `break`). If `process(job)` makes HTTP calls, set a read timeout, because an interrupt can't cut a classic socket read.
::::

### Exercise 2: Read a thread dump

An API slows down, p99 going from 200 ms to 30 s. CPU is at 4%. The thread dump: all 200 of 200 `http-nio-8080-exec-*` threads are `RUNNABLE`, the top of each stack is `sun.nio.ch.NioSocketImpl.read` under a call to the payment service. A colleague concludes "200 threads are burning CPU, raise the pool to 400". What's your diagnosis, what do you do in the next 15 minutes, and what's the root fix?

::::deep[Solution to Exercise 2]
- `RUNNABLE` includes threads blocked on I/O in native code; 4% CPU shows nobody is burning CPU. All 200 threads are waiting for the payment service to answer.
- Raising the pool to 400 only adds 200 more waiting threads and piles more load on the slow service.
- In 15 minutes: take 2–3 dumps a few seconds apart to confirm nothing moves, then check the payment service's dashboard. Open a circuit breaker or fail fast on the payment path to save the other APIs.
- The root fix: set connect and read timeouts on the HTTP client and cap concurrent calls to that service (a bulkhead); see [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
::::

### Exercise 3: Review a test an AI wrote

An AI wrote a test for the `StartVsRun` class (section 4) and reports "ran it 10 times, all green":

```java
Thread t = new Thread(task, "worker-1");
t.start();
assertEquals(Thread.State.RUNNABLE, t.getState());
Thread.sleep(100);           // wait for the task to finish
assertEquals(Thread.State.TERMINATED, t.getState());
t.start();                   // expecting IllegalThreadStateException
```

What's wrong with the test, and what is the correct output of the `StartVsRun` demo?

::::deep[Solution to Exercise 3]
- `getState()` right after `start()` isn't guaranteed to be `RUNNABLE`: the new thread may already be in `sleep()` or done. Green 10 times on a laptop can still be red on a slow CI machine.
- `Thread.sleep(100)` isn't synchronisation; call `t.join()` before checking for `TERMINATED`.
- Write the second `start()` as `assertThrows(IllegalThreadStateException.class, t::start)`.

This is the `StartVsRun` demo from section 2. `run()` prints `main`; `start()` prints `worker-1`; the second `start()` throws `IllegalThreadStateException` because the thread is `TERMINATED` and a `Thread` can only be started once. States: `NEW` before `start()`, `TERMINATED` after `join()`; right after `start()` you **can't predict it** reliably (see the pitfall in section 3).
::::

## Remember

- [ ] How processes and threads differ in memory, creation cost and communication.
- [ ] Concurrency vs parallelism; when more threads don't help.
- [ ] Why `run()` creates no new thread, and why a second `start()` throws.
- [ ] The six states, and why a thread waiting on I/O is still RUNNABLE.
- [ ] The two correct ways to handle `InterruptedException`.
- [ ] Write tasks as `Runnable`/`Callable` and let an executor pick the thread.
- [ ] Review AI-written multithreaded code with the checklist in section 5: stop path, timeouts, no synchronising with `sleep`.

More for the AI era: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

::::deep[References]
- [`Thread` in Java SE 20](https://docs.oracle.com/en/java/javase/20/docs/api/java.base/java/lang/Thread.html#stop()): `stop()` always throws `UnsupportedOperationException`.
- [`Thread` in Java SE 26](https://docs.oracle.com/en/java/javase/26/docs/api/java.base/java/lang/Thread.html): `stop()` is gone; the change is [JDK-8368226](https://bugs.openjdk.org/browse/JDK-8368226).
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
