---
title: "Asked \"why doesn't @Transactional work\" in an interview: 5 causes and a model answer"
description: "\"Why didn't @Transactional roll back?\" comes up in almost every Spring interview. The interviewer wants to hear that you understand proxies. A 30-second model answer, the 5 common causes with their fixes, and the follow-up questions that usually come next."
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
- The interviewer doesn't need you to recite the docs. They want to hear: **`@Transactional` works through a proxy**, and anything that skips the proxy gets no transaction.
- **Cause 1:** a method calls another method in the same class (`this.save()`), bypassing the proxy.
- **Causes 2 and 3:** the method is `private` or `final`; checked exceptions **don't roll back** by default.
- **Causes 4 and 5:** your own `try/catch` swallows the exception; the work runs on **another thread** (`@Async`, parallel streams).
- Naming each cause **and its fix** is enough to pass this question at mid level.

**Read on if:** you have a Spring Boot interview coming up and only know "add `@Transactional` and you get a transaction".
:::

## 1. What the interviewer wants to hear

The question usually sounds like: "I added `@Transactional`, it failed halfway, and the data was still saved. Why?". It separates people who use the framework out of habit from people who know how it works.

There is one key idea: Spring wraps the bean in a **proxy**. The proxy opens a transaction before calling the real method and commits or rolls back afterwards. Any call that **doesn't go through the proxy** gets no transaction.

## 2. A 30-second model answer

> "`@Transactional` works through a Spring AOP proxy. So it has no effect when a method calls another method in the same class, when the method is private or final, or when the object isn't a Spring bean. Also, by default Spring only rolls back on RuntimeException and Error; a checked exception still commits unless you set `rollbackFor`. And if I catch the exception myself without rethrowing, Spring never sees the error, so it commits."

## 3. The five common causes

| # | Cause | Fix |
|---|---|---|
| 1 | Calling `this.method()` in the same class | move it to another bean, or use `TransactionTemplate` |
| 2 | `private` or `final` method | make it `public`, not `final` |
| 3 | Throwing a checked exception | `rollbackFor = Exception.class` |
| 4 | `try/catch` swallows the exception | rethrow, or `setRollbackOnly()` |
| 5 | Running on another thread | each thread opens its own transaction |

Go deeper on each:

- [@Transactional pitfalls: self-invocation, checked exceptions, readOnly](https://steelreed.com/en/interview/transactions/transactional-self-invocation-rollback-rules/)
- [Self-invocation fixes compared](https://steelreed.com/en/interview/transactions/transactional-self-invocation-fixes-compared/)
- [JDK dynamic proxies and CGLIB](https://steelreed.com/en/interview/spring-boot/spring-jdk-dynamic-proxy-vs-cglib/)
- [Parallel streams inside @Transactional](https://steelreed.com/en/interview/concurrency/parallel-stream-inside-transactional/)

## 4. Common follow-up questions

**"The inner method fails, the outer method catches it and carries on, then commit throws `UnexpectedRollbackException`. Why?"**
The inner method shares the transaction (`REQUIRED`), so its failure marks the whole transaction rollback-only. Use `REQUIRES_NEW` for the part that is allowed to fail on its own. Review: [REQUIRES_NEW and NESTED](https://steelreed.com/en/interview/transactions/transactional-propagation-requires-new-nested/).

**"Does `readOnly = true` block writes?"**
Not quite. Entity changes inside it are silently lost, with no error. Review: [what readOnly actually does](https://steelreed.com/en/interview/transactions/transactional-readonly-what-it-does/).

**"Does putting `synchronized` on a `@Transactional` method prevent duplicates?"**
No, the lock is released before the proxy commits. Review: [synchronized and @Transactional](https://steelreed.com/en/interview/transactions/synchronized-transactional-lock-before-commit/).

## 5. What order to study in

1. What a proxy is, and why a same-class call loses the transaction.
2. Rollback rules: unchecked rolls back, checked commits.
3. Propagation: `REQUIRED` and `REQUIRES_NEW`.
4. `readOnly`, timeouts and long transactions.

All transaction questions, easy to hard: [Transaction interview prep](https://steelreed.com/en/interview/transactions/).
