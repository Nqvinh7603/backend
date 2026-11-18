---
title: "Java concurrency: race conditions, volatile and deadlocks"
description: "Why count++ loses increments, synchronized vs AtomicInteger vs LongAdder, visibility and happens-before with volatile, and deadlocks: detecting them with thread dumps and preventing them."
date: 2026-11-17
area: concurrency
level: mid
kind: concept
series: backend-fundamentals
tags: [race-condition, synchronized, atomic, volatile, happens-before, deadlock]
---

> **Threads and concurrency in Java** series: [1. Creating threads and the lifecycle](/en/posts/thread-va-concurrency-co-ban) · **2. Race conditions, volatile, deadlocks** · [3. ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread)

Part 1 showed how to create and control threads. The real trouble starts when threads **share data**: a counter drifts, one thread never sees another thread's change, or two threads wait for each other forever. This part covers exactly those three problems: race conditions (and three ways to fix them: `synchronized`, `AtomicInteger`, `LongAdder`), visibility with `volatile` and happens-before, and deadlocks: how to spot one in a thread dump and how to prevent it.

Read [part 1](/en/posts/thread-va-concurrency-co-ban) first, especially the `BLOCKED` state and `join()`. Every demo was run on JDK 21.

## 1. Race conditions: several threads updating one variable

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

Races are not limited to threads inside one JVM. A cache and a database are two stores with no shared transaction, so a writer deleting a cache key while a slow reader refills it with the old value is also a check-then-act race. [Cache-aside and keeping the cache consistent with the database](/en/posts/cache-aside-va-invalidation) walks through each interleaving that causes stale data with sequence diagrams and shows how to close the gap (delete after commit, TTL, versions, leases).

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

## 2. Visibility, `volatile` and happens-before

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

## 3. Deadlocks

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

Both versions ran 100,000 random transfers between 5 accounts on 8 threads: no hang, and the total stayed at 5,000. (Full code in Exercise 2.)

:::tradeoff[Fixed lock ordering vs `tryLock` with a timeout to avoid deadlocks]{level=mid}
- **Lock ordering**: every place that needs several locks takes them in the same global order (by id, by table name...). This breaks the "circular wait" condition. Simple, no runtime cost, works with `synchronized`. Hard when locks have no natural order, or when a library you don't control takes locks.
- **`tryLock(timeout)`** (`ReentrantLock`): if you can't get the next lock, release the ones you hold and retry, breaking "hold and wait". Tolerates any acquisition order and can report an error instead of hanging forever. The cost is longer code, `unlock` in `finally`, and a risk of **livelock** (both threads keep backing off and retrying in lockstep), so you need a random backoff.

Better still: design so you don't need several locks at once (keep related state in one place, hold locks briefly, never do I/O or call unknown callbacks while holding a lock).
:::

The four Coffman conditions apply in exactly the same way to database locks: the post on [optimistic or pessimistic locking](/en/posts/optimistic-va-pessimistic-locking) shows how to break each one with InnoDB (lock in id order, take all locks in one statement, the deadlock detector). Note that `synchronized` only locks within one JVM, so it can't protect data shared in a database when you run several instances.

## Exercises

### Exercise 1: A limited-stock sale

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

### Exercise 2: Money transfers without deadlock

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

    // transferOrdered and transferTryLock: as in section 3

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

Three things to notice: the lambda is a `Callable` (it has `return null`) so it may throw the `InterruptedException` from `tryLock`; reading `balance` after the pool is closed is safe thanks to the happens-before edge of `close()`/`awaitTermination`; and the two versions must **not** be mixed on the same accounts in one run (see the pitfall about `synchronized` and `ReentrantLock` in section 1). To see the deadlock for yourself, change `transferOrdered` to lock `from` then `to` without ordering: the program hangs and `jstack` reports "Found one Java-level deadlock".

## Interview questions

### Junior

:::interview[How does `synchronized` work?]{level=junior}
Every object has a **monitor** (an intrinsic lock). Only one thread at a time can be inside a `synchronized` block on the same monitor; any other thread trying to enter is `BLOCKED`. An instance method locks on `this`, a `static synchronized` method on the `Class` object. The lock is reentrant (the holder can enter again) and is released even when the block exits with an exception. Besides mutual exclusion, an unlock happens-before the next lock of the same monitor, so whatever was written inside the block is visible to the next thread.
:::

