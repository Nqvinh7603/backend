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

Create a `@LogTime` annotation, then write an `@Aspect` class with an `@Around` advice on an `@annotation(...)` pointcut. Any method carrying `@LogTime` gets wrapped by the advice, with no change to business code.

| Step | What you do |
|---|---|
| 1 | Create the annotation, `@Retention(RUNTIME)` |
| 2 | Write an `@Aspect` + `@Component` class |
| 3 | Put the annotation on a bean's method |

**3 points to say:**

1. The annotation needs `@Retention(RUNTIME)`.
2. The aspect must be a bean: add `@Component`.
3. Only Spring bean methods get wrapped.

## 1. What does the annotation look like?

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface LogTime { }
```

## 2. How do you write the aspect?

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

Usage: put `@LogTime` on a method of a `@Service`.

## 3. Why not log inside the method?

Logging, timing and auditing repeat across many methods. One aspect keeps business code clean, and a change happens in one place.

## Follow-up questions

- **How do you read the annotation's attributes?** Write `@annotation(logTime)` and add a `LogTime logTime` parameter to the advice method.
- **What else is this used for?** Auditing, permission checks, retry, rate limiting.
- **Trap:** "The annotation works on any method." A `private` method, or one called with `this.` inside the same class, does not go through the proxy.
