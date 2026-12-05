---
title: "Race conditions, volatile and deadlocks: three bugs when threads share data"
description: "Why counters drift, stop flags do nothing and requests hang when threads share state; how to choose between atomics, locks, volatile and the database; and how to review concurrent code written by AI."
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

## 1. The problem

A flash sale has 100 items left and 10,000 buy requests arrive at once on 16 threads. By evening the system has recorded **114 sold, stock at -14**. No exception was thrown, and every single-threaded test is still green.

## 2. Key idea

A line of code looks like one step but is really several. When another thread cuts in between, the result is wrong. Go, Node.js and databases hit exactly the same thing.

### 2.1 What do the three bugs look like?

| Bug | Symptom | Root cause |
| --- | --- | --- |
| **Race condition** | counters drift, stock oversold | a read-modify-write or check-then-act gets interleaved |
| **Visibility** | the stop flag is off but the worker keeps running | no **happens-before** edge, so the JIT and CPU keep an old copy |
| **Deadlock** | CPU near zero while requests hang | two threads hold locks and wait for each other's |

### 2.2 Which tool do I pick?

Pick the weakest tool that is enough: don't share → atomic → lock → database.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Don't share (per-thread data, immutable objects) | always try first | |
| `AtomicInteger` (CAS: compare-and-swap) | one variable: a counter, a flag | two variables must change together |
| `LongAdder` | lots of threads adding (metrics) | you need "if there's stock, take one" |
| Lock (`synchronized`, `ReentrantLock`) | several variables, check-then-act | you're calling I/O or HTTP |
| `volatile` | a flag written by one thread | counters: it guarantees visibility, not atomicity |
| Database (`UPDATE ... WHERE stock > 0`) | several instances | |

### 2.3 How do I avoid deadlock?

- **One piece of state, one lock**, on every read and write.
- **Lock in a fixed order**, for example smaller id first. No cycle can form.
- Or `tryLock` with a timeout: if you can't get every lock, release them all, wait a random moment and retry.
- `jstack <pid>` prints `Found one Java-level deadlock` for you.

## 3. In Java

Each bug has a standard tool.

```java
// 4 threads, 1,000,000 times each
unsafeCount++;                // 1252965 (a different number every run)
atomic.incrementAndGet();     // 4000000

// check-then-act: one lock around the whole thing
synchronized boolean buy() {
    if (left == 0) return false;
    left--;                   // 10,000 requests, 16 threads: sold=100
    return true;
}

static volatile boolean running = true;   // without volatile the worker may spin forever

// two locks: always lock the smaller id first
Account first = from.id < to.id ? from : to;
Account second = first == from ? to : from;
synchronized (first) { synchronized (second) { /* transfer */ } }
```

Other languages: Go has `sync.Mutex`, `sync/atomic`, `go test -race`; C# has `lock`, `Interlocked`.

::::deep[Why the loop never stops without `volatile`]
Without `volatile`, the JIT may hoist the read of `running` out of the loop and turn it into `while (true)`. The **Java Memory Model** only guarantees thread B sees A's write when there is a **happens-before** edge. Three edges you use all the time:

- `unlock` happens-before the next `lock` on the same monitor.
- A `volatile` write happens-before every later read of that variable.
- Everything before `t.start()` is visible inside `t`; everything `t` did is visible after `t.join()`.

The relation is transitive: write `config`, then write `volatile ready = true`, and any thread that sees `ready == true` also sees the new `config`. Double-checked locking for a singleton needs `volatile` for the same reason.
::::

::::deep[Several instances: JVM locks stop helping]
`synchronized` only locks within one process; two pods means two separate locks. A shared invariant has to live in the database:

```sql
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0;  -- 0 rows: sold out
```

A database deadlock (two transactions locking rows in opposite order) is detected by the DB, which aborts one side. The prevention is identical: update rows in a fixed order. See [Optimistic or pessimistic locking](/en/posts/optimistic-va-pessimistic-locking).
::::

## 4. Working with AI

**Hand to AI:** writing concurrent tests (16 threads, a `CountDownLatch`), summarising a long thread dump.

**Check in AI-written code:**

- [ ] Each piece of shared state is guarded by exactly one lock or one atomic.
- [ ] No `get()` followed by a separate `decrementAndGet()`: each step is atomic, the pair is not.
- [ ] `volatile` sits only on flags, never on counters.
- [ ] Two or more locks are always taken in a fixed order; no I/O while holding a lock.
- [ ] With several instances the invariant lives in the database, and a concurrent test proves it.

## 5. Exercises

### Exercise 1: Review the `buy()` an AI wrote

The AI wrote this and said "thread-safe because it uses `AtomicInteger`". Find the bug, name a test that proves it, fix it.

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
The bug: `get()` and `decrementAndGet()` are separate. Each step is atomic; the check-then-act as a whole is not. Test: 10,000 requests on 16 threads gives `sold=114 left=-14`.

Fix it with a CAS loop (or `synchronized` as in section 3):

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

With several instances, decrement stock with `UPDATE ... WHERE stock > 0` and check the affected row count.
::::

### Exercise 2: Read an incident

After a deploy, checkout times out. CPU 3%, `BLOCKED` threads go from 4 to 180 in 10 minutes. Two thread dumps 5 seconds apart are identical and both contain `Found one Java-level deadlock:`. Diagnose it, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Deadlock**: the two dumps are identical (no progress) and the JVM has already reported it. Heavy lock contention would show different dumps, with requests still trickling through.
- 15 minutes: save the thread dumps as evidence, roll back the deploy or restart to save traffic.
- Root fix: read which thread holds which lock at which line. Find the place in the new diff that takes two locks in opposite order and switch to a fixed order.
::::

## Summary

- `count++` is three steps, read-add-write; a thread cutting in between loses an update.
- Fix a race by making "check, then act" one step: an atomic, a lock, or a conditional `UPDATE`.
- `volatile` guarantees visibility, not atomicity.
- Avoid deadlock: lock in a fixed order, or `tryLock` with a timeout.
- A JVM lock protects nothing across several instances.

Further reading: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

## Useful phrases for interviews

- "`count++` looks like one operation, but it's a read, an add and a write, so concurrent increments get lost."
- "`volatile` gives you visibility and ordering, but not atomicity; for counters I'd reach for `AtomicInteger` or `LongAdder`."
- "To diagnose a hang, I'd take a few thread dumps a few seconds apart; `jstack` even reports Java-level deadlocks for you."
- "We avoid deadlocks by always acquiring locks in a consistent order, for example by account id."
- "A check-then-act sequence has to be atomic as a whole, not just step by step."
- "A JVM lock only protects one process; across instances, the database has to enforce the invariant."
- "Every piece of shared state should be guarded by exactly one lock, and every access has to go through it."
- "Happens-before is what makes a write in one thread visible in another; without it, the JIT may hoist the read out of the loop."
