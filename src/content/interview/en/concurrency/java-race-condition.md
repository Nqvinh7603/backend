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

A **race condition** is when **the result depends on how threads interleave** while reading and writing the same data. **`count++` is three steps**, read–add–write, so two threads can both write 6.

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

## 1. What are the two common forms?

Like two clerks both seeing 1 item in stock, both selling it, leaving stock at -1.

- **Read–modify–write**: `count++`.
- **Check-then-act**: `if (!map.containsKey(k)) map.put(k, v)`; another thread slips in between.

## 2. Are two Atomic calls together safe?

No. Each call is safe, but another thread can slip in between them.

```java
if (stock.get() > 0) stock.decrementAndGet();   // race between get and decrement
stock.updateAndGet(s -> s > 0 ? s - 1 : s);     // one atomic step
```

## 3. What about running several instances?

`synchronized` and Atomic only work inside one JVM. Three instances are three separate memories, so let the database do it atomically.

```sql
UPDATE product SET stock = stock - 1 WHERE id = ? AND stock > 0;
-- 0 rows affected means out of stock
```

## Follow-up questions

- **How do you find races?** Run tests in parallel many times, tools like jcstress; review code for check-then-act.
- **Several variables must change together?** Use `synchronized` or a lock around the whole group.
- **Trap:** "`synchronized` keeps you safe when scaling out." A JVM lock can't stop another instance.
