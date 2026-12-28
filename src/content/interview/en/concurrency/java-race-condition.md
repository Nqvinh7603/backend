---
title: "What is a race condition? How do you fix count++ on a shared variable?"
level: junior
access: pro
order: 210
subtopic: shared-state
tags: [race-condition, atomic, distributed-lock]
posts: [race-condition-volatile-deadlock, toan-tu-va-re-nhanh-java, mang-va-chuoi-java]
related: [synchronized-how-it-works, java-cas-atomic-classes, volatile-happens-before]
quiz:
  question: "A service runs 3 instances; each wraps check-stock-then-decrement in `synchronized`, yet it still oversells. What is the right fix?"
  options:
    - "Replace `synchronized` with a `ReentrantLock` using fair=true"
    - "Turn the in-service stock variable into an `AtomicInteger`"
    - "Mark the stock field `volatile` so every instance sees it"
    - "Decrement atomically in the DB with `UPDATE ... WHERE stock >= qty`"
  answer: 3
  why: "Locks and Atomics only work inside one JVM, and three instances are three separate memories. Let the DB do it atomically with a condition in the `UPDATE`, then check the affected row count."
  wrong:
    - "A `ReentrantLock` still lives in one JVM, and fair only changes the waiting order. Three instances mean three separate locks."
    - "Each instance has its own `AtomicInteger` in its own memory, while the real stock lives in the DB."
    - "`volatile` works between threads of one JVM. Three instances are three processes sharing no field."
---

## Short answer

A race condition is when the result depends on which thread gets there first. `count++` is a read, an add and a write, so two threads that both read 5 both write 6.

```mermaid
flowchart TD
  M["count = 5"] --> A["Thread 1 reads 5"]
  M --> B["Thread 2 reads 5"]
  A -->|"add 1, write"| R["count = 6<br/>one increment lost"]
  B -->|"add 1, write"| R
```

**3 points to say:**

1. Two forms: read–modify–write and check-then-act.
2. One JVM: Atomic or a lock.
3. Many instances: make it atomic in the database.

## 1. Why `count++` is a race condition

`count` is 5. Thread 1 reads 5, and before it writes, thread 2 reads 5 as well. Both add 1 and write 6, so one increment is lost. Make `count` an `AtomicInteger` and call `incrementAndGet()`, and the three steps become one.

The second form checks first and acts later: `if (!map.containsKey(k)) map.put(k, v)`. Another thread can `put` after your check and before your own `put`. On a `ConcurrentHashMap`, `putIfAbsent` joins the two steps.

## 2. Checking and decrementing stock in one atomic step

One item is left. Two threads call `get()`, both see a number above 0, and both decrement. Stock is now -1. Each call is safe; the gap is between the calls.

```java
if (stock.get() > 0) stock.decrementAndGet();   // race between get and decrement
stock.updateAndGet(s -> s > 0 ? s - 1 : s);     // one atomic step
```

## 3. Several instances: decrement atomically in the database

Each instance is a JVM with its own memory, so `synchronized` on one machine can't hold back another. The only thing they share is the database, so let it check and decrement in a single statement:

```sql
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0;
-- 0 rows affected means out of stock
```

## Follow-up questions

- **How do you find races?** Read the code for check-then-act, run tests in parallel many times, or use jcstress. A green test doesn't prove the race is gone.
- **Several variables must change together?** Use `synchronized` or a lock around the whole group.
- **Trap:** Answering the stock question with `synchronized` and stopping there. Run two instances and you oversell.
