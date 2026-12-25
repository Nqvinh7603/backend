---
title: "AI fixed overselling with `synchronized` on a `@Transactional` method, yet a parallel test still sells more than the stock. Why?"
level: mid
access: pro
order: 350
subtopic: concurrency-control
tier: extended
tags: [spring, transactional, synchronized, race-condition, ai-generated-code]
posts: [ba-cau-tu-hoi-khi-review-code-ai, transaction-isolation-locking]
related: [check-then-act-race-get-or-create, optimistic-vs-pessimistic-locking, transactional-self-invocation-rollback-rules]
quiz:
  question: "`@Transactional public synchronized void buy(id)` reads stock, subtracts 1, saves. Two requests arrive together with 1 item left. What happens?"
  options:
    - "It can still sell 2: the lock is released when the method returns, but the proxy commits after that"
    - "It sells only 1, because `synchronized` runs the requests one by one"
    - "Spring fails at startup because `synchronized` cannot be combined with `@Transactional`"
    - "The second request always deadlocks and times out"
  answer: 0
  why: "The proxy opens the transaction, calls the method (lock taken here), the method returns and releases the lock, then the proxy commits. Request B gets in, reads a snapshot without A's commit and also sees 1. With several instances a JVM lock is useless anyway."
  wrong:
    - "`synchronized` only queues the method body. The commit happens outside the lock, so the next request gets in and still reads 1."
    - "Spring has no such check. The code compiles and runs fine; the bug only shows under concurrent load."
    - "There is no wait cycle: the monitor is released as soon as the method returns, and the second request simply proceeds."
---

## Short answer

`synchronized` locks the **method body**, but Spring's proxy **commits after the method returns**. In that gap another request reads stale data. The lock also lives in **one JVM** only.

```mermaid
flowchart TD
  P["Proxy: begin transaction"] --> L["synchronized: take lock"]
  L --> M["Read stock = 1, set to 0"]
  M --> U["Release lock"]
  U --> C["Proxy: commit"]
  U -.->|"B gets in here, still reads 1"| B["Oversold"]
```

**3 points to say:**

1. The lock is released before the commit.
2. It does not stop other instances.
3. Let the database guard it: a `WHERE` condition, a version, `FOR UPDATE`.

## 1. Why does the test still oversell?

Like handing back the room key before the cleaning is done: the next person walks into a messy room.

The real order: proxy begins the transaction → enters the method, takes the lock → subtracts stock → **releases the lock** → proxy **commits**. Request B takes the lock right after A releases it, but A has not committed, so B still reads `stock = 1`.

## 2. How do you fix it?

Let the database check and subtract in one statement:

```java
@Modifying
@Query("update Product p set p.stock = p.stock - 1 where p.id = :id and p.stock > 0")
int decrease(long id);   // 0 means sold out
```

If you must read and compute something more complex, use an **optimistic lock** (`@Version`) or `SELECT ... FOR UPDATE`.

## Follow-up questions

- **Move `synchronized` to a caller outside the transaction?** The gap is gone in one JVM, but it still breaks with 2 pods.
- **Optimistic or pessimistic?** See [Optimistic or pessimistic locking?](https://steelreed.com/en/interview/transactions/optimistic-vs-pessimistic-locking/).
- **Trap:** "A single-threaded test passes, so it is correct." This bug only shows up in parallel, e.g. 50 threads buying an item with 10 left.
