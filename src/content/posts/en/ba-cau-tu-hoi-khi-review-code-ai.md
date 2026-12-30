---
title: "3 questions to ask when reviewing AI-written code"
description: "AI-written code often passes every test, then breaks when a customer clicks twice, when a call is sent again, or when something fails halfway. This post reads one Spring payment method with those three questions."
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
When you review AI-written code, picture two requests arriving together, then a call being sent again, then an error thrown in the middle. The tests that come with the PR usually run one thread, once, with every step going well. All three questions can be written as tests, so have the AI write them before you approve.
:::

A PR written by AI: 200 lines, green tests. You read it once, it looks fine, you approve. Three weeks later some orders have been charged twice and the store has oversold 12 items. The payment part of that PR:

```java
@Transactional
public void pay(long orderId) {
    Order order = orderRepo.findById(orderId).orElseThrow();
    if (order.isPaid()) return;                       // already paid, nothing to do
    paymentGateway.charge(order.total());             // calls the payment gateway, real money
    order.markPaid();
    stockService.decrease(order.items());
}
```

The tests only cover one buyer, one click, items in stock. To see the bugs, read it three more times, each time with a different situation in mind.

## Two simultaneous requests charge the customer twice

**After a double click, both requests read `isPaid() = false` and both charge. Let the database block the second one with a conditional `UPDATE`.**

| Approach | Does it block? | Why |
| --- | --- | --- |
| `@Transactional` | No | At the default isolation level, two transactions can still read the same old state |
| `synchronized` | Not enough | The lock is released while [the transaction hasn't committed yet](https://steelreed.com/en/interview/transactions/synchronized-transactional-lock-before-commit/), and with two pods, each pod has its own lock |
| `UPDATE orders SET status = 'PAYING' WHERE id = ? AND status = 'NEW'` | Yes | Both requests have to go through the database. The one that changes one row continues, the one that gets 0 rows stops |

In a review, a `find` followed by an `if` followed by a `save` is reason enough to ask this question.

## Retrying a payment after a timeout needs an idempotency key

**A timeout doesn't tell you whether the customer was charged, so every retry must carry the same idempotency key, a fixed code for this exact piece of work.**

The gateway may have taken the money and its answer got lost. Call again and you may charge twice; don't, and the order stays stuck.

```java
paymentGateway.charge(order.total(), "order-" + orderId);   // gateway returns the old result on a repeated key
```

- If you see `UUID.randomUUID()` generated right before the call, there is effectively no key, because every retry gets a different one.
- The receiving side gets duplicates too: the gateway sends its webhook twice, Kafka redelivers a message after a rebalance. Store the event's id in a column with a unique constraint, and when the second insert fails, skip the event.

## Rollback cannot refund a charge made through the gateway

**Rollback only undoes what lives in your own database. If `decrease` throws, the order returns to "unpaid" but the customer's money is gone.**

Calling the gateway inside the transaction also holds a connection the whole time. Spring Boot's default pool has 10 of them, so if the gateway slows down, ten paying customers are enough to leave the whole app waiting.

Split the work into two steps:

1. A short transaction: change the order's status, decrease the stock, and write a row to an outbox table saying this order needs to be charged. If the item is sold out, it fails here, before any charge.
2. After the commit, a job reads the outbox, calls the gateway and updates the order. If the charge fails, it puts the items back in stock.

In return, customers see "processing" for a while, and you need to sweep up orders stuck in that state. Since this is customers' money, the extra work is worth it.

## Three tests: race condition, retry and failure halfway

**Asking the three questions is your job, but the AI can write the tests, as long as they fail on the broken code.**

- Let 20 threads call `pay` on one order at once (`ExecutorService` and `CountDownLatch`). The fake gateway may receive only one call.
- Let the first call time out, then call again. Both calls to the gateway must carry the same key.
- Let the last step throw, then read the database again and check that order, stock and money agree.

The first test has to run against a real database, for example through Testcontainers, because a mocked repository doesn't lock any rows. Run all three on the old code first: a test that is already green there isn't checking the right thing yet.

Two more bugs slip past single-threaded tests: [`parallelStream` inside `@Transactional`](https://steelreed.com/en/interview/concurrency/parallel-stream-inside-transactional/) and [`@Cacheable` returning someone else's profile](https://steelreed.com/en/interview/caching-redis/cacheable-key-leaks-user-data/). For a fuller list to review PRs with, see the [risk-based checklist for AI-written code](https://steelreed.com/en/posts/duyet-code-ai-viet/).

## Exercises

### Exercise 1: A Kafka consumer that hands work to a thread pool

AI changed a Kafka consumer: the listener now just calls `executor.submit(...)` and returns, and lag drops from 50,000 to 0. You are reviewing the PR. Which of the three questions catches the bug?

::::deep[Solution to Exercise 1]
The third one, failing halfway. Once the listener returns, the offset gets committed while the work is still sitting in the pool. If the pod dies at that moment, that work is gone and Kafka won't deliver it again. Lag reached 0 only because of the early commit. Details in [Kafka consumer handing records to a thread pool](https://steelreed.com/en/interview/messaging-kafka/kafka-consumer-thread-pool-offset-loss/).
::::

## Useful phrases for interviews

- "AI-generated tests mostly cover the happy path, so I ask what happens with two requests at once."
- "Two concurrent requests caused a race condition; a unique constraint fixed it."
- "We pass an idempotency key to the payment gateway, so a retry never charges twice."
- "Rollback cannot undo an external side effect, so we call the gateway after commit."
- "We write to an outbox table and publish after commit."
