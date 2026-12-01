---
title: "What is AOP in Spring? In what order do advice types run, and which aspect runs first when several match?"
level: mid
access: pro
order: 410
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
---

## Short answer

**AOP** pulls **cross-cutting** work (transactions, logging, metrics, retry) out of business code. When several aspects match, **`@Order`** decides: the lower number is the **outermost shell**, first in and last out.

```mermaid
flowchart TD
  C["Caller"] --> R["Retry: lower @Order<br/>outer shell"]
  R --> T["Transaction: higher @Order"]
  T --> M["Business method"]
  M -->|"exits in reverse"| R
```

**3 points to say:**

1. AOP separates **cross-cutting** concerns from business logic; Spring AOP works through **proxies**.
2. Within one aspect: **Around → Before → method → AfterReturning/AfterThrowing → After → Around**.
3. **Lower `@Order` is the outer shell**: in first, out last; that's why **retry must wrap the transaction**.

## 1. What are the core concepts?

- **Aspect**: a module holding cross-cutting logic.
- **Join point**: a place you can hook into; in Spring AOP, only a method call.
- **Pointcut**: an expression selecting join points, for example `@annotation(RetryOnDeadlock)`.
- **Advice**: the code that runs there: `@Before`, `@AfterReturning`, `@AfterThrowing`, `@After`, `@Around`.

## 2. In what order does advice run within one aspect?

```text
@Around (before proceed)
  → @Before → method
  → @AfterReturning or @AfterThrowing
  → @After (like finally)
@Around (after proceed)
```

Use `@Around` when you need to control the call: timing, retry, caching, changing arguments. Otherwise pick narrower advice; it reads better.

## 3. Why must a deadlock retry sit outside the transaction?

If the retry is inside, the next attempt still uses the transaction the DB already rolled back, and it fails. Transaction advice has the lowest precedence by default (`LOWEST_PRECEDENCE`), so `@Order(1)` sits outside it.

```java
@Aspect @Component @Order(1)        // outside the transaction
class RetryOnDeadlockAspect {
    @Around("@annotation(RetryOnDeadlock)")
    Object retry(ProceedingJoinPoint pjp) throws Throwable {
        for (int i = 1; ; i++) {
            try { return pjp.proceed(); }
            catch (CannotAcquireLockException e) { if (i == 3) throw e; Thread.sleep(50L * i); }
        }
    }
}
```

## 4. How does Spring AOP differ from AspectJ?

| Criterion | Spring AOP | AspectJ |
|---|---|---|
| Mechanism | Runtime proxy | Bytecode weaving (compile/load time) |
| Join points | Method calls through the proxy | Methods, constructors, fields, even self-invocation |
| Scope | Spring beans only | Any object |

## Follow-up questions

- **Two advice methods of the same type in one aspect?** Their order is undefined; split them into separate aspects to be sure.
- **Is retrying safe?** Only when the operation is idempotent or the whole transaction is rerun.
- **Which design patterns sit under Spring?** Proxy, Template Method (`JdbcTemplate`), Factory (`BeanFactory`), Observer (events), Chain of Responsibility (filter chain).
- **Trap:** "`@Order(1)` runs first, so it finishes first." It enters first but exits last, like an outer shell.

::::deep[Built-in retry in Spring Framework 7]
Spring Framework 7 (shipped with Spring Boot 4) brings retry into the core: `@Retryable` and `@ConcurrencyLimit` in `org.springframework.resilience.annotation`, enabled with `@EnableResilientMethods`, plus `RetryTemplate` in `org.springframework.core.retry`. The old Spring Retry project moved to maintenance mode. Whichever you use, the rule stays the same: the retry layer wraps the transaction from outside.
::::
