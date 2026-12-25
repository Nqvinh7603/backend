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

**AOP** pulls **cross-cutting** work (transactions, logging, retry) out of business code and runs it through a **proxy**. When several aspects match, **`@Order`** decides: the smaller number is the **outer shell**, entering first and leaving last.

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

## 1. What are the main concepts?

Like Russian nesting dolls: each aspect is a shell around the method, and the outer one opens first and closes last.

- **Aspect**: a module holding cross-cutting logic.
- **Pointcut**: picks which methods, e.g. `@annotation(RetryOnDeadlock)`.
- **Advice**: the code that runs there: `@Before`, `@AfterReturning`, `@AfterThrowing`, `@After`, `@Around`.

## 2. In what order do advices in one aspect run?

```text
@Around (before) → @Before → method
→ @AfterReturning or @AfterThrowing → @After (like finally)
→ @Around (after)
```

## 3. Why must retry sit outside the transaction?

If retry is inside, the retry still uses the **already rolled-back transaction** and fails. The transaction has the lowest priority by default, so give retry `@Order(1)` to wrap it: **each attempt opens a new transaction**.

## Follow-up questions

- **Spring AOP vs AspectJ?** Spring AOP uses proxies and only intercepts calls that go through them; AspectJ rewrites bytecode and catches self-invocation too.
- **Is retry safe?** Only if the operation is idempotent or the whole transaction reruns.
- **Trap:** "`@Order(1)` runs first so it finishes first." It enters first but leaves last.
