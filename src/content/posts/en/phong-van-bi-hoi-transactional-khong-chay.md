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

"`place` clearly has `@Transactional`, so why was there no rollback?" Many people find one bug and stop there. This code has two.

## Calling a method in the same class bypasses the proxy

The first bug is the line that calls `place(o)`. Spring doesn't change the code of `OrderService`. At startup it creates another object around it, called a proxy, and hands that object to anyone who injects `OrderService`. When a controller calls `place`, it meets the proxy first. The proxy opens a transaction, calls the real method, then commits or rolls back.

`importAll` is already inside the real object. The line `place(o)` means `this.place(o)`: it goes straight to the method, and the proxy never knows about the call. No transaction is opened, so `save` has already stored its row by the time the invoice is written.

The fix I would reach for first is moving `place` to another bean, say `OrderWriter`, and injecting that. If only a few lines need a transaction, wrap those lines in a `TransactionTemplate` and skip the extra class. The other options are in [this comparison](https://steelreed.com/en/interview/transactions/transactional-self-invocation-fixes-compared/).

## A checked exception does not roll back the transaction

You split the bean, run it again, and order 213 is still in the table. This time there really was a transaction. The second bug is the type of exception: `invoiceFile.write` throws `IOException`, a checked exception, and by default Spring only rolls back on `RuntimeException` and `Error`. On an `IOException` it commits first and then lets the exception out.

Adding `rollbackFor = Exception.class` to the annotation fixes it. Since Spring 6.2 you can also change the rule for the whole app with `@EnableTransactionManagement(rollbackOn = ALL_EXCEPTIONS)`, so nobody has to remember it on each method. The full rules are in [@Transactional pitfalls](https://steelreed.com/en/interview/transactions/transactional-self-invocation-rollback-rules/).

## A model answer for when @Transactional has no effect

Many interviewers show no code and simply ask: "tell me some cases where `@Transactional` has no effect". You have about half a minute:

> "`@Transactional` works through a Spring proxy, so first I check whether the call goes through that proxy. A call within the same class, or a private or final method, gets no transaction. If it does go through, I look at the exception: by default only RuntimeException and Error roll back, and a checked exception still commits unless rollbackFor is set. After that I look for a catch block that hides the exception, or writes running on another thread."

Telling it in the order you would debug is easier to remember than a list of five causes. Any part of it can get one deeper question.

A `private` method is skipped with no error at all. Don't say "it must be public", though: since Spring 6, `protected` and package-private methods are transactional too when the proxy is made with CGLIB. `final` is stranger. The proxy can't override the method, so the code runs on the proxy object itself, where `orderRepo` is `null`, and you usually get a `NullPointerException` before you even think about transactions. The reason is in [JDK dynamic proxies and CGLIB](https://steelreed.com/en/interview/spring-boot/spring-jdk-dynamic-proxy-vs-cglib/).

If you `catch` and only write a log line, the proxy sees a method that ended normally, and commits. Rethrow it. If the exception really has to stay inside, call `TransactionAspectSupport.currentTransactionStatus().setRollbackOnly()`.

A transaction belongs to the thread that opened it. Writes inside `@Async` or a [parallel stream](https://steelreed.com/en/interview/concurrency/parallel-stream-inside-transactional/) run on another thread with another connection, so they stay even when the outer method rolls back. Each thread has to open its own transaction.

## Follow-ups on REQUIRES_NEW, readOnly and synchronized

"The inner method fails, the outer one catches it and carries on, and then commit throws `UnexpectedRollbackException`." Both methods share one transaction (`REQUIRED` is the default), so when the inner one throws, the whole transaction is marked rollback-only. A part that is allowed to fail on its own, such as an audit entry, can run with `REQUIRES_NEW`. Mention the downside as well: each request then holds two connections at once. See [REQUIRES_NEW and NESTED](https://steelreed.com/en/interview/transactions/transactional-propagation-requires-new-nested/).

"Does `readOnly = true` block writes?" With Hibernate entities you can call setters all you like: no error, and no UPDATE either. The change is silently lost, which is worse than being blocked. See [what readOnly actually does](https://steelreed.com/en/interview/transactions/transactional-readonly-what-it-does/).

"Can I add `synchronized` to a `@Transactional` method so we never sell the same item twice?" No, because the lock is released when the method ends and the proxy commits after that. The next request can run in between and read the old number. See [synchronized and @Transactional](https://steelreed.com/en/interview/transactions/synchronized-transactional-lock-before-commit/).

## Reproduce the @Transactional bug before the interview

Rebuild the code from the top of this post on your own machine, print `TransactionSynchronizationManager.isActualTransactionActive()` inside `place`, and count the rows after each fix. You will see `false` with one row, then `true` and still one row, and finally `true` with no rows.

If you have time left, go on to propagation, `readOnly` and timeouts in the [transaction interview section](https://steelreed.com/en/interview/transactions/).
