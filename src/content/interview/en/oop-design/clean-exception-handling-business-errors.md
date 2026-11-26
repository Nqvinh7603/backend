---
title: "How do you handle errors cleanly: checked or unchecked for business errors, and why never swallow exceptions?"
level: mid
access: pro
order: 260
tags: [exception, clean-code, spring]
posts: [clean-code-loi-boundary-va-refactor, template-method-va-composition]
related: [clean-code-naming-and-functions, adapter-pattern-vs-facade-decorator]
---

## Short answer

`catch (Exception e) {}` silently turns errors into wrong data: the system continues in a broken state with no log to investigate. For business errors in a Spring service, use well-named unchecked exceptions (`InsufficientBalanceException`) extending a common base, handled centrally in a `@RestControllerAdvice` that returns a standard response (RFC 9457 `ProblemDetail`). A practical reason: `@Transactional` by default rolls back only on unchecked exceptions.

## Deep dive

### Checked vs unchecked
- Checked exceptions force `throws` on every layer, are painful through lambdas/streams, and end up wrapped or swallowed just to compile.
- `@Transactional` rolls back by default on `RuntimeException` and `Error`; checked exceptions **commit**, unless you declare `rollbackFor`.
- Lombok's `@SneakyThrows` throws checked exceptions past the compiler → `@Transactional` still treats them as checked and commits half-done data; callers don't know to catch them either.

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

### What a good error message contains
What failed, with which data (id, received value, expected value), and if possible how to fix it. Keep the `cause` when wrapping (`new XxxException(msg, e)`) so the stack trace survives. Log messages can be detailed; client-facing messages must not leak sensitive details (SQL, stack traces) and should carry a stable `code` clients can handle.

### When to catch
Only when you can *do something*: retry, fall back, translate into a domain error at a boundary (adapter), or add context and rethrow. Otherwise let it propagate to the central handler. If you truly must ignore one, log it with a reason and comment why.

## Tips & follow-ups

- Don't use exceptions for normal control flow; predictable outcomes (not found) can be an `Optional` or a sealed result.
- Log in one place (the handler); avoid log-and-rethrow producing many lines for one error.
- Senior angle: classify 4xx (client can fix) vs 5xx (system) errors, and retryable vs non-retryable.
- **Common misconception:** "`@Transactional` rolls back on any exception." Checked exceptions still commit by default.
