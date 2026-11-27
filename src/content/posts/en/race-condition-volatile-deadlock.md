---
title: "Race conditions, volatile and deadlocks: three bugs when threads share data"
description: "Why counters drift, stop flags do nothing and requests hang when threads share state; how to choose between atomics, locks, volatile and the database; and how to review concurrent code written by AI."
date: 2026-11-17
area: concurrency
level: mid
kind: concept
series: backend-fundamentals
tags: [race-condition, synchronized, atomic, volatile, happens-before, deadlock]
---

> **Threads and concurrency in Java** series: [1. Creating threads and the lifecycle](/en/posts/thread-va-concurrency-co-ban) · **2. Race conditions, volatile, deadlocks** · [3. ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread) · [4. CompletableFuture](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
```mermaid
flowchart LR
  R["Lost update"] --> R2["atomic, lock, DB"]
  V["Stale read"] --> V2["volatile, lock"]
  D["Deadlock"] --> D2["fixed lock order"]
```

- Threads sharing data produce three bugs: lost updates, stale reads, and waiting for each other forever.
- `count++` is three steps (read, add, write); 4 threads × 1 million increments end at ~1.25 million.
- To fix a race, turn "check, then act" into one step nobody can cut into.
- `volatile` guarantees visibility, **not** atomicity.
- A JVM lock protects nothing across instances; shared invariants belong in the database.

**Read on if:** your service keeps state shared between requests, or you're about to review AI-written code with `synchronized`, `volatile` or `Atomic` in it.
:::

::::sheet
### What a race condition is
`count++` is three steps: **read, add, write**. Two threads both read 10 and both write 11, losing an update: 4 threads × 1 million gives only about 1.25 million.

- **Read-modify-write**: `count++`, `balance -= amount`
- **Check-then-act**: `if (stock > 0) stock--`
- Between the check and the act, another thread changed it
- The result depends on interleaving; every run differs

### Three ways to fix it
Choose by how many variables you guard and how much contention there is. Best of all: **don't share state**.

| Tool | Fits |
| --- | --- |
| `synchronized`, locks | several variables, check-then-act |
| `AtomicInteger` (CAS) | one variable |
| `LongAdder` | many threads adding at once |
| Database lock or constraint | several instances |

### Visibility and volatile
Without synchronisation, one thread's write may **never be seen** by another: the JIT may turn the loop into `while (true)`. **`volatile`** guarantees visibility, not atomicity.

```java
static volatile boolean running = true;
// worker
while (running) { spins++; }
// main
running = false;   // worker stops thanks to volatile
```

### Happens-before
Thread B is only guaranteed to see A's write when there's a **happens-before** edge. By transitivity, a plain write before a `volatile` write is seen too.

- `unlock` happens-before a later `lock` on the same monitor
- A `volatile` write happens-before later reads
- Everything before `t.start()` is visible in `t`
- Everything `t` did is visible after `t.join()`

### Deadlock
Threads hold locks and wait for each other's locks in a **cycle**. All four Coffman conditions are needed; break one and it's gone.

```mermaid
flowchart TD
  C["Thread checkout"] -->|holds| O(("ORDERS"))
  R["Thread restock"] -->|holds| I(("INVENTORY"))
  C -.->|waits| I
  R -.->|waits| O
```

### Remember
- Guard each piece of state with exactly one lock.
- Lock in a fixed global order, e.g. ascending id.
- `tryLock` with timeout; random backoff avoids livelock.
- `jstack` prints "Found one Java-level deadlock".
### Interview points
- Why isn't `count++` safe? → Read-add-write; another thread slips in between.
- Can `volatile` replace `synchronized`? → No: visibility only, not atomicity.
- How do you avoid deadlock? → Fixed lock order or `tryLock` with timeout.
### Common mistakes
- Splitting `get()` and `decrementAndGet()`: each step is atomic, the pair isn't.
- Mixing `synchronized` and `ReentrantLock` for the same state.
- Using in-JVM locks to keep invariants across several instances.
::::

::::lab
**Task:** Let 16 threads transfer money at once on MiniWallet's in-memory service (Phase 0, `wallet-core`, package `miniwallet.core.race`), see the total drift, fix it with per-account locks taken in id order, then cause a deadlock yourself.

**Write yourself:** `ConcurrentTransferService.transfer` with three locking modes, `RaceDemo`, `RaceTest` · **Agent may help with:** random transaction generation.

1. Open 10 accounts of 1,000,000 VND each; write `transfer(fromId, toId, amount)` with no locking (mode `NONE`).
2. Write `RaceDemo <mode>`: 16 threads, each doing 50,000 transfers of 1 VND between two random accounts; print the total before and after.
3. Run `NONE` twice: the total after is wrong, and wrong by a different amount each time.
4. Add mode `ID_ORDER`: `synchronized` on both `Account` objects, always the smaller id first; run again, the total must be exact.
5. Write `RaceTest`: 8 threads, half sending A→B and half B→A, then `assertEquals` a total of 200,000 VND.

### What you should see
```text
NONE before: 10000000.00 VND
NONE after:  10000864.00 VND  (800,000 ok, 0 rejected, 176 ms)
NONE after:  10006344.00 VND  (800,000 ok, 0 rejected, 155 ms)
ID_ORDER after:  10000000.00 VND  (800,000 ok, 0 rejected, 205 ms)
[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0
```

### Break it
Add mode `SENDER_FIRST`: lock the sender, `Thread.yield()`, then lock the receiver. The program hangs for good after 15 transfers; `jstack <pid>` prints `Found one Java-level deadlock:`, `"pool-1-thread-7"` waiting for an `Account` held by `"pool-1-thread-8"`, and the other way round.

### Questions the agent asks you
- `Money` is immutable, yet the total drifts: which step in `debit` is not atomic?
- Would marking `balance` as `volatile` fix this race?
- Is id ordering still enough when two service instances run?
::::

## 1. The real problem

A flash sale has 100 items left and 10,000 buy requests arrive at once on 16 threads. By evening the system has recorded **114 sold, stock at -14**. No exception was thrown, and every single-threaded test is still green.

## 2. Why it happens

**Key idea:** a line of code looks like one step but is really several; when another thread cuts in between them, the result is wrong.

Picture a shared variable as a whiteboard. Two people both read 10, both erase it, both write 11: one increment is lost.

```mermaid
sequenceDiagram
  participant A as Thread A
  participant M as count
  participant B as Thread B
  A->>M: read 10
  B->>M: read 10
  A->>M: write 11
  B->>M: write 11
  Note over M: one increment lost
```

This isn't a Java problem. Go, C#, Node.js between two `await`s, two database transactions: all of them hit it. It comes in three shapes:

| Bug | What you see in production | Root cause |
| --- | --- | --- |
| **Race condition** | counters drift, stock oversold, a different number on every run | a read-modify-write or check-then-act gets interleaved |
| **Visibility** | the stop flag is off but the worker keeps running | no **happens-before** edge, so the compiler and CPU keep an old copy |
| **Deadlock** | CPU near zero while requests hang, `BLOCKED` threads keep growing | threads hold locks and wait for each other's locks in a cycle |

## 3. Mental model

**Key idea:** for every piece of shared state, ask who writes it, who reads it, and where the invariant is enforced; then pick the weakest tool that is enough.

Order of preference: don't share state → atomic → lock → lock or constraint in the **database** when running several instances.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Don't share (per-thread data, immutable objects) | always try first | |
| Atomic (CAS) | one variable: a counter, a flag | two variables must change together |
| `LongAdder` | lots of threads adding (metrics) | you need "if there's stock left, take one" |
| Lock (`synchronized`, `ReentrantLock`) | several variables, check-then-act | you're calling I/O or HTTP |
| `volatile` | single-writer flags, publishing immutable objects | counters |
| Database (`UPDATE ... WHERE stock > 0`) | several instances, several pods | |

Three rules that keep you safe:

- A piece of state is guarded by **exactly one** lock, on every read and write.
- When you need several locks, take them in **one fixed order**, for example ascending id.
- Better still: design so you never hold several locks at once.

## 4. In Java

**Key idea:** each shape of bug has a standard tool, and most fixes are a few lines.

```java
// One variable: CAS instead of count++
counter.incrementAndGet();

// Several steps of check-then-act: one lock around all of them
synchronized boolean buy() {
    if (left == 0) return false;
    left--;
    return true;
}

// Single-writer stop flag: volatile so the worker sees it
static volatile boolean running = true;

// Two locks: always lock the smaller id first, so no cycle can form
Account first = from.id < to.id ? from : to;
Account second = first == from ? to : from;
synchronized (first) { synchronized (second) { /* transfer */ } }
```

Other languages: Go has `sync.Mutex`, `sync/atomic` and `go test -race`; C# has `lock`, `Interlocked` and `volatile`; Node.js is single-threaded but still races between two `await`s. Every demo below was run on JDK 21; [part 1](/en/posts/thread-va-concurrency-co-ban) explains the `BLOCKED` state and `join()`.

::::deep[Race conditions: a four-way counting demo, two shapes of race, three fixes]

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

Almost 70% of the increments vanished: two threads both read 10, both write 11. A **race condition** is when the result depends on how the threads interleave.

| Shape of race | Example |
| --- | --- |
| **Read-modify-write** | `count++`, `balance -= amount`, `map.put(k, map.get(k) + 1)` |
| **Check-then-act** | `if (stock > 0) stock--`, `if (!map.containsKey(k)) map.put(k, v)`, check the username is free, then insert |

| Fix | Mechanism | Fits |
| --- | --- | --- |
| `synchronized` | Every object has a **monitor**; only one thread gets in, the others go `BLOCKED` | Several variables, check-then-act |
| `AtomicInteger` | **Compare-and-swap (CAS)**: "if it's still 10, write 11; otherwise retry"; nobody blocks | One variable |
| `LongAdder` | Splits the counter into cells, reading sums them | Lots of threads adding (metrics) |

A JVM lock means nothing across two pods, so with several instances the invariant has to live in the database.

:::pitfall[`synchronized` and `ReentrantLock` don't exclude each other]{level=mid}
`synchronized (account)` uses the object's hidden monitor; `account.lock.lock()` uses a separate `ReentrantLock`. Mixing the two styles over 100,000 transfers between 5 accounts turned a total of 5,000 into 6,051.

A piece of state must be guarded by **exactly one** lock, and every read and write has to go through it.
:::
::::

::::deep[Races outside the JVM, monitors and the three fixes compared]
- The [Java basics](/en/posts/java-co-ban) post mentions that `i++` isn't atomic; the demo above is the full version.
- Races aren't limited to one JVM: a writer deleting a cache key while a slow reader refills it with the old value is also check-then-act, because cache and database share no transaction. [Cache-aside and keeping the cache consistent with the database](/en/posts/cache-aside-va-invalidation) walks through each interleaving and how to close the gap (delete after commit, TTL, versions, leases).
- Side-effecting lambdas under `parallel()` hit read-modify-write too: in the [lambdas and Stream API post](/en/posts/lambda-va-stream-api), 100,000 elements added to an outside list came out as 21,630.
- A monitor is a hidden lock attached to the object. `static synchronized` locks on `RaceCondition.class`, an instance method on `this`. The lock is **reentrant**: the holder can enter again.
- `synchronized` (or `ReentrantLock`) is simple and readable; the cost is threads waiting for each other under heavy contention, and holding a lock across an I/O call slows everything down with it.
- `AtomicInteger`/`AtomicLong`/`AtomicReference` are lock-free; check-then-act has to be a CAS loop (`compareAndSet`, `updateAndGet`). You can't combine two atomics into one atomic operation.
- `LongAdder` costs more memory and `sum()` isn't an atomic snapshot: great for metrics and rate counters, wrong for "if there's stock left, take one".
- `LongAdder`'s cells are marked `@Contended` so they don't share a cache line (the 64-byte block a CPU loads at once). Sharing a line, every write by one core forces the other core to reload the whole block: **false sharing**, two unrelated variables slowing each other down several times over. The numbers are in [Virtual memory, page cache and the JVM](/en/posts/bo-nho-ao-page-cache-va-jvm); the LMAX Disruptor pads its sequences onto separate cache lines for the same reason.
- The first step of the order of preference: per-thread data or immutable objects. Document which lock guards which field, reads included.
::::

::::deep[Visibility: the `while (running)` demo and the happens-before table]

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

Without `volatile`, the JIT may hoist the read of `running` out of the loop, turning it into `while (true)`. The **Java Memory Model (JMM)** only guarantees thread B sees A's write when there's **happens-before**: everything A wrote is visible to B.

| Rule | Meaning |
| --- | --- |
| Program order | Within one thread, an earlier statement hb a later one |
| Monitor | `unlock` happens-before every later `lock` of the **same** monitor |
| `volatile` | A write happens-before every later read of that variable |
| `Thread.start()` | Everything before `t.start()` is visible inside `t` |
| `Thread.join()` | Everything `t` did is visible after `t.join()` returns |
| Executors, `Future` | Submitting a task hb it running; the task finishing hb `future.get()` returning |
| Transitivity | If A hb B and B hb C, then A hb C |

Thanks to transitivity: A writes `config = ...` then the volatile `ready = true`; if B sees `ready == true`, it's guaranteed to see the new `config`.

:::pitfall[`volatile` guarantees visibility, not atomicity]{level=mid}
A `volatile int count` still loses increments, because read-add-write is still three steps. Use `volatile` for **single-writer flags** (`running`, `shutdownRequested`) or to publish a reference to an immutable object; counters use `AtomicXxx` or a lock.
:::
::::

::::deep[JIT, CPU caches and double-checked locking]
- The JIT is the runtime compiler; it may assume `running` never changes inside the loop. CPUs also have per-core caches and store buffers.
- `volatile` does two things: every write becomes visible to other threads right away, and the compiler/CPU can't reorder instructions across that read or write.
- `java.util.concurrent` classes publish data safely the same way: plain writes first, a volatile write after.
- Double-checked locking for a singleton **requires** `volatile` on the instance field; otherwise another thread can see a half-constructed object.
::::

::::deep[Deadlocks: a demo, the four Coffman conditions and how to detect them]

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

| Coffman condition (remove one and there's no deadlock) | Meaning |
| --- | --- |
| **Mutual exclusion** | A lock has a single owner |
| **Hold and wait** | Holding one lock while waiting for another |
| **No preemption** | Nobody can take a lock away from another thread |
| **Circular wait** | A waits for B, B waits for A |

| Detection tool | Shows |
| --- | --- |
| `jstack <pid>`, `jcmd <pid> Thread.print` | "Found one Java-level deadlock" with threads, locks, lines of code |
| `ThreadMXBean.findDeadlockedThreads()` | As in the demo; hook it into a health check or monitoring job |
| 2–3 thread dumps a few seconds apart | Deadlock (nothing moves) vs heavy lock contention (slow progress) |
::::

::::deep[Symptoms in the wild, database deadlocks and the demo's thread dump]
- A thread dump (`jstack`, `jcmd Thread.print`) prints "Found one Java-level deadlock" with the threads, the locks and the lines of code.
- Symptoms: CPU near zero while requests hang, and the number of `BLOCKED` threads keeps growing.
- **Database** deadlocks (two transactions locking rows in opposite order) are detected by the database, which aborts one transaction; prevention is identical: update rows in a fixed order.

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
::::

::::deep[Preventing deadlocks: lock ordering and `tryLock` with a timeout]
Take locks in one global order (breaks "circular wait"), or `tryLock` with a timeout, then release everything and retry (breaks "hold and wait").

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

Both versions ran 100,000 random transfers between 5 accounts on 8 threads: no hang, and the total stayed at 5,000 (full code in the solution to Exercise 2).

:::tradeoff[Fixed lock ordering vs `tryLock` with a timeout to avoid deadlocks]{level=mid}
| | Lock ordering | `tryLock(timeout)` (`ReentrantLock`) |
| --- | --- | --- |
| Gain | Simple, no runtime cost, works with `synchronized` | Tolerates any order, reports an error instead of hanging forever |
| Lose | Hard when locks have no natural order or live in a library | Longer code, `unlock` in `finally`, risk of **livelock**, so you need random backoff |

Better still: design so you don't need several locks at once.
:::
::::

::::deep[Designing with fewer locks, and database locks]
- Lock ordering: every place that needs several locks takes them in the same order (by id, by table name...). Livelock is both threads backing off and retrying in lockstep forever.
- Fewer locks: keep related state in one place, hold locks briefly, never do I/O or call unknown callbacks while holding a lock.
- The four Coffman conditions apply in exactly the same way to database locks. [Optimistic or pessimistic locking](/en/posts/optimistic-va-pessimistic-locking) shows how to break each one with InnoDB: lock in id order, take all locks in one statement, the deadlock detector.
- `synchronized` only locks within one JVM, so it can't protect data shared in a database when you run several instances.
::::

## 5. Working with AI

**Key idea:** AI writes concurrent code that looks right and passes single-threaded tests; what you must check yourself is the invariant, the lock order and the number of instances.

**Hand to the AI:** writing concurrent tests (16 threads, a `CountDownLatch` as a "starting gun"), generating random transactions, and boiling a long thread dump down to "which thread holds which lock and waits for which".

**Check yourself in AI-written code:**

- [ ] Each piece of shared state is guarded by one lock or one atomic, on every read and write.
- [ ] No `get()` followed by a separate `decrementAndGet()`: each step is atomic, the pair is not.
- [ ] `volatile` sits only on single-writer flags, never on counters.
- [ ] Anywhere two or more locks are taken, the order is fixed.
- [ ] No I/O, HTTP or callbacks while holding a lock.
- [ ] With several instances, the invariant lives in the database, not only in `synchronized`.
- [ ] A concurrent test proves it, not just the word "thread-safe" in the description.

**Sample prompt:**

```text
The transfer(from, to, amount) function below runs on 8 threads and 2 instances.
1. List every piece of shared state and which lock guards each one.
2. Point out every check-then-act or read-modify-write that isn't atomic.
3. Can it deadlock? If so, give the lock order that forms the cycle.
4. Write a JUnit test with 16 threads and a CountDownLatch that fails on the current code.
Don't change any code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** train judgment, not typing: review what an AI wrote, choose a design, read an incident.

### Exercise 1: Review the `buy()` an AI wrote

An AI generated this function for a 100-item flash sale, with the note "thread-safe because it uses `AtomicInteger`". Find the bug, say how a test would prove it, then fix it.

```java
boolean buy() {
    if (left.get() > 0) {
        sleepQuietly();               // simulate a bit of work between check and act
        left.decrementAndGet();
        return true;
    }
    return false;
}
```

::::deep[Solution to Exercise 1: a CAS loop and synchronized]
The bug: it uses an `AtomicInteger` but splits `get()` and `decrementAndGet()`. Each step is atomic; the check-then-act as a whole is not.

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

Test run with 10,000 requests on 16 threads (a `CountDownLatch` as a "starting gun" so every thread starts at the same moment):

```text
naive  sold=114 left=-14
cas    sold=100 left=0
locked sold=100
```

Senior note: when the app runs as several instances, stock has to be decremented in the **database** (`UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0`, then check the affected row count) or with Redis `DECR`; a JVM lock only protects one process.
::::

### Exercise 2: Choose between two transfer designs

5 accounts with 1,000 each; 100,000 random transfers on 8 threads. Requirements: no deadlock, and the total is always 5,000. An AI offers two designs: **lock in id order** and **`tryLock` with a timeout**. Pick one for a single-instance service and justify it; then say what changes with two instances.

::::deep[Solution to Exercise 2: the comparison and a program that runs both versions]
One instance: pick **lock ordering**, because it's simple and costs nothing at runtime; pick `tryLock` when locks have no natural order or you'd rather report an error than hang (see the tradeoff in section 4). Two instances: neither helps; move to a database transaction that locks rows in id order.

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

Three things to notice:
- The lambda is a `Callable` (it has `return null`) so it may throw the `InterruptedException` from `tryLock`.
- Reading `balance` after the pool is closed is safe thanks to the happens-before edge of `close()`/`awaitTermination`.
- The two versions must **not** be mixed on the same accounts in one run (see the pitfall about `synchronized` and `ReentrantLock` in section 4).

To see the deadlock for yourself, change `transferOrdered` to lock `from` then `to` without ordering: the program hangs and `jstack` reports "Found one Java-level deadlock".
::::

### Exercise 3: Read an incident

After a deploy, the checkout API times out. Dashboard: CPU at 3%, `BLOCKED` threads up from 4 to 180 in 10 minutes, nothing in the error log. Two thread dumps taken 5 seconds apart are identical and both contain `Found one Java-level deadlock:`. Is this a deadlock or heavy lock contention? What do you do in the next 15 minutes, and how do you fix the root cause?

::::deep[Solution to Exercise 3]
- **Deadlock**: the two dumps are identical (no progress) and the JVM printed the line itself. With heavy contention the dumps differ and requests still crawl through.
- Next 15 minutes: save the thread dumps as evidence, then roll back the deploy or restart the instance to save traffic.
- Root fix: read the two threads in the dump (who holds which lock, waits for which, on which line). Find where the new diff takes two locks in opposite order and switch to a fixed order. Add `ThreadMXBean.findDeadlockedThreads()` to the health check so it's caught earlier next time.
::::

## Remember

- [ ] Explain why `count++` loses increments; tell read-modify-write from check-then-act.
- [ ] Pick `synchronized`, `AtomicInteger`, `LongAdder`, or move it down to the database with several instances.
- [ ] One piece of state, exactly one lock.
- [ ] Explain why `while (running)` hangs without `volatile`; name 4–5 happens-before relationships.
- [ ] Name the four Coffman conditions and two ways to break them: lock ordering, `tryLock` + backoff.
- [ ] Read a thread dump to tell a deadlock from heavy lock contention.
- [ ] Review AI-written concurrent code with the checklist in section 5, and ask for a concurrent test as proof.

Further reading for the AI era: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet), a risk-based checklist and automated gates for agent-opened PRs.

## Useful phrases for interviews

- "`count++` looks like one operation, but it's a read, an add and a write, so concurrent increments get lost."
- "`volatile` gives you visibility and ordering, but not atomicity; for counters I'd reach for `AtomicInteger` or `LongAdder`."
- "To diagnose a hang, I'd take a few thread dumps a few seconds apart; `jstack` even reports Java-level deadlocks for you."
- "We avoid deadlocks by always acquiring locks in a consistent order, for example by account id."
- "A check-then-act sequence has to be atomic as a whole, not just step by step."
- "A JVM lock only protects one process; across instances, the database has to enforce the invariant."
- "Every piece of shared state should be guarded by exactly one lock, and every access has to go through it."
- "Happens-before is what makes a write in one thread visible in another; without it, the JIT may hoist the read out of the loop."
