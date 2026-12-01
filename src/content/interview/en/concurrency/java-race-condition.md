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
---

## Short answer

A **race condition** is when **the result depends on how threads interleave** while accessing shared data that at least one of them writes. **`count++` is three steps: read, add, write**, so two threads can both read 5 and both write 6.

```mermaid
flowchart TD
  M["count = 5"] --> A["Thread 1 reads 5"]
  M --> B["Thread 2 reads 5"]
  A -->|"add 1, write"| R["count = 6<br/>one increment lost"]
  B -->|"add 1, write"| R
```

**3 points to say:**

1. A race = **the result depends on interleaving**; two common shapes: **read-modify-write** (`count++`) and **check-then-act**.
2. In one JVM: **`AtomicInteger`**, **`LongAdder`** under high contention, **`synchronized`/a lock** for several variables; combining two Atomic calls **still races**.
3. **Multiple instances**: an in-JVM lock is useless, make it atomic in the **DB** (a condition in the `UPDATE`, a unique constraint) or Redis.

## 1. What are the two common forms?

- **Read-modify-write**: `count++`, `map.put(k, map.get(k) + 1)`.
- **Check-then-act**: acting on a check result that's already stale.

## 2. Is combining two atomic operations safe?

No. Each step being atomic doesn't make the sequence atomic.

```java
// Wrong: two threads both see left = 1, both decrement, oversold
if (left.get() > 0) left.decrementAndGet();

// Right: check and decrement in one atomic operation
left.getAndUpdate(v -> v > 0 ? v - 1 : v);
```

For a `Map`: `ConcurrentHashMap.merge(k, 1, Integer::sum)` or `compute`.

## 3. What about multiple instances?

`synchronized` **only locks within one JVM**. Three pods means three independent locks, and stock still gets oversold. Push atomicity down to **the shared place**:

- **Conditional SQL**: `UPDATE stock SET qty = qty - 1 WHERE id = ? AND qty > 0`, then check the affected row count.
- **Optimistic locking** (`@Version`) or `SELECT ... FOR UPDATE`.
- **Redis** `DECR`/a Lua script, or a distributed lock (Redisson) with a fencing token when really needed.

## 4. Which fix should you choose?

| Situation | Approach |
|---|---|
| One counter in one JVM | `AtomicInteger`/`AtomicLong` |
| A highly contended counter | `LongAdder` (split into cells) |
| Several variables under one invariant | `synchronized`/`ReentrantLock` |
| A shared map | `ConcurrentHashMap.merge`/`compute` |
| Multiple instances | constraints in the DB or Redis |

## Follow-up questions

- **How do you reproduce a race in a test?** Start many threads together with a `CountDownLatch` and repeat many times; or use jcstress.
- **Why prefer database constraints?** They're correct regardless of instance count.
- **Trap:** "Using Atomic classes removes race conditions." Check-then-act across two calls is still a race.

::::deep[Race conditions in a Spring Boot application: three common spots]
**1. Stateful fields in a singleton bean.** Every request shares one instance:

```java
@Service
class ReportService {
    private List<Row> rows = new ArrayList<>();    // wrong: two requests write into one list
    Report build(long userId) { rows.clear(); rows.addAll(load(userId)); return render(rows); }
}
// Fix: local variables in the method; a singleton bean holds only immutable dependencies
```

**2. Read-then-write through JPA, even inside `@Transactional`:**

```java
@Transactional
void withdraw(long id, long amount) {
    Account a = repo.findById(id).orElseThrow();      // two requests both read balance = 100
    a.setBalance(a.getBalance() - amount);            // both write 100 - amount: lost update
}
```

`@Transactional` at READ COMMITTED does **not** prevent it. Pick one: `@Version` (optimistic, retry on `OptimisticLockException`), `@Lock(PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`), or a single `UPDATE account SET balance = balance - :amt WHERE id = :id AND balance >= :amt` and check the row count.

**3. "Create if it doesn't exist"** (email sign-up, creating a wallet): two requests both see "doesn't exist". Put a **unique constraint** in place and catch `DataIntegrityViolationException` instead of `existsBy...` followed by `save`.

Test with Testcontainers on a real DB and 50 threads released together; H2 locks differently and easily gives a false green.
::::
