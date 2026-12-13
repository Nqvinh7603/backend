---
title: "3 questions to ask when reviewing AI-written code"
description: "AI-written code is usually right on the happy path and wrong when two requests arrive together, when it gets called twice, or when it fails halfway. Three short questions to catch those bugs in Spring code, with examples and fixes."
date: 2026-12-13
area: spring
level: mid
access: free
kind: practice
series: backend-advanced
tags: [code-review, ai-generated-code, transactional, idempotency, race-condition]
coverIcon: "lucide:scan-eye"
---

:::summary
```mermaid
flowchart LR
  C["AI-written code, tests green"] --> Q1["Two requests at once?"]
  Q1 --> Q2["Called a second time?"]
  Q2 --> Q3["Fails halfway?"]
  Q3 --> M["Merge"]
```

- AI tests usually run **one thread, once, no failures**; production is the opposite.
- Question 1: what if **two requests arrive together**? Look for read-then-write with no database guard.
- Question 2: what if it is **called again**? Retries, resent webhooks and Kafka redelivery are real.
- Question 3: if it **fails halfway**, is the data still right? Check transaction boundaries and outside calls.
- One test per question: run in parallel, call twice, throw halfway.

**Read on if:** you review PRs written by Copilot, Cursor or Claude every day.
:::

## 1. The problem

An AI-written PR: 200 lines, green tests, a confident description. Three weeks later, orders are charged twice and the store oversells 12 items. The code is not wrong on the normal path; it is wrong in three places tests never touch.

## 2. Three questions

Sample code AI wrote for "pay an order":

```java
@Transactional
public void pay(long orderId) {
    Order order = orderRepo.findById(orderId).orElseThrow();
    if (order.isPaid()) return;                       // (1) check, then act
    paymentGateway.charge(order.total());             // (3) real money inside a transaction
    order.markPaid();
    stockService.decrease(order.items());             // (3) what if this throws?
}
```

### 2.1 What if two requests arrive together?

Two clicks on "Pay" both read `isPaid() = false` and both charge. `@Transactional` does not turn **read-then-write** into one step; `synchronized` releases the lock before the commit and is useless with 2 pods.

Fix: let the database guard it, e.g. `UPDATE orders SET status = 'PAYING' WHERE id = ? AND status = 'NEW'`; 0 rows means someone else got there first.

### 2.2 What if it is called a second time?

The client times out and resends, the payment gateway sends the webhook twice, Kafka redelivers after a rebalance. Every call with a side effect needs an **idempotency key**, stored behind a unique constraint.

```java
paymentGateway.charge(order.total(), "order-" + orderId);   // gateway returns the old result on a repeated key
```

### 2.3 What if it fails halfway?

`charge` succeeds, then `decrease` throws: the transaction rolls back, the order goes back to "unpaid", but **the money is gone**. Rollback cannot undo an outside call. Also, an HTTP call inside a transaction holds a connection the whole time it waits.

Fix: write the state and an **outbox** row in a short transaction, call the gateway after commit, update the order when the result comes back.

| Question | Sign in the code | Test that proves it |
| --- | --- | --- |
| Two requests at once? | `find`, then `if`, then `save` | 20 threads at once, count the results |
| Called again? | charge, email or publish with no key | call twice, side effect happens once |
| Fails halfway? | HTTP/Kafka inside `@Transactional` | mock throws at the last step, check the data |

## 3. Working with AI

**Hand to AI:** writing the parallel test (`ExecutorService` + `CountDownLatch`), the call-twice test and the fail-halfway test for the code it just wrote.

**Check yourself in AI-written code:**

- [ ] Every read-then-write has a unique constraint, a `WHERE` condition or a version.
- [ ] Calls that charge, email or publish carry an idempotency key.
- [ ] No HTTP or Kafka calls inside `@Transactional`.
- [ ] No `synchronized`, `parallelStream` or home-made thread pool around a transaction.

## 4. Exercises

### Exercise 1: the "faster" consumer

AI changed a Kafka consumer: the listener just calls `executor.submit(...)` and returns, and lag drops from 50,000 to 0. Reviewing the PR, which of the three questions catches the bug?

::::deep[Solution to Exercise 1]
Question 3: if the pod dies with work still in the pool, the offset is already committed and the work is gone. Lag dropped because of the early commit, not because work finished. Details: [Kafka consumer handing records to a thread pool](https://steelreed.com/en/interview/messaging-kafka/kafka-consumer-thread-pool-offset-loss/).
::::

## Summary

- AI tests run one thread, once, with no failures; ask the other three questions.
- Two requests at once: let the database guard it, do not trust an `if` in code.
- Called again: every side effect needs an idempotency key.
- Fails halfway: rollback does not undo outside calls; call after commit or use an outbox.

Related interview questions: [synchronized on a @Transactional method](https://steelreed.com/en/interview/transactions/synchronized-transactional-lock-before-commit/) · [@Cacheable leaking another user's profile](https://steelreed.com/en/interview/caching-redis/cacheable-key-leaks-user-data/) · [parallelStream inside @Transactional](https://steelreed.com/en/interview/concurrency/parallel-stream-inside-transactional/). Further reading: [Reviewing AI-written code: a risk-based checklist](/en/posts/duyet-code-ai-viet).

## Useful phrases for interviews

- "AI-generated tests mostly cover the happy path, so I ask what happens with two requests at once."
- "Two concurrent requests caused a race condition; a unique constraint fixed it."
- "We pass an idempotency key to the payment gateway, so a retry never charges twice."
- "Rollback cannot undo an external side effect, so we call the gateway after commit."
- "We write to an outbox table and publish after commit."
