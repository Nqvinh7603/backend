---
title: "What is AOP in Spring? In what order do advice types run, and which aspect runs first when several match?"
level: mid
access: pro
order: 110
tags: [aop, aspect, advice]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-jdk-dynamic-proxy-vs-cglib, transactional-self-invocation-rollback-rules]
---

## Short answer

AOP separates cross-cutting concerns (transactions, logging, metrics, security, retry) from business logic. An aspect is the module holding that logic; a join point is where it can hook in (in Spring AOP, only method calls); a pointcut is the expression selecting join points; advice is the code run there (`@Before`, `@AfterReturning`, `@AfterThrowing`, `@After`, `@Around`). When several aspects match, they are sorted by `@Order`: a lower number means higher precedence, i.e. the outermost layer, entering first and leaving last.

## Deep dive

Within one aspect the order is: `@Around` (before `proceed`) → `@Before` → method → `@AfterReturning` or `@AfterThrowing` → `@After` (like finally) → `@Around` (after part). Use `@Around` when you need to control the invocation: timing, retry, caching, changing arguments or results; otherwise prefer narrower advice for readability.

```java
@Aspect @Component @Order(1)        // outermost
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

A real ordering example: retry on deadlock must wrap **outside** the transaction. If retry sits inside, the retry reuses a transaction the database already rolled back and fails again. `@EnableTransactionManagement` defaults to the lowest precedence (`LOWEST_PRECEDENCE`), so an `@Order(1)` aspect ends up outside it. With Spring Retry, `@Retryable` should likewise sit on an outer service or have higher precedence.

Spring AOP vs AspectJ:

| | Spring AOP | AspectJ |
|---|---|---|
| Mechanism | Runtime proxies | Bytecode weaving (compile/load time) |
| Join points | Only public methods of beans | Methods, constructors, fields, even self-invocation |
| Scope | Spring beans only | Any object |

## Tips & follow-ups

- Follow-up: two advice methods of the same type in one aspect have no guaranteed order; split them into separate aspects if it matters.
- Scoring point: name the patterns underneath: Proxy, Template Method (`JdbcTemplate`), Factory (`BeanFactory`), Observer (events), Chain of Responsibility (filter chain).
- Retry is only safe when the operation is idempotent or the whole transaction is re-run.
- **Common misconception:** "`@Order(1)` runs first so it also finishes first". It enters first but exits last, like the outer shell.
