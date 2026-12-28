---
title: "What is AOP in Spring? In what order do advice types run, and which aspect runs first when several match?"
level: mid
access: pro
order: 430
subtopic: aop-proxy
tags: [aop, aspect, advice]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-jdk-dynamic-proxy-vs-cglib, transactional-self-invocation-rollback-rules]
quiz:
  question: "A method has both a retry aspect and `@Transactional`. To run each retry in a new transaction, how do you set `@Order`?"
  options:
    - "Give the transaction a lower `@Order` than retry so it wraps outside"
    - "Give both aspects the same `@Order` so they run in parallel"
    - "`@Order` only applies to filters, it does not affect aspects"
    - "Give retry a lower `@Order` than the transaction so it wraps outside"
  answer: 3
  why: "A lower `@Order` is the outer shell: in first, out last. With retry outside, each attempt opens a new transaction; with the transaction outside, retry reruns inside an already broken transaction."
  wrong:
    - "With the transaction outside, every retry reruns inside the same transaction, which is usually broken after the first failure."
    - "Aspects never run in parallel; they nest. With the same `@Order`, the nesting order is undefined."
    - "`@Order` also sets the order of aspects: the lower number wraps outside."
---

## Short answer

AOP gathers work repeated across many methods (transactions, logging, retry) into aspects that run through a proxy. With several aspects, the smaller `@Order` wraps outside: first in, last out.

```mermaid
flowchart TD
  C["Caller"] --> R["Retry: lower @Order<br/>outer shell"]
  R --> T["Transaction: higher @Order"]
  T --> M["Business method"]
  M -->|"exits in reverse"| R
```

**3 points to say:**

1. AOP separates cross-cutting work from business code.
2. Smaller `@Order` is the outer shell.
3. Retry must wrap the transaction.

## 1. The aspect, pointcut and advice behind a retry

Any method that writes to the DB can hit a deadlock and need another run. Instead of copying a retry loop into each one, you write it once in a class called an aspect. The pointcut selects the methods it applies to, for example `@annotation(RetryOnDeadlock)`. The code that runs there is the advice.

## 2. The order of advice within one aspect

```text
@Around (before) → @Before → method
→ @AfterReturning or @AfterThrowing → @After (like finally)
→ @Around (after)
```

`@Around` is outermost, so its first half runs before everything and its second half runs last.

## 3. Retry gets a smaller `@Order` than the transaction

On a deadlock the DB cancels the transaction. If retry sits inside, the next attempt still uses that broken transaction and fails again. With retry outside, Spring finishes the rollback and the next attempt opens **a new transaction**.

The transaction aspect has the lowest priority by default, so putting `@Order(1)` on retry is enough. If two aspects share the same `@Order`, their nesting order is undefined.

## Follow-up questions

- **Spring AOP vs AspectJ?** Spring AOP only intercepts calls that go through the proxy; AspectJ rewrites bytecode, so it catches self-invocation too.
- **Is retry safe?** Only if the operation is idempotent or the whole transaction reruns from the start.
- **Trap:** Thinking `@Order(1)` finishes first because it enters first. It leaves last, so timing measured there includes every aspect inside it.
