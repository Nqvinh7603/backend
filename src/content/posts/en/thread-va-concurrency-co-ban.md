---
title: "Threads in Java: lifecycle, race conditions, deadlocks, ExecutorService and virtual threads"
description: "From process vs thread, start vs run, the six thread states and proper interruption to race conditions, volatile, deadlocks, thread pools, rejection policies, shutdown and Java 21 virtual threads."
date: 2026-11-17
area: concurrency
level: mid
kind: concept
series: backend-fundamentals
tags: [thread-lifecycle, race-condition, volatile, deadlock, executorservice, virtual-threads]
---

A Java backend is always doing many things at once: Tomcat serves hundreds of requests in parallel, HikariCP keeps a pool of connections, `@Scheduled` runs background jobs, a Kafka consumer polls for messages. All of that runs on **threads**. Most of the time the framework handles them for you, but when something goes wrong (a counter drifts, the app freezes, a queue grows until the JVM runs out of memory, user A sees user B's data), the person who understands threads is the one who finds the cause.

This post starts with the basics (what a thread is, how to create and control one) and moves on to what you deal with in production: race conditions, `volatile`, deadlocks, thread pools, shutting pools down, virtual threads (Java 21) and `ThreadLocal` leaks. Every demo in this post was run on JDK 21.

## 1. Processes, threads, concurrency and parallelism

A **process** is a running program. The operating system gives it its own memory (heap, code, file descriptors). Two processes can't read each other's memory; they have to talk through sockets, pipes or files.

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

The price you pay: shared data gets corrupted (race conditions), threads wait on each other forever (deadlocks), and bugs are hard to reproduce because they depend on timing. The rest of this post revolves around those three.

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

### `Callable` and `Future`: when you need a result

`Runnable.run()` returns nothing and can't throw checked exceptions. `Callable<V>.call()` returns a `V` and may `throws Exception`. You can't pass a Callable straight to `new Thread(...)`; you hand it to an `ExecutorService` (section 8) and get a `Future<V>` back:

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
- `t.join()` / `t.join(ms)`: the current thread waits for `t` to finish. Besides waiting, `join` guarantees that everything `t` wrote is visible once `join` returns (happens-before, section 6).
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

## 5. Race conditions: several threads updating one variable

```java
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.LongAdder;

public class RaceCondition {
    static final int THREADS = 4;
    static final int PER_THREAD = 1_000_000;

    static int unsafeCount = 0;

    static int syncCount = 0;
    static synchronized void syncIncrement() { syncCount++; }

    static final AtomicInteger atomicCount = new AtomicInteger();
    static final LongAdder adder = new LongAdder();

    static void runInParallel(Runnable increment) throws InterruptedException {
        List<Thread> threads = new ArrayList<>();
        for (int i = 0; i < THREADS; i++) {
            Thread t = new Thread(() -> {
                for (int j = 0; j < PER_THREAD; j++) increment.run();
            });
            threads.add(t);
            t.start();
        }
        for (Thread t : threads) t.join();
    }

    public static void main(String[] args) throws InterruptedException {
        runInParallel(() -> unsafeCount++);
        runInParallel(RaceCondition::syncIncrement);
        runInParallel(atomicCount::incrementAndGet);
        runInParallel(adder::increment);

        System.out.println("expected     = " + THREADS * PER_THREAD);
        System.out.println("unsafe       = " + unsafeCount);
        System.out.println("synchronized = " + syncCount);
        System.out.println("atomic       = " + atomicCount.get());
        System.out.println("LongAdder    = " + adder.sum());
    }
}
// expected     = 4000000
// unsafe       = 1252965   (different on every run)
// synchronized = 4000000
// atomic       = 4000000
// LongAdder    = 4000000
```

Why did almost 70% of the increments disappear? `count++` is really three steps: **read** `count` into a register, **add 1**, **write** it back. Two threads both read 10, both compute 11, both write 11: two increments, one effect. That's a **race condition**: the result depends on how the threads happen to interleave. (The [Java basics](/en/posts/java-co-ban) post mentions that `i++` isn't atomic; this is the full demo.)

Two shapes of race you'll see all the time:
- **Read-modify-write**: `count++`, `balance -= amount`, `map.put(k, map.get(k) + 1)`.
- **Check-then-act**: `if (stock > 0) stock--`, `if (!map.containsKey(k)) map.put(k, v)`, "check that the username is free, then insert". Each step may be correct on its own, but between the check and the act another thread has changed the state.

The three fixes in the demo:

- **`synchronized`**: every object has a **monitor** (intrinsic lock). Only one thread at a time can be inside a `synchronized` block on the same monitor; the others go `BLOCKED`. A `static synchronized` method locks on `RaceCondition.class`, an instance method locks on `this`. The lock is **reentrant**: the thread holding it can enter again.
- **`AtomicInteger`**: uses the CPU's **compare-and-swap (CAS)** instruction: "if the value is still 10, write 11; otherwise report failure so I can retry". Nobody blocks.
- **`LongAdder`**: splits the counter into several cells, each thread adds to its own cell, and reading sums them up. Fastest when many threads write constantly (metrics, rate counters), but `sum()` isn't an atomic snapshot.

:::tradeoff[`synchronized` vs `AtomicInteger` vs `LongAdder` for shared state]{level=mid}
- **`synchronized` (or `ReentrantLock`)**: protects **several variables at once** and whole check-then-act sequences (`if (stock > 0) stock--`). Simple and readable. The cost: threads wait for each other under heavy contention, and holding a lock across an I/O call slows everything down with it.
- **`AtomicInteger`/`AtomicLong`/`AtomicReference`**: lock-free thanks to CAS, very fast for **one variable**. Check-then-act has to be written as a CAS loop (`compareAndSet`, `updateAndGet`). You can't combine two atomics into one atomic operation.
- **`LongAdder`**: fastest when lots of threads **add**, at the cost of more memory and a non-atomic total. Great for metrics, wrong for "if there's stock left, take one".

