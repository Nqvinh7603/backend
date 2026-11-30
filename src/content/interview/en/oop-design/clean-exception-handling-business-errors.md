---
title: "How do you handle errors cleanly: checked or unchecked for business errors, and why never swallow exceptions?"
level: mid
access: pro
order: 530
subtopic: clean-code
tags: [exception, clean-code, spring]
posts: [clean-code-loi-boundary-va-refactor, template-method-va-composition]
related: [clean-code-naming-and-functions, adapter-pattern-vs-facade-decorator, java-checked-vs-unchecked-exceptions, spring-restcontrolleradvice-exception-handling]
---

## Short answer

**`catch (Exception e) {}` turns errors into silently wrong data**: the system carries on in a broken state with no log to investigate. Business errors in a Spring service should be **clearly named unchecked exceptions** (`InsufficientBalanceException`) extending one base class, **handled centrally in a `@RestControllerAdvice`** as a standard response (RFC 9457 `ProblemDetail`). The practical reason: **`@Transactional` rolls back only on unchecked exceptions by default**.

## 1. Why unchecked for business errors?

- **Checked** exceptions force `throws` on every layer and are awkward in lambdas/streams, so they often get swallowed just to compile. The general difference is in [Checked vs unchecked exceptions](/en/interview/java-core/java-checked-vs-unchecked-exceptions/).
- **`@Transactional`** rolls back by default on `RuntimeException` and `Error`; a checked exception **commits**, unless `rollbackFor` is declared.
- **Lombok `@SneakyThrows`** smuggles a checked exception past the compiler: `@Transactional` still treats it as checked and **commits half-done data**; callers don't know to catch it either.

## 2. What does a business exception class look like?

```java
public abstract class BusinessException extends RuntimeException {
    private final String code;
    protected BusinessException(String code, String message) { super(message); this.code = code; }
}
public class InsufficientBalanceException extends BusinessException {
    public InsufficientBalanceException(AccountId id, Money need, Money has) {
        super("BALANCE_INSUFFICIENT", "Account %s needs %s but has %s".formatted(id, need, has));
    }
}
```

One shared handler in a `@RestControllerAdvice` maps the `code` to an HTTP status and a `ProblemDetail`. How to write that handler is in [Why handle errors with @RestControllerAdvice](/en/interview/spring-boot/spring-restcontrolleradvice-exception-handling/).

## 3. What makes a good error message?

- **What broke, with which data**: the id, the received value, the expected value; a hint for fixing it if possible.
- **Keep the `cause`** when wrapping: `new XxxException(msg, e)`, so the stack trace isn't lost.
- **For logs**: detailed. **For clients**: no SQL or stack traces, plus a stable `code` they can act on.

## 4. When should you catch an exception?

Only when you **can do something about it**:
- retry or fall back;
- translate it into a domain error at a boundary (adapter);
- add context and rethrow.

Otherwise let it propagate to the shared handler. If you really must ignore it, **log it with a reason and comment why**.

## Summary

- Never swallow exceptions: silent errors are worse than crashes.
- Business errors: unchecked, named, with a `code`, one base class.
- Handle centrally in `@RestControllerAdvice` → `ProblemDetail`.
- Checked exceptions don't roll back `@Transactional` by default.

## Follow-up questions

- **Use exceptions for predictable outcomes?** No; "not found" can be an `Optional` or a sealed result.
- **Where do you log?** In one place (the handler); log-and-rethrow produces several lines for one error.
- **How do you classify errors?** 4xx (the client can fix it) vs 5xx (the system); retryable vs not.
- **Trap:** "`@Transactional` rolls back on every exception." Checked exceptions still commit by default.
