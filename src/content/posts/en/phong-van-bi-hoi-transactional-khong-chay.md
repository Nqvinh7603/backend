---
title: "Asked \"why doesn't @Transactional work\" in an interview: 5 causes and a model answer"
description: "The code has @Transactional, it failed, and the data is still in the table. How to trace the cause from the Spring proxy, an answer that fits in half a minute, and three questions interviewers tend to ask next."
date: 2026-12-21
area: spring
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "springboot"
tags: [interview, spring, transactional, proxy, transactions]
---

:::summary
`@Transactional` works through a wrapper around your bean, called a proxy. When something didn't roll back, check two things in order: did the call go through the proxy, and which exception left the method. Say that, with the fixes, and you have answered this question at mid level.
:::

The interviewer shows you the code below and tells you a story: last night it was importing 500 orders, the disk filled up at order 213, and the method failed and stopped. Order 213 should have disappeared. This morning it is still in the table, just without an invoice.

```java
@Service
class OrderService {
    public void importAll(List<Order> orders) throws IOException {
        for (Order o : orders) place(o);
    }

    @Transactional
    public void place(Order o) throws IOException {
        orderRepo.save(o);
        invoiceFile.write(o);   // disk full: IOException
    }
}
```

"`place` has `@Transactional`, so why was there no rollback?" This code has two bugs, and many people stop after finding one.

## Calling a method in the same class bypasses the proxy

**`@Transactional` only works when the call goes through the proxy. A call within the same class goes straight to the method, so no transaction is opened.**

- A controller calls `place`: it meets the proxy, the object Spring wraps around `OrderService`. The proxy opens a transaction, calls the real method, then commits or rolls back.
- `importAll` calls `place(o)`: that is `this.place(o)`, and the proxy never knows. `save` has already stored its row before the invoice is written.

Move `place` to another bean, say `OrderWriter`, and inject that. If only a few lines need a transaction, wrap them in a `TransactionTemplate`. Other options are in [this comparison](https://steelreed.com/en/interview/transactions/transactional-self-invocation-fixes-compared/).

## A checked exception does not roll back the transaction

**By default Spring only rolls back on `RuntimeException` and `Error`. On a checked exception such as `IOException` it still commits.**

That is why order 213 is still in the table after you split the bean. There are two fixes:

- One method: add `rollbackFor = Exception.class` to the annotation.
- The whole app, since Spring 6.2: `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`.

The full rules are in [@Transactional pitfalls](https://steelreed.com/en/interview/transactions/transactional-self-invocation-rollback-rules/).

## A model answer for when @Transactional has no effect

**Answer in the order you would debug: does the call pass the proxy, what type is the exception, is it caught, is it on another thread.**

> "`@Transactional` works through a Spring proxy, so first I check whether the call goes through that proxy. A call within the same class, or a private or final method, gets no transaction. If it does go through, I look at the exception: by default only RuntimeException and Error roll back, and a checked exception still commits unless rollbackFor is set. After that I look for a catch block that hides the exception, or writes running on another thread."

Any part of it can get one deeper question:

| Case | What happens |
| --- | --- |
| `private` | Skipped with no error. Don't say "it must be public": since Spring 6, `protected` and package-private methods are transactional with a CGLIB proxy |
| `final` | The code runs on the proxy object, where `orderRepo` is `null`, usually a `NullPointerException` ([JDK dynamic proxies and CGLIB](https://steelreed.com/en/interview/spring-boot/spring-jdk-dynamic-proxy-vs-cglib/)) |
| `catch` that only logs | The proxy still commits. Rethrow, or call `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()` |
| `@Async`, [parallel stream](https://steelreed.com/en/interview/concurrency/parallel-stream-inside-transactional/) | Runs on another thread, so it doesn't roll back with the outer method. Each thread must open its own transaction |

## Follow-ups on REQUIRES_NEW, readOnly and synchronized

**All three follow-ups come down to who opened the transaction, when it commits and whether Hibernate sends an `UPDATE`.**

| Question | Answer |
| --- | --- |
| The outer method caught the error, so why `UnexpectedRollbackException`? | Both share one transaction (`REQUIRED`), and the inner failure marks it rollback-only. Use `REQUIRES_NEW` for a part that may fail on its own; each request then holds two connections ([more](https://steelreed.com/en/interview/transactions/transactional-propagation-requires-new-nested/)) |
| Does `readOnly = true` block writes? | With Hibernate entities there is no error and no `UPDATE` either, so the change is lost ([more](https://steelreed.com/en/interview/transactions/transactional-readonly-what-it-does/)) |
| Can `synchronized` stop us selling the same item twice? | No. The lock is released before the proxy commits, so the next request can read the old number ([more](https://steelreed.com/en/interview/transactions/synchronized-transactional-lock-before-commit/)) |

## Reproduce the @Transactional bug before the interview

**Rebuild the code from the top of this post and count the rows after each fix, and you will see that the two bugs are separate.**

Print `TransactionSynchronizationManager.isActualTransactionActive()` inside `place`:

1. No fix: `false`, one row.
2. Bean split: `true`, still one row.
3. `rollbackFor` added: `true`, no rows.

If you have time left, go on to propagation, `readOnly` and timeouts in the [transaction interview section](https://steelreed.com/en/interview/transactions/).
