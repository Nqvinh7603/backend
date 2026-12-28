---
title: "How do you write a custom annotation and use Spring AOP to log a method's run time?"
level: junior
access: pro
order: 420
subtopic: aop-proxy
tags: [aop, custom-annotation, logging]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-aop-advice-types-around-vs-before-after, spring-aop-aspect-not-triggered-self-invocation-private]
quiz:
  question: "You have a `@LogTime` annotation and a class annotated only with `@Aspect`, but the advice never runs. What is missing?"
  options:
    - "`@Transactional` on the aspect class"
    - "`@Component`: the aspect must be a Spring bean"
    - "`@Autowired` on the advice method"
    - "The `final` keyword on the aspect class"
  answer: 1
  why: "`@Aspect` only marks the class as an aspect; component scanning does not pick it up. Add `@Component` (or declare a `@Bean`) so Spring creates the bean and applies the advice."
  wrong:
    - "`@Transactional` opens a transaction; it has nothing to do with Spring finding the aspect."
    - "Spring calls the advice method through the pointcut; it needs no `@Autowired`."
    - "`final` does not help Spring find the aspect."
---

## Short answer

Create a `@LogTime` annotation, then write an aspect with an `@Around` advice on an `@annotation(...)` pointcut. Every method carrying `@LogTime` gets timed.

| Step | What you do |
|---|---|
| 1 | Create the annotation, `@Retention(RUNTIME)` |
| 2 | Write an `@Aspect` + `@Component` class |
| 3 | Put the annotation on a bean's method |

**3 points to say:**

1. The annotation needs `@Retention(RUNTIME)`.
2. The aspect must be a bean: add `@Component`.
3. Only Spring bean methods get wrapped.

## 1. Declaring `@LogTime` with `RUNTIME`

Two `System.nanoTime()` lines and a log line, copied into twenty methods, make sixty lines that have nothing to do with the business. Replace them with one annotation:

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface LogTime { }
```

Without `RUNTIME`, Java falls back to `CLASS` and Spring can't read the annotation while the app runs.

## 2. The aspect that times `@LogTime` methods

```java
@Aspect
@Component
class LogTimeAspect {
    @Around("@annotation(com.shop.LogTime)")
    Object log(ProceedingJoinPoint pjp) throws Throwable {
        long start = System.nanoTime();
        try {
            return pjp.proceed();
        } finally {
            log.info("{} took {} ms", pjp.getSignature().getName(),
                (System.nanoTime() - start) / 1_000_000);
        }
    }
}
```

`proceed()` runs the real method. The log line sits in `finally`, so a method that throws is logged too. To change the log format, you edit only this aspect.

## 3. Without `@Component` the advice never runs

`@Aspect` only marks the class; component scanning doesn't turn it into a bean. The app starts normally and logs nothing. Add `@Component`, or declare the aspect as a `@Bean`.

## Follow-up questions

- **How do you read the annotation's attributes?** Write `@annotation(logTime)` and add a `LogTime logTime` parameter to the advice method.
- **What else is this used for?** Auditing, permission checks, retry, rate limiting.
- **Trap:** Putting `@LogTime` on a `private` method, or calling the method with `this.` inside the same class. The call doesn't go through the proxy, so nothing is logged.