Order of preference: don't share state at all (per-thread data or immutable objects) > a single variable, use an atomic > several variables or complex logic, use a lock > state that must be correct across multiple app instances, use a lock or constraint in the **database**, because a JVM lock means nothing across two pods.
:::

:::pitfall[`synchronized` and `ReentrantLock` don't exclude each other]{level=mid}
`synchronized (account)` uses the object's hidden monitor; `account.lock.lock()` uses a separate `ReentrantLock` object. The two mechanisms know nothing about each other. If one transfer path uses `synchronized` and another uses `ReentrantLock` on the same account, two threads can modify `balance` at the same time. While writing the demo for this post, mixing the two styles over 100,000 transfers between 5 accounts turned a total of 5,000 into 6,051.

A piece of state must be guarded by **exactly one** lock, and every read and write of that state (reads included) has to go through it. Document which lock guards which field.
:::

## 6. Visibility, `volatile` and happens-before

Race conditions aren't the only problem. There's a subtler one: **one thread writes, the other never sees it**.

```java
public class Visibility {
    static boolean running = true;           // try adding volatile

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            long spins = 0;
            while (running) {
                spins++;                         // no synchronization, no I/O
            }
            System.out.println("stopped after " + spins + " spins");
        });
        worker.start();
        Thread.sleep(1000);                      // give the JIT time to compile the loop
        running = false;
        System.out.println("main set running = false");
        worker.join(3000);
        System.out.println("worker alive after 3s? " + worker.isAlive());
        System.exit(0);
    }
}
// Without volatile: main set running = false
//                   worker alive after 3s? true      <- spins forever
// With volatile:    main set running = false
//                   stopped after 3673716389 spins
//                   worker alive after 3s? false
```

Without `volatile`, the JIT may assume `running` never changes inside the loop (nothing in it synchronizes) and hoist the read out, turning the loop into `while (true)`. CPUs also have per-core caches and store buffers. The **Java Memory Model (JMM)** only guarantees that one thread sees another thread's write if there's a **happens-before** relationship between the two actions.

The happens-before rules you'll use most:

| Rule | Meaning |
| --- | --- |
| Program order | Within one thread, an earlier statement happens-before a later one |
| Monitor | Unlocking a monitor happens-before every later lock of the **same** monitor |
| `volatile` | A write to a volatile variable happens-before every later read of it |
| `Thread.start()` | Everything before `t.start()` is visible inside thread `t` |
| `Thread.join()` | Everything thread `t` did is visible after `t.join()` returns |
| Executors, `Future` | Submitting a task happens-before it runs; the task finishing happens-before `future.get()` returns |
| Transitivity | If A hb B and B hb C, then A hb C |

Thanks to transitivity, `volatile` also "carries" ordinary variables with it: thread A writes `config = ...` and then the volatile `ready = true`; if thread B reads `ready == true`, it is guaranteed to see the new `config`. That's how the classes in `java.util.concurrent` publish data safely.

:::pitfall[`volatile` guarantees visibility, not atomicity]{level=mid}
`volatile` does two things: every write becomes visible to other threads right away, and the compiler/CPU can't reorder instructions across that read or write. It does **not** make `count++` atomic: a `volatile int count` still loses increments when several threads bump it, because read-add-write is still three steps that can interleave.

Use `volatile` for **single-writer status flags** (`running`, `shutdownRequested`) or to publish a reference to an immutable object. For counters or check-then-act, use `AtomicXxx` or a lock. Double-checked locking for a singleton also **requires** `volatile` on the instance field; otherwise another thread can see a half-constructed object.
:::

## 7. Deadlocks

A deadlock happens when threads hold locks and wait for each other's locks in a cycle, and nobody lets go.

```java
import java.lang.management.ManagementFactory;
import java.lang.management.ThreadInfo;
import java.lang.management.ThreadMXBean;

public class Deadlock {
    static final Object ORDERS = new Object();
    static final Object INVENTORY = new Object();

    static void pause() {
        try { Thread.sleep(50); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread checkout = new Thread(() -> {
            synchronized (ORDERS) {
                pause();
                synchronized (INVENTORY) { System.out.println("checkout done"); }
            }
        }, "checkout");
        Thread restock = new Thread(() -> {
            synchronized (INVENTORY) {
                pause();
                synchronized (ORDERS) { System.out.println("restock done"); }
            }
        }, "restock");
        checkout.setDaemon(true);   // so the demo can exit even though both threads are stuck
        restock.setDaemon(true);
        checkout.start();
        restock.start();
        Thread.sleep(500);

        ThreadMXBean mx = ManagementFactory.getThreadMXBean();
        long[] ids = mx.findDeadlockedThreads();
        if (ids != null) {
            for (ThreadInfo info : mx.getThreadInfo(ids)) {
                System.out.println(info.getThreadName() + " waits for " + info.getLockName()
                        + " held by " + info.getLockOwnerName());
            }
        }
    }
}
// checkout waits for java.lang.Object@78b66d36 held by restock
// restock waits for java.lang.Object@6f96c77 held by checkout
```

```mermaid
flowchart LR
  C[Thread checkout] -- holds --> O((ORDERS))
  R[Thread restock] -- holds --> I((INVENTORY))
  C -. waits for .-> I
  R -. waits for .-> O
```

A deadlock needs all **four conditions** (Coffman): mutual exclusion (a lock has a single owner), hold and wait (holding one lock while waiting for another), no preemption (nobody can take a lock away from another thread), and circular wait. Breaking **any one** of them prevents deadlock.

### Detecting it

- `jstack <pid>` or `jcmd <pid> Thread.print`: the thread dump has a built-in "Found one Java-level deadlock" section that tells you which thread holds and waits for which lock, at which line:

```text
Found one Java-level deadlock:
=============================
"checkout":
  waiting to lock monitor 0x00000076a36b50a0 (object 0x0000007010375760, a java.lang.Object),
  which is held by "restock"
"restock":
  waiting to lock monitor 0x00000076a36b5180 (object 0x0000007010375750, a java.lang.Object),
  which is held by "checkout"
...
"checkout":
	at Deadlock.lambda$main$0(Deadlock.java:17)
	- waiting to lock <0x0000007010375760> (a java.lang.Object)
	- locked <0x0000007010375750> (a java.lang.Object)
```

- In code: `ThreadMXBean.findDeadlockedThreads()` (as in the demo), which you can hook into a health check or a monitoring job.
- Symptoms in the wild: CPU near zero while requests hang, and the number of `BLOCKED` threads keeps growing. Take two or three thread dumps a few seconds apart to tell a deadlock (nothing moves) from heavy lock contention (slow progress).

**Database** deadlocks (two transactions locking rows in opposite order) work the same way; the database detects them and aborts one transaction, and the prevention idea is identical: update rows in a fixed order.

### Preventing it

```java
// Option 1: always lock in one global order (here: ascending id)
static void transferOrdered(Account from, Account to, long amount) {
    Account first = from.id < to.id ? from : to;
    Account second = first == from ? to : from;
    synchronized (first) {
        synchronized (second) {
            if (from.balance < amount) return;
            from.balance -= amount;
            to.balance += amount;
        }
    }
}

// Option 2: tryLock with a timeout; if you can't get both, release everything and retry
static boolean transferTryLock(Account from, Account to, long amount) throws InterruptedException {
    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(1);
    while (System.nanoTime() < deadline) {
        if (from.lock.tryLock(10, TimeUnit.MILLISECONDS)) {
            try {
                if (to.lock.tryLock(10, TimeUnit.MILLISECONDS)) {
                    try {
                        if (from.balance < amount) return false;
                        from.balance -= amount;
                        to.balance += amount;
                        return true;
                    } finally {
                        to.lock.unlock();
                    }
                }
            } finally {
                from.lock.unlock();
            }
        }
        Thread.sleep(ThreadLocalRandom.current().nextInt(1, 5)); // random backoff avoids livelock
    }
    return false;
}
```

Both versions ran 100,000 random transfers between 5 accounts on 8 threads: no hang, and the total stayed at 5,000. (Full code in Exercise 3.)

:::tradeoff[Fixed lock ordering vs `tryLock` with a timeout to avoid deadlocks]{level=mid}
- **Lock ordering**: every place that needs several locks takes them in the same global order (by id, by table name...). This breaks the "circular wait" condition. Simple, no runtime cost, works with `synchronized`. Hard when locks have no natural order, or when a library you don't control takes locks.
- **`tryLock(timeout)`** (`ReentrantLock`): if you can't get the next lock, release the ones you hold and retry, breaking "hold and wait". Tolerates any acquisition order and can report an error instead of hanging forever. The cost is longer code, `unlock` in `finally`, and a risk of **livelock** (both threads keep backing off and retrying in lockstep), so you need a random backoff.

Better still: design so you don't need several locks at once (keep related state in one place, hold locks briefly, never do I/O or call unknown callbacks while holding a lock).
:::

## 8. ExecutorService and thread pools

Creating a `new Thread()` per task has three problems: creating and destroying OS threads is expensive (~1 MB of stack, system calls), there's no limit (10,000 requests = 10,000 threads = out of memory or past the OS limit), and there's no central place to manage them (naming, error handling, clean shutdown). A **thread pool** keeps a set of threads plus a **queue** of tasks; `ExecutorService` is the interface you use to submit tasks and manage the pool's lifecycle.

```java
ExecutorService pool = ...;
pool.execute(runnable);                 // fire and forget
Future<T> f = pool.submit(callable);    // get the result through a Future
List<Future<T>> all = pool.invokeAll(tasks, 2, TimeUnit.SECONDS); // wait for all, with a deadline
```

### `ThreadPoolExecutor`: the real parameters

The `Executors.newXxx()` factories are just shortcuts that build a `ThreadPoolExecutor` with default settings. In production, spell them out:

```java
ThreadPoolExecutor pool = new ThreadPoolExecutor(
        2, 4,                                   // corePoolSize = 2, maximumPoolSize = 4
        30, TimeUnit.SECONDS,                   // non-core threads idle for 30s are removed
        new ArrayBlockingQueue<>(2),            // a BOUNDED queue
        named("report"),                        // ThreadFactory: name threads for logs and thread dumps
        new ThreadPoolExecutor.AbortPolicy());  // when full: throw RejectedExecutionException
```

What happens when you submit a task (this is the part most people get wrong):

1. Fewer than `core` threads → start a new thread for the task, even if other threads are idle.
2. `core` threads running → **put it in the queue**.
3. Queue **full** → start extra threads, up to `max`.
4. `max` threads and a full queue → call the **rejection policy**.

Submitting 7 slow (300 ms) tasks to the pool above:

```text
task 1 -> threads=1, queued=0
task 2 -> threads=2, queued=0
task 3 -> threads=2, queued=1
task 4 -> threads=2, queued=2
task 5 -> threads=3, queued=2
task 6 -> threads=4, queued=2
task 7 -> rejected
```

The thread factory that names threads and catches exceptions from tasks submitted with `execute`:

```java
static ThreadFactory named(String prefix) {
    AtomicInteger n = new AtomicInteger();
    return r -> {
        Thread t = new Thread(r, prefix + "-" + n.incrementAndGet());
        t.setUncaughtExceptionHandler((th, ex) ->
                System.out.println("uncaught in " + th.getName() + ": " + ex.getMessage()));
        return t;
    };
}
```

:::pitfall[`ThreadPoolExecutor` only grows beyond `core` once the queue is full]{level=senior}
Many people think a pool "scales from core up to max when it gets busy". In reality it only goes beyond `corePoolSize` when `queue.offer()` fails, i.e. when the queue is **full**. With an unbounded queue (`new LinkedBlockingQueue()` has a capacity of `Integer.MAX_VALUE`), the queue is never full, so `maximumPoolSize` **never kicks in** and the rejection policy **never runs**.

That is exactly how `Executors.newFixedThreadPool(n)` and `newSingleThreadExecutor()` are configured. When tasks arrive faster than they're processed, the queue grows silently: submitting 200,000 tasks holding 1 KB each to `newFixedThreadPool(2)` pushed the heap to ~226 MB with no error, no back-pressure, ever-growing latency for new tasks, and eventually an `OutOfMemoryError`. `newCachedThreadPool()` fails the other way: its `SynchronousQueue` holds nothing and `max = Integer.MAX_VALUE`, so a traffic spike creates thousands of threads. In production, build your own `ThreadPoolExecutor` with a bounded queue, a deliberately chosen rejection policy and named threads.
:::

### Rejection policies

| Policy | When the pool and queue are full | Use it when |
| --- | --- | --- |
| `AbortPolicy` (default) | Throws `RejectedExecutionException` to the submitter | You want a clear failure: return 503/429, record it for a retry |
| `CallerRunsPolicy` | The **submitting** thread runs the task itself | You want natural back-pressure: the submitter slows down, so it submits less |
| `DiscardPolicy` | Silently drops the new task | Almost never; work disappears and nobody knows |
| `DiscardOldestPolicy` | Drops the oldest queued task and resubmits the new one | Only the latest value matters (position updates, prices) |

:::tradeoff[Bounded queues and choosing a rejection policy]{level=senior}
An unbounded queue looks "safe" because it never rejects anything, but it only moves the failure somewhere else: latency grows without limit, then OOM, and when the pod dies every queued task (held only in RAM) is lost. A bounded queue forces you to answer "what do we do when overloaded?":

- **Abort**: fail fast; the caller gets an error and decides (return 503, push to a durable message queue for later). The clearest option and easy to monitor.
- **CallerRuns**: free back-pressure, but the submitting thread may be an HTTP request thread or an event loop (Netty, a Kafka consumer); making it run a heavy task can stall something more important.
- **Discard/DiscardOldest**: only when losing data is acceptable, and only with a metric counting dropped tasks.

Size the queue from the latency you can tolerate: with a 1,000-task queue, 50 ms per task and 10 threads, the last task waits ~5 s. If your SLA is 1 s, that queue is too long.
:::

:::pitfall[Exceptions in tasks passed to `submit()` are swallowed until someone calls `get()`]{level=mid}
With `execute(runnable)`, an exception escaping the task kills the worker thread (the pool replaces it) and reaches the `UncaughtExceptionHandler`, which by default prints the stack trace to stderr. With `submit(...)`, the exception is **caught and stored in the `Future`**: no log, no handler. If nobody calls `future.get()` (very common with fire-and-forget work that happened to use `submit`), the error vanishes completely.

What to do: for fire-and-forget work use `execute`, or `try/catch` and log inside the task; if you use `submit`/`CompletableFuture`, make sure something calls `get()`/`join()` or attaches `exceptionally`/`whenComplete`. A Spring `@Async` method returning `void` sends its errors to the `AsyncUncaughtExceptionHandler`.
:::

### Sizing a pool

There's no single right number, but there are formulas to start from and then measure:

- **CPU-bound**: `threads ≈ cores` (or +1). More just adds context switches.
- **I/O-bound**: `threads ≈ cores × (1 + wait time / compute time)`. Example: 8 cores, each task waits 90 ms on the database and computes for 10 ms: `8 × (1 + 9) = 80`.
- **Little's law**: `concurrent work = throughput × latency`. For 400 requests/s at 0.25 s each, you need about 100 in flight.
- **Downstream limits**: 200 threads calling the database through a 20-connection HikariCP pool means 180 threads waiting for a connection. The useful thread count is capped by the narrowest resource behind it (see [ORM and JPA](/en/posts/orm-va-jpa) for connection pools).

Split pools by kind of work (**bulkheads**): one pool for payment calls, one for sending email. When payments get slow they exhaust only their own pool instead of dragging email and every other request down with them. Spring's `@Scheduled` uses a single thread by default; see the [Cron jobs](/en/posts/cron-job) post.

### Shutting a pool down properly

Pool threads are **non-daemon**, so if you forget to shut a pool down the JVM can't exit (main is done, but the process stays alive). When the app stops, give running tasks a chance to finish, but don't wait forever:

```java
static void shutdownGracefully(ExecutorService pool) {
    pool.shutdown();                                   // stop accepting new tasks; queued ones still run
    try {
        if (!pool.awaitTermination(30, TimeUnit.SECONDS)) {
            List<Runnable> neverRan = pool.shutdownNow(); // interrupt running tasks, return the ones that never ran
            log.warn("{} tasks dropped on shutdown", neverRan.size());
            if (!pool.awaitTermination(10, TimeUnit.SECONDS)) {
                log.error("pool did not terminate");
            }
        }
    } catch (InterruptedException e) {
        pool.shutdownNow();
        Thread.currentThread().interrupt();
    }
}
```

- `shutdown()`: no new tasks (further submissions get rejected); queued tasks still run.
- `shutdownNow()`: interrupts running threads and returns the tasks that never started. Tasks only really stop if they respect interruption (section 4).
- In Spring, the executor is a bean (`ThreadPoolTaskExecutor`), so it's shut down with the context; set `spring.task.execution.shutdown.await-termination=true` and an `await-termination-period` so running tasks get time to finish during a deploy.

:::til[`ExecutorService` works with try-with-resources since Java 19]{level=mid}
Since Java 19, `ExecutorService` extends `AutoCloseable`. The default `close()` calls `shutdown()`, waits for all tasks to finish (with no timeout), and if the waiting thread is interrupted it calls `shutdownNow()`. So for short-lived work inside one method you can write:

`try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) { ... }`

When the block exits, every task is done and you can't forget to shut the pool down. For pools that live as long as the app, you still need a shutdown strategy with a timeout: `shutdown` + `awaitTermination` + `shutdownNow`.
:::

## 9. Virtual threads (Java 21)

A traditional thread (**platform thread**) is a thin wrapper around an **OS thread**: ~1 MB of stack, slow to create, and the OS can only handle a few thousand of them. In a thread-per-request server, a thread waiting 100 ms on the database keeps that OS thread occupied doing nothing. That's why people moved to reactive code (WebFlux) to serve many connections, at the cost of code that's harder to read and debug.

A **virtual thread** (JEP 444, final in Java 21) is a thread managed by the **JVM**. It's very light (its stack lives on the heap and starts at a few hundred bytes to a few KB). The JVM runs virtual threads on a small set of **carrier threads** (a `ForkJoinPool` with one thread per core by default). When a virtual thread blocks (sleep, socket, `BlockingQueue`, `ReentrantLock`), the JVM **unmounts** it from its carrier, parks its stack on the heap, and lets the carrier run another virtual thread. When the I/O completes, it's mounted on some carrier and continues. You keep writing plain, sequential, blocking code.

```java
import java.time.Duration;
import java.util.concurrent.*;
import java.util.stream.IntStream;

public class VirtualThreads {
    static int callRemote(int i) {
        try { Thread.sleep(Duration.ofSeconds(1)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return i;
    }

    static long run(ExecutorService executor, int tasks) throws Exception {
        long start = System.nanoTime();
        try (executor) {
            var futures = IntStream.range(0, tasks).mapToObj(i -> executor.submit(() -> callRemote(i))).toList();
            for (var f : futures) f.get();
        }
        return Duration.ofNanos(System.nanoTime() - start).toMillis();
    }

    public static void main(String[] args) throws Exception {
        int tasks = 10_000;
        System.out.println("platform pool(200): " + run(Executors.newFixedThreadPool(200), tasks) + " ms");
        System.out.println("virtual per task : " + run(Executors.newVirtualThreadPerTaskExecutor(), tasks) + " ms");
    }
}
// platform pool(200): 50210 ms
// virtual per task : 1050 ms
```

10,000 tasks that each wait 1 second on I/O: a pool of 200 platform threads needs 50 rounds (50 s); 10,000 virtual threads all wait at once and finish in ~1 s. To create virtual threads: `Thread.ofVirtual().start(r)`, `Thread.startVirtualThread(r)`, or `Executors.newVirtualThreadPerTaskExecutor()`. In Spring Boot 3.2+, `spring.threads.virtual.enabled=true` makes Tomcat and `@Async` use virtual threads.

Virtual threads do **not** make code run faster. They raise **throughput** for work that waits a lot, they don't lower the **latency** of each task, and they don't help CPU-bound work (you still have the same number of cores).

:::tradeoff[Platform thread pools vs virtual threads]{level=senior}
- **Platform thread pool**: a limited number of threads (tens to hundreds); the pool both reuses threads and acts as a natural **concurrency limit**. Fits **CPU-bound** work (size it to the core count), code that does I/O inside `synchronized` on Java 21–23, and native/JNI-heavy code.
- **Virtual threads**: one thread per task, millions are fine. Fits **I/O-bound work with high concurrency** (servers calling databases and HTTP services, fan-out to many services), and keeps readable blocking code instead of reactive pipelines.

What you have to unlearn with virtual threads:
- **Don't pool them.** They're cheap; create one per task. A fixed-size pool of virtual threads throws away the whole benefit.
- **Limit concurrency with a `Semaphore`**, not with pool size. With no pool holding them back, 10,000 virtual threads will all hit a database that has 20 connections, or blow through an external API's rate limit.
- **Go easy on heavy `ThreadLocal`s**: a million threads with a per-thread cache means a million caches. `ScopedValue` (final in Java 25) is the alternative for passing context.
:::

### Pinning

A virtual thread gets **pinned** to its carrier (it can't unmount when it blocks) in two cases: while running inside a `synchronized` block (Java 21–23), or while inside a native/JNI frame. While pinned, every blocking call holds a carrier hostage, and there are only as many carriers as cores:

```java
static void blockingCallInsideSynchronized() {
    Object perTaskMonitor = new Object();
    synchronized (perTaskMonitor) {          // Java 21-23: the virtual thread is pinned to its carrier
        try { Thread.sleep(Duration.ofMillis(100)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}

static void blockingCallInsideReentrantLock() {
    ReentrantLock lock = new ReentrantLock();
    lock.lock();
    try {
        try { Thread.sleep(Duration.ofMillis(100)); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    } finally {
        lock.unlock();
    }
}
// 1,000 virtual threads, 10-core machine, JDK 21:
// synchronized  : 10394 ms   (only 10 at a time: 100 rounds x 100 ms)
// ReentrantLock : 108 ms
```

Each task uses its **own** monitor, so there's no contention at all, and yet the `synchronized` version is almost 100 times slower, purely because the 10 carriers are pinned. On JDK 21–23, run with `-Djdk.tracePinnedThreads=short` to have the JVM print where pinning happens (`reason:MONITOR` plus the line of code), or enable the JFR event `jdk.VirtualThreadPinned`. The fix: replace `synchronized` around I/O with `ReentrantLock`, or upgrade the JDK.

:::til[Java 24 removes pinning for `synchronized` (JEP 491)]{level=senior}
On Java 21–23, a virtual thread that blocks inside a `synchronized` block is pinned to its carrier thread; many libraries (JDBC drivers, HTTP clients, connection pools) use `synchronized`, so an app with virtual threads enabled could stall once the few carriers were pinned. Since **Java 24** (JEP 491), a virtual thread can release its carrier when it blocks or calls `wait()` inside `synchronized`, so the advice "replace every `synchronized` with `ReentrantLock`" is no longer needed. Pinning still happens through native/JNI code (and a few rare cases such as class initializers). If you're serious about virtual threads in production, run on the **Java 25** LTS rather than 21. The `jdk.tracePinnedThreads` flag was also removed in 24; use the JFR event `jdk.VirtualThreadPinned`.
:::

## 10. ThreadLocal and leaks in thread pools

`ThreadLocal<T>` gives each thread its own copy of a value. Frameworks use it heavily: `SecurityContextHolder` (the logged-in user), `TransactionSynchronizationManager` (the current transaction), the logging MDC (trace id). The problem: in a pool, a thread **doesn't die** when its task finishes, so the old value is still there when the next task runs on that same thread.

```java
import java.util.concurrent.*;

public class ThreadLocalLeak {
    static final ThreadLocal<String> CURRENT_USER = new ThreadLocal<>();

    static void handle(String user) {
        if (user != null) CURRENT_USER.set(user);       // anonymous requests don't set it
        System.out.println("request by " + user + " -> audit as " + CURRENT_USER.get());
    }

    static void handleSafely(String user) {
        try {
            if (user != null) CURRENT_USER.set(user);
            System.out.println("request by " + user + " -> audit as " + CURRENT_USER.get());
        } finally {
            CURRENT_USER.remove();
        }
    }

    public static void main(String[] args) throws Exception {
        try (ExecutorService pool = Executors.newSingleThreadExecutor()) {
            pool.submit(() -> handle("alice")).get();
            pool.submit(() -> handle(null)).get();      // the reused thread still carries "alice"
            System.out.println("--- with remove() ---");
            pool.submit(() -> handleSafely("bob")).get();
            pool.submit(() -> handleSafely(null)).get();
        }
    }
}
// request by alice -> audit as alice
// request by null -> audit as alice      <- an anonymous request audited as alice
// --- with remove() ---
// request by bob -> audit as bob
// request by null -> audit as null
```

:::pitfall[A `ThreadLocal` without `remove()` in a thread pool leaks data between requests]{level=senior}
Pool threads are reused for other tasks, so a `ThreadLocal` value that was `set` but never removed "survives" into the next task. Two kinds of damage:
- **Wrong data / security**: the next request reads the previous request's user, tenant or trace id (an anonymous request gets audited under someone else's name).
- **Memory leaks**: `ThreadLocalMap` holds keys as weak references but **values as strong references**; pool threads live as long as the app, so the value (sometimes a whole cache) is never collected. In old app servers the value pinned the webapp's classloader, and a few redeploys exhausted Metaspace.

Rule: wherever you `set`, `remove()` in a `finally` right there. When you hand MDC/SecurityContext over to another executor, use Spring's `TaskDecorator` to copy the context in and clean it up after the task. A new thread does **not** inherit the ThreadLocals of the thread that created it.
:::

## Exercises

### Exercise 1: Predict the output and the states

The task (paraphrased): some code creates a thread, calls `run()`, then `start()`, then `start()` again after `join()`, printing the thread name inside the task and the thread state at each step. Predict the output.

Solution: this is the `StartVsRun` demo from section 2. `run()` prints `main`; `start()` prints `worker-1`; the second `start()` throws `IllegalThreadStateException` because the thread is `TERMINATED` and a `Thread` can only be started once. For the states: `NEW` before `start()`, `TERMINATED` after `join()`; right after `start()` you **can't predict it** reliably (see the pitfall in section 3).

### Exercise 2: A limited-stock sale

The task: a flash sale has 100 items and 10,000 buy requests arrive at once on 16 threads. Write `buy()` returning `true` when the purchase succeeds. Never sell more than 100.

The usual mistake: using an `AtomicInteger` but splitting `get()` and `decrementAndGet()`. Each step is atomic; the check-then-act as a whole is not:

```java
boolean buy() {                       // WRONG
    if (left.get() > 0) {
        sleepQuietly();               // simulate a bit of work between check and act
        left.decrementAndGet();
        return true;
    }
    return false;
}
```

Two correct solutions:

```java
// Lock-free: a CAS loop
boolean buy() {
    while (true) {
        int current = left.get();
        if (current == 0) return false;
        if (left.compareAndSet(current, current - 1)) return true;
    }
}

// Lock-based: simple, and easy to extend when several fields must change together
synchronized boolean buy() {
    if (left == 0) return false;
    left--;
    return true;
}
```

Test run (with a `CountDownLatch` as a "starting gun" so every thread starts at the same moment):

```text
naive  sold=114 left=-14
cas    sold=100 left=0
locked sold=100
```

Senior note: when the app runs as several instances, stock has to be decremented in the **database** (`UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0`, then check the affected row count) or with Redis `DECR`; a JVM lock only protects one process.

### Exercise 3: Money transfers without deadlock

The task: 5 accounts with 1,000 each. Run 100,000 random transfers on 8 threads. Requirements: no deadlock, and the total is always 5,000. Write two versions: lock ordering and `tryLock`.

```java
import java.util.concurrent.*;
import java.util.concurrent.locks.ReentrantLock;

public class Transfer {
    static final class Account {
        final long id;
        long balance;
        final ReentrantLock lock = new ReentrantLock();
        Account(long id, long balance) { this.id = id; this.balance = balance; }
    }

    // transferOrdered and transferTryLock: as in section 7

    public static void main(String[] args) throws Exception {
        run(false);
        run(true);
    }

    static void run(boolean useTryLock) throws Exception {
        Account[] accounts = new Account[5];
        for (int i = 0; i < accounts.length; i++) accounts[i] = new Account(i, 1_000);

        try (ExecutorService pool = Executors.newFixedThreadPool(8)) {
            for (int i = 0; i < 100_000; i++) {
                pool.submit(() -> {
                    var rnd = ThreadLocalRandom.current();
                    Account a = accounts[rnd.nextInt(accounts.length)];
                    Account b = accounts[rnd.nextInt(accounts.length)];
                    if (a == b) return null;
                    if (useTryLock) transferTryLock(a, b, rnd.nextInt(1, 50));
                    else transferOrdered(a, b, rnd.nextInt(1, 50));
                    return null;
                });
            }
        }
        long total = 0;
        for (Account a : accounts) total += a.balance;
        System.out.println((useTryLock ? "tryLock" : "ordered") + " total = " + total + " (expected 5000)");
    }
}
// ordered total = 5000 (expected 5000)
// tryLock total = 5000 (expected 5000)
```

Three things to notice: the lambda is a `Callable` (it has `return null`) so it may throw the `InterruptedException` from `tryLock`; reading `balance` after the pool is closed is safe thanks to the happens-before edge of `close()`/`awaitTermination`; and the two versions must **not** be mixed on the same accounts in one run (see the pitfall about `synchronized` and `ReentrantLock` in section 5). To see the deadlock for yourself, change `transferOrdered` to lock `from` then `to` without ordering: the program hangs and `jstack` reports "Found one Java-level deadlock".

### Exercise 4: Fetching prices in parallel with a limit and a deadline

The task: you have 100 product ids and a `fetchPrice(id)` function that calls a supplier API, takes 100–300 ms, sometimes fails, and very rarely hangs. The supplier allows at most 10 concurrent requests. Fetch prices for all 100 ids, the whole batch must finish within 4 seconds, and return the successes plus the failures (with a reason).

```java
record Result(Map<Integer, Long> prices, Map<Integer, String> failures) {}

static Result fetchAll(List<Integer> ids, int maxConcurrent, long timeoutMs) throws InterruptedException {
    Semaphore permits = new Semaphore(maxConcurrent);
    List<Callable<Long>> tasks = ids.stream().<Callable<Long>>map(id -> () -> {
        permits.acquire();
        try {
            return fetchPrice(id);
        } finally {
            permits.release();
        }
    }).toList();

    Map<Integer, Long> prices = new TreeMap<>();
    Map<Integer, String> failures = new TreeMap<>();
    try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
        // invokeAll with a timeout: unfinished tasks are cancel(true)-ed when time runs out
        List<Future<Long>> futures = executor.invokeAll(tasks, timeoutMs, TimeUnit.MILLISECONDS);
        for (int i = 0; i < ids.size(); i++) {
            Future<Long> f = futures.get(i);
            switch (f.state()) {                                          // Java 19+
                case SUCCESS -> prices.put(ids.get(i), f.resultNow());
                case FAILED -> failures.put(ids.get(i), f.exceptionNow().getMessage());
                case CANCELLED -> failures.put(ids.get(i), "timeout");
                case RUNNING -> throw new AssertionError("invokeAll returns only finished futures");
            }
        }
    }
    return new Result(prices, failures);
}
// ok=94 failed=6 maxInFlight=10 took=4006 ms
// {17=supplier error for 17, 34=supplier error for 34, 42=timeout, 51=..., 68=..., 85=...}
```

Why it works: one virtual thread per request, and `Semaphore(10)` is the real concurrency limit (measured peak: 10 requests in flight). `invokeAll` with a timeout returns when every task is done or the deadline passes; unfinished tasks are `cancel(true)`-ed, so their threads get interrupted and leave `sleep`. `Future.state()`, `resultNow()` and `exceptionNow()` (Java 19) let you classify results without try/catch. One failure doesn't spoil the batch. With platform threads instead, use `Executors.newFixedThreadPool(10)` and drop the semaphore, because then the pool size is the limit.

### Exercise 5: Sizing a pool

The task: a service runs on an 8-core machine. (a) An image-resizing job, purely CPU. (b) Each request spends 40 ms waiting on the database and 10 ms of CPU; HikariCP has 30 connections. Pick the thread counts.

Solution:
- (a) CPU-bound: 8 threads (or 9). More only adds context switching.
- (b) By the formula: `8 × (1 + 40/10) = 40` threads. But there are only 30 connections, so thread 31 onwards just waits for a connection; use about 30 threads for the database work, a bounded queue, and measure under real load (CPU, connection wait time in Hikari's metrics, p99 latency). Going higher means growing the connection pool, which is limited on the database side too.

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

:::interview[What is a race condition, and how do you fix `count++` on a shared variable?]{level=mid}
The result depends on how threads interleave. `count++` is read-add-write, so two threads that read the same value lose an increment. Fix it with `AtomicInteger.incrementAndGet()` (CAS), `LongAdder` (many writers, e.g. metrics), or `synchronized`/a lock when you need to protect several variables or a whole check-then-act sequence. `volatile` doesn't fix it.
:::

:::interview[What does `volatile` guarantee, and what doesn't it?]{level=mid}
It guarantees **visibility** (once written, other threads read the new value) and **ordering** (no reordering across the volatile access; a volatile write happens-before later reads). It does not guarantee **atomicity** for multi-step operations. Use it for stop flags, publishing references to immutable objects, and double-checked locking.
:::

:::interview[How should you handle `InterruptedException`?]{level=mid}
Either rethrow it (`throws InterruptedException`), or, if you can't, call `Thread.currentThread().interrupt()` to restore the flag (the blocking method cleared it when it threw) and stop what you're doing. Never swallow it with an empty `catch` or just a log line, because then `shutdownNow()` and `Future.cancel(true)` can't stop the task.
:::

:::interview[How do `execute()` and `submit()` behave when the task throws?]{level=mid}
`execute(Runnable)` returns nothing; the exception kills the worker thread, goes to the `UncaughtExceptionHandler` (stderr by default), and the pool creates a replacement thread. `submit(...)` returns a `Future`; the exception is stored in it and only surfaces when you call `get()` (as an `ExecutionException`). If nobody calls `get()`, the error is lost.
:::

:::interview[How do you choose the size of a thread pool?]{level=mid}
CPU-bound: roughly the number of cores. I/O-bound: cores × (1 + wait time / compute time), or Little's law (concurrency = throughput × latency). Then cap it by downstream resources (database connection pool, API rate limits) and measure under real load. Split pools by kind of work (bulkheads) so one slow dependency doesn't take the whole app down.
:::

### Senior

:::interview[Why shouldn't you use `Executors.newFixedThreadPool` or `newCachedThreadPool` in production?]{level=senior}
`newFixedThreadPool` and `newSingleThreadExecutor` use an unbounded `LinkedBlockingQueue`: under overload the queue grows until OOM, there's no back-pressure, and `maximumPoolSize` and the rejection policy never take effect (the pool only grows past core when the queue is full). `newCachedThreadPool` has a max of `Integer.MAX_VALUE`, so a spike spawns thousands of threads. Build your own `ThreadPoolExecutor` with a bounded queue, a deliberate rejection policy (Abort to fail fast, CallerRuns for back-pressure), a naming ThreadFactory, and metrics for queue size and rejected tasks.
:::

:::interview[What is a deadlock, and how do you detect and prevent it?]{level=senior}
Threads hold locks and wait for each other's locks in a cycle. It needs all four Coffman conditions: mutual exclusion, hold and wait, no preemption, circular wait. Detect it with `jstack`/`jcmd Thread.print` (which prints "Found one Java-level deadlock"), `ThreadMXBean.findDeadlockedThreads()`, or the symptom of low CPU with hanging requests. Prevent it with a global lock order, `tryLock` with a timeout plus backoff, short critical sections with no I/O or foreign callbacks inside, and by avoiding the need for several locks at once.
:::

:::interview[What do virtual threads help with, what don't they help with, and what are the traps?]{level=senior}
They raise throughput for I/O-bound work with high concurrency while keeping sequential blocking code: the JVM unmounts a virtual thread from its carrier when it blocks. They don't help CPU-bound work and don't reduce per-request latency. Traps: pinning when blocking inside `synchronized` (Java 21–23, fixed in 24 by JEP 491) or native code; never pool them, and limit concurrency with a `Semaphore` so you don't overwhelm the database or downstream APIs; heavy `ThreadLocal`s multiply with the thread count, so consider `ScopedValue`.
:::

:::interview[How does `ThreadLocal` cause leaks in a thread pool?]{level=senior}
Pool threads are reused, so a value that was `set` and never removed carries over to the next task: wrong data (the next request sees the previous request's user or tenant) and memory leaks (the value is a strong reference in the `ThreadLocalMap` of a thread that lives forever; in app servers it can also pin a classloader). Always `remove()` in `finally`; when passing context (MDC, SecurityContext) to another executor, use a `TaskDecorator` to copy it in and clean up afterwards.
:::

:::interview[What is happens-before? Name a few important happens-before relationships.]{level=senior}
It's the Java Memory Model's rule: if A happens-before B, everything A wrote is visible to B and the two can't be reordered past each other. Without it, another thread may see stale values or even a half-constructed object. The main ones: program order within a thread; unlocking a monitor → a later lock of the same monitor; a volatile write → a later read; `Thread.start()` → code in that thread; code in a thread → `join()` returning; submitting a task to an executor → the task running; a task completing → `Future.get()` returning; and transitivity.
:::

## Useful phrases for interviews

- "Concurrency is about structuring a program to deal with many things at once; parallelism is about actually running them at the same time on several cores."
- "`count++` looks like one operation, but it's a read, an add and a write, so concurrent increments get lost."
- "`volatile` gives you visibility and ordering, but not atomicity; for counters I'd reach for `AtomicInteger` or `LongAdder`."
- "Interruption is cooperative: if I can't rethrow `InterruptedException`, I restore the interrupt flag so the caller still knows."
- "I never use `Executors.newFixedThreadPool` in production because its queue is unbounded; I'd rather reject work visibly than run out of memory silently."
- "The pool only grows past its core size once the queue is full, which surprises a lot of people."
- "To diagnose a hang, I'd take a few thread dumps a few seconds apart; `jstack` even reports Java-level deadlocks for you."
- "We avoid deadlocks by always acquiring locks in a consistent order, for example by account id."
- "Virtual threads improve throughput for I/O-bound work, not latency, and you limit concurrency with a semaphore instead of a pool."
- "Anything we put in a `ThreadLocal` gets removed in a `finally` block, because pool threads are reused across requests."

---

Notes based on the Hỏi Dân IT Java Core material plus my own research, rewritten in my own words.
