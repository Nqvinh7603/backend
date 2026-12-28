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

`synchronized` only locks the method body, while Spring's proxy commits after the method returns. A request that gets in between the two reads the old stock.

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
2. A JVM lock doesn't stop other instances.
3. Let the database guard the stock.

## 1. Spring's proxy commits after `synchronized` releases the lock

A test has 50 threads buy a product with 10 left. It expects exactly 10 orders to succeed and gets more. This is the real order of one call:

1. The proxy opens a transaction.
2. Thread A enters the method, takes the lock, reads the stock and subtracts 1.
3. The method returns and releases the lock.
4. The proxy commits.

Thread B can take the lock right after step 3. A hasn't committed yet, so B reads the same number A read, and both of them buy the same item.

## 2. Subtract stock with one conditional UPDATE

Move both the check and the subtraction into the database:

```java
@Modifying
@Query("update Product p set p.stock = p.stock - 1 where p.id = :id and p.stock > 0")
int decrease(long id);   // 0 means sold out
```

The database locks the row until commit, so two `UPDATE`s on the same row run one after the other. The later one checks `stock > 0` on the new value, and this stays correct with many pods.

If you have to read, do a more complex calculation and then write, use `@Version` or `SELECT ... FOR UPDATE`.

## Follow-up questions

- **What if `synchronized` goes on a caller outside the transaction?** The commit then happens inside the lock, so one JVM is correct, but 2 pods still oversell.
- **Optimistic or pessimistic?** See [Optimistic or pessimistic locking?](https://steelreed.com/en/interview/transactions/optimistic-vs-pessimistic-locking/).
- **Trap:** Seeing a single-threaded test pass and calling it fixed. The bug only shows when many threads buy at once.
