---
title: "Race conditions, volatile and deadlocks: three bugs when threads share data"
description: "There are 100 items in stock, 114 get sold, and the log has no errors. Two threads got in each other's way in the middle of an if. When to fix it with a lock, an atomic or the database, and then a stop flag nobody sees and two threads waiting for each other forever."
date: 2026-11-17
area: concurrency
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [race-condition, synchronized, atomic, volatile, happens-before, deadlock]
---

> **Threads and concurrency in Java** series: [1. Creating threads and the lifecycle](/en/posts/thread-va-concurrency-co-ban) · **2. Race conditions, volatile, deadlocks** · [3. ExecutorService and virtual threads](/en/posts/executorservice-va-virtual-thread) · [4. CompletableFuture](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo)

:::summary
Checking and then acting are two steps, and another thread can get in between. Make them one step with a lock or an atomic, and when you run several instances, let the database hold the condition. `volatile` only helps other threads see the new value, and if you need two or more locks, take them in the same order everywhere.
:::

::::sheet
### What a race condition is
A **race condition** is a bug where the result depends on which thread runs first. `count++` is a read, an add and a write, so two threads that both read 10 both write 11.

- Read-modify-write: `count++`, `balance -= amount`
- Check-then-act: `if (stock > 0) stock--`
- Another thread can change the data between the two steps
- 4 threads × 1 million gives about 1.25 million

### Choosing a fix for a race condition
Remove the shared variable if you can. If not, choose by how many variables you guard and how many threads compete.

| Tool | Fits |
| --- | --- |
| `synchronized`, locks | several variables, check-then-act |
| `AtomicInteger` (CAS) | one variable |
| `LongAdder` | many threads adding at once |
| Database lock or constraint | several instances |

### volatile and visibility between threads
Without synchronisation, a thread may never see what another one wrote. **`volatile`** guarantees the new value is seen, but doesn't make `count++` atomic.

```java
static volatile boolean running = true;
// worker
while (running) { spins++; }
// main
running = false;   // worker stops thanks to volatile
```

### Happens-before in Java
Thread B is only guaranteed to see A's write when there is a **happens-before** relationship between them.

- `unlock` happens-before a later `lock` on the same monitor
- A `volatile` write happens-before later reads
- Thread `t` sees everything written before `t.start()`
- After `t.join()` you see everything `t` wrote

### Deadlock and the four Coffman conditions
A **deadlock** happens when threads hold locks and wait for each other's locks in a cycle. Breaking one of the four Coffman conditions prevents it.

```mermaid
flowchart TD
  C["Thread checkout"] -->|holds| O(("ORDERS"))
  R["Thread restock"] -->|holds| I(("INVENTORY"))
  C -.->|waits| I
  R -.->|waits| O
```

### Remember
- Guard each piece of shared state with exactly one lock.
- Take locks in the same order everywhere, e.g. ascending id.
- Give `tryLock` a timeout and random backoff to avoid livelock.
- `jstack` prints "Found one Java-level deadlock".
### Interview points
- Why isn't `count++` safe? → It is three steps, and another thread can get in between.
- Can `volatile` replace `synchronized`? → No, it only makes new values visible and doesn't join steps.
- How do you avoid deadlock? → Use a fixed lock order or `tryLock` with a timeout.
### Common mistakes
- Calling `get()` and then `decrementAndGet()`, which together are not atomic.
- Using both `synchronized` and `ReentrantLock` for the same state.
- Using a JVM lock to protect data shared by several instances.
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

A flash sale opens at noon with 100 items in stock. 10,000 requests arrive almost at once and 16 threads share the work. In the evening the system shows 114 items sold and a stock of -14. The log is clean and all the tests are green.

The code that takes an item reads naturally: if there is stock, subtract one; if not, return `false`. Running alone, it is always right.

## Race condition when many threads reduce the stock

One item is left. Thread A looks and sees it. Before A has subtracted, thread B looks and sees it too. Both subtract, and the stock is -1. A bug where the result depends on who runs first is called a race condition.

Even a single `count++` is affected. The machine reads the value, adds one, and writes it back, which is three steps. If two threads both read 10, both write 11, and one increment is lost.

```java
// 4 threads, 1,000,000 times each
unsafeCount++;                // 1252965 (a different number every run)
atomic.incrementAndGet();     // 4000000
```

Nearly three million increments disappeared without a single error. A single-threaded test will never show it, so code with shared variables needs a test that runs many threads at once.

## Fix a race condition with synchronized and AtomicInteger

To fix this, the check and the subtraction have to become one step. The easiest way to understand is a lock. Whoever enters `synchronized` first does both steps, and the others wait outside:

```java
synchronized boolean buy() {
    if (left == 0) return false;
    left--;                   // 10,000 requests, 16 threads: sold=100
    return true;
}
```

Every place that touches `left`, even just to read it, has to use this same lock. Miss one and the race condition is still there. And don't make HTTP calls or database queries while holding it, because every thread that needs the lock waits as well.

If there is only one number, an `AtomicInteger` is shorter, since each of its operations is one complete step. Mind the word "each": `get()` followed by `decrementAndGet()` is still two steps, as Exercise 1 below will show.

Before choosing between the two, I check whether the shared variable can go away. If every request keeps its own data, there is no race condition.