### Mid

:::interview[What is a race condition, and how do you fix `count++` on a shared variable?]{level=mid}
The result depends on how threads interleave. `count++` is read-add-write, so two threads that read the same value lose an increment. Fix it with `AtomicInteger.incrementAndGet()` (CAS), `LongAdder` (many writers, e.g. metrics), or `synchronized`/a lock when you need to protect several variables or a whole check-then-act sequence. `volatile` doesn't fix it.
:::

:::interview[What does `volatile` guarantee, and what doesn't it?]{level=mid}
It guarantees **visibility** (once written, other threads read the new value) and **ordering** (no reordering across the volatile access; a volatile write happens-before later reads). It does not guarantee **atomicity** for multi-step operations. Use it for stop flags, publishing references to immutable objects, and double-checked locking.
:::

:::interview[Why does `if (left.get() > 0) left.decrementAndGet()` still oversell, even with an `AtomicInteger`?]{level=mid}
Each call is atomic, but the **check-then-act** pair isn't: several threads see `left == 1`, all pass the `if`, then all decrement, and stock goes negative. Fix it with a CAS loop (`compareAndSet(current, current - 1)` only succeeds if nobody changed the value in between), with a conditional `updateAndGet`, or by putting both the check and the decrement inside one `synchronized` block.
:::

### Senior

:::interview[What is a deadlock, and how do you detect and prevent it?]{level=senior}
Threads hold locks and wait for each other's locks in a cycle. It needs all four Coffman conditions: mutual exclusion, hold and wait, no preemption, circular wait. Detect it with `jstack`/`jcmd Thread.print` (which prints "Found one Java-level deadlock"), `ThreadMXBean.findDeadlockedThreads()`, or the symptom of low CPU with hanging requests. Prevent it with a global lock order, `tryLock` with a timeout plus backoff, short critical sections with no I/O or foreign callbacks inside, and by avoiding the need for several locks at once.
:::

:::interview[What is happens-before? Name a few important happens-before relationships.]{level=senior}
It's the Java Memory Model's rule: if A happens-before B, everything A wrote is visible to B and the two can't be reordered past each other. Without it, another thread may see stale values or even a half-constructed object. The main ones: program order within a thread; unlocking a monitor → a later lock of the same monitor; a volatile write → a later read; `Thread.start()` → code in that thread; code in a thread → `join()` returning; submitting a task to an executor → the task running; a task completing → `Future.get()` returning; and transitivity.
:::

:::interview[The app runs 3 instances. Does `synchronized` prevent overselling stock?]{level=senior}
No. A JVM lock only works within one process; three pods means three unrelated monitors. An invariant shared across instances has to be enforced where the state is shared: `UPDATE ... SET stock = stock - 1 WHERE id = ? AND stock > 0` and then check the affected row count, a row lock (`SELECT ... FOR UPDATE`), optimistic locking with a version column, or an atomic `DECR` in Redis. A JVM lock can still reduce contention inside one instance, but it isn't the final guarantee.
:::

## Useful phrases for interviews

- "`count++` looks like one operation, but it's a read, an add and a write, so concurrent increments get lost."
- "`volatile` gives you visibility and ordering, but not atomicity; for counters I'd reach for `AtomicInteger` or `LongAdder`."
- "To diagnose a hang, I'd take a few thread dumps a few seconds apart; `jstack` even reports Java-level deadlocks for you."
- "We avoid deadlocks by always acquiring locks in a consistent order, for example by account id."
- "A check-then-act sequence has to be atomic as a whole, not just step by step."
- "A JVM lock only protects one process; across instances, the database has to enforce the invariant."
- "Every piece of shared state should be guarded by exactly one lock, and every access has to go through it."
- "Happens-before is what makes a write in one thread visible in another; without it, the JIT may hoist the read out of the loop."

---

Notes based on the Hỏi Dân IT Java Core material plus my own research, rewritten in my own words.
