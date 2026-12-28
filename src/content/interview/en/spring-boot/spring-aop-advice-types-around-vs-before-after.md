---
title: "What advice types does Spring AOP have? How does @Around differ from @Before and @After?"
level: junior
access: pro
order: 410
subtopic: aop-proxy
tags: [aop, advice, around]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-aop-concepts-advice-order, spring-aop-custom-annotation-logging-aspect]
quiz:
  question: "An `@Around` advice forgets to call `pjp.proceed()`. What happens when someone calls the advised method?"
  options:
    - "Spring calls the real method itself after the advice finishes"
    - "The app fails at startup because `proceed()` is missing"
    - "The real method never runs; the caller gets what the advice returns"
    - "The real method runs twice"
  answer: 2
  why: "`@Around` wraps the whole call and decides whether the real method runs at all. The real method runs only when the advice calls `proceed()`. Without it the caller only gets what the advice returns."
  wrong:
    - "Spring does not call it for you. With `@Around`, only `proceed()` runs the real method."
    - "Spring does not check this at startup. The code runs; the real method is just skipped."
    - "A method runs twice when `proceed()` is called twice, not when it is forgotten."
---

## Short answer

Spring AOP has 5 advice types. `@Before` and `@After` only run extra code before or after the method. `@Around` wraps the whole method and decides whether to call it at all.

| Advice | Runs when |
|---|---|
| `@Before` | Before the method |
| `@AfterReturning` | The method returns normally |
| `@AfterThrowing` | The method throws |
| `@After` | Always, like `finally` |
| `@Around` | Wraps before and after |

**3 points to say:**

1. `@Around` must call `proceed()` itself.
2. `@After` runs on exceptions too.
3. Pick the weakest type that does the job.

## 1. Timing a method with `@Around`

To time a method you read the clock before it runs and again once it is done. `@Around` keeps the `start` variable across both moments:

```java
@Around("execution(* com.shop.service.*.*(..))")
public Object time(ProceedingJoinPoint pjp) throws Throwable {
    long start = System.nanoTime();
    Object result = pjp.proceed();   // runs the real method
    log.info("{} ms", (System.nanoTime() - start) / 1_000_000);
    return result;
}
```

The real method runs only at `pjp.proceed()`. Forget that line and the app still starts, but the method is skipped and the caller gets whatever the advice returns. If the advice is declared `void`, the caller always gets `null`.

## 2. Picking the advice for the job

`@Before` is enough to check a precondition or log the input. Use `@AfterReturning` to read the result, `@AfterThrowing` to count errors and `@After` for cleanup. Keep `@Around` for work that has to control the call itself, such as timing, retry or caching.

## Follow-up questions

- **Why not use `@Around` for everything?** A weaker type has fewer ways to go wrong: you cannot forget `proceed()` or forget to return the result.
- **Can `@Before` stop the method?** Yes, by throwing an exception.
- **Trap:** Logging "success" in `@After`. It still runs when the method throws, so the log is wrong; use `@AfterReturning`.