## Fix a race condition across instances with one UPDATE

`synchronized` only locks within one process. Two pods have two separate locks, the lock in one pod can't stop a thread in the other, and the stock goes negative again. The number of items lives in the database anyway, so let the database hold the condition:

```sql
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0;  -- 0 rows: sold out
```

The check and the subtraction are in one statement, and the database locks that row for you. If the statement changed 0 rows, the item is sold out. Backends almost always run several instances these days, so for stock, balances or coupon uses I go straight to this. When you need more than one `UPDATE` can express, continue with [optimistic or pessimistic locking](https://steelreed.com/en/posts/optimistic-va-pessimistic-locking/).

## Use volatile so other threads see the new value

The second bug is that one thread doesn't see a value another thread has just written. For example, one thread sets `running = false`, and a worker looping on `while (running)` carries on, sometimes forever.

```java
static volatile boolean running = true;   // without volatile the worker may spin forever
```

When the JIT compiles the loop, it sees that nothing inside changes `running`, so it is allowed to read it once and remember the answer. Java only promises that one thread sees what another wrote when there is a relationship between them called happens-before. Writing and then reading a `volatile` variable creates it. So does releasing a lock that someone else then takes, which is why data already guarded by `synchronized` doesn't need `volatile` as well.

`volatile` doesn't join steps together. `count++` on a `volatile` variable still loses increments. I only use it for on/off flags that a single thread writes.

## Avoid deadlock by locking in the same order

A money transfer has to hold the locks of both sides. An sends to Binh: lock An, then lock Binh. At the same moment Binh sends to An: lock Binh, then lock An. Each holds one lock and waits for the other, and neither lets go. That is a deadlock: requests hang while the CPU is close to 0.

The cure is to lock in the same order everywhere, for example the smaller id first:

```java
Account first = from.id < to.id ? from : to;
Account second = first == from ? to : from;
synchronized (first) { synchronized (second) { /* transfer */ } }
```

If you can't put the locks in order, use a `ReentrantLock` with a timed `tryLock`: when the wait is too long, release everything and try again later. Databases deadlock too, when two transactions change rows in opposite orders, but they detect it themselves and cancel one side.

If you suspect a deadlock, run `jstack <pid>`. The JVM looks for it on your behalf and prints `Found one Java-level deadlock`, with the name of each thread and the line of code.

## Exercises

### Exercise 1: Fix an AtomicInteger method that still oversells

An AI wrote this method and says it is "thread-safe because it uses `AtomicInteger`". It still oversells. Write a test that shows it, then fix it without `synchronized`.

```java
boolean buy() {
    if (left.get() > 0) {
        sleepQuietly();               // a bit of work between check and act
        left.decrementAndGet();
        return true;
    }
    return false;
}
```

::::deep[Solution to Exercise 1]
`get()` is one step, `decrementAndGet()` is another, and there is room between them for a different thread. A test with 16 threads making 10,000 calls against a stock of 100 gives `sold=114 left=-14`. This is the very code from the start of the post.

Fix it with `compareAndSet`: it writes the new value only if the current value is still the one you just read. If someone got in between, it returns `false` and you read again from the beginning.

```java
boolean buy() {
    while (true) {
        int current = left.get();
        if (current == 0) return false;
        if (left.compareAndSet(current, current - 1)) return true;
    }
}
// sold=100 left=0
```

With several instances you still need `UPDATE ... WHERE stock > 0` and a look at how many rows changed.
::::

### Exercise 2: Read a thread dump when checkout hangs after a deploy

Right after a deploy, checkout times out. CPU is at 3% and the number of `BLOCKED` threads goes from 4 to 180 in 10 minutes. Two thread dumps taken 5 seconds apart are identical, and both contain the line `Found one Java-level deadlock:`. How do you know this isn't just heavy lock contention, what do you do in the first 15 minutes, and where do you look for the fix?

::::deep[Solution to Exercise 2]
With heavy contention the two dumps would differ, because threads still get through, only slowly. Here no thread has moved on after 5 seconds, and the JVM reports a deadlock.

Save the two dumps first, then roll back. A deadlock doesn't clear by itself, and a restart destroys the evidence. Most of the 180 threads are just waiting for locks the first two hold.

In the dump, read the deadlock section to see which thread holds which lock, and at which line. Compare that with the diff you just deployed, find the place that takes the two locks in the opposite order from the older code, and bring both to the same order.
::::

## Useful phrases for interviews

- "`count++` looks like one operation, but it's a read, an add and a write, so concurrent increments get lost."
- "`volatile` gives you visibility and ordering, but not atomicity; for counters I'd reach for `AtomicInteger` or `LongAdder`."
- "To diagnose a hang, I'd take a few thread dumps a few seconds apart; `jstack` even reports Java-level deadlocks for you."
- "We avoid deadlocks by always acquiring locks in a consistent order, for example by account id."
- "A check-then-act sequence has to be atomic as a whole, not just step by step."
- "A JVM lock only protects one process; across instances, the database has to enforce the invariant."
- "Every piece of shared state should be guarded by exactly one lock, and every access has to go through it."
- "Happens-before is what makes a write in one thread visible in another; without it, the JIT may hoist the read out of the loop."
