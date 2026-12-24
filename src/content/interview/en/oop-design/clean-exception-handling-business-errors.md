---
title: "How do you handle errors cleanly: checked or unchecked for business errors, and why never swallow exceptions?"
level: mid
access: pro
order: 630
subtopic: clean-code
tags: [exception, clean-code, spring]
posts: [clean-code-loi-boundary-va-refactor, template-method-va-composition]
related: [clean-code-naming-and-functions, adapter-pattern-vs-facade-decorator, java-checked-vs-unchecked-exceptions, spring-restcontrolleradvice-exception-handling]
quiz:
  question: "A `@Transactional` method writes to the DB, then throws `InsufficientFundsException extends Exception` (checked). What happens by default?"
  options:
    - "The transaction rolls back, as with any exception"
    - "The transaction still commits; by default only unchecked ones roll back"
    - "Spring wraps it in a `RuntimeException` and rolls back"
    - "Compile error: `@Transactional` methods cannot throw checked exceptions"
  answer: 1
  why: "By default `@Transactional` rolls back only on unchecked exceptions and `Error`; a checked exception still commits. That is one reason business errors should be unchecked."
  wrong:
    - "By default Spring rolls back only on `RuntimeException` and `Error`; checked exceptions are not included."
    - "Spring does not wrap your exception: it propagates as is after the commit. Rolling back needs `rollbackFor`."
    - "A `@Transactional` method can declare a checked exception in `throws` as usual; the compiler does not object."
---

## Short answer

**Swallowing an exception** (`catch (Exception e) {}`) turns an error into **silently wrong data**. Business errors should be **named unchecked exceptions**, handled in one place in **`@RestControllerAdvice`**.

```mermaid
flowchart TD
  S["Service throws<br/>InsufficientBalanceException"] --> T["@Transactional rollback"]
  T --> H["@RestControllerAdvice"]
  H --> P["ProblemDetail RFC 9457"]
```

**3 points to say:**

1. Never swallow exceptions: a silent error is worse than a crash.
2. Business errors are unchecked, with a `code`.
3. Checked exceptions don't roll back by default.

## 1. Why must you never swallow an exception?

Like switching off a fire alarm because it's noisy: it stops beeping but the house is still burning. The system keeps running in a broken state and leaves no log.

## 2. Why should business errors be unchecked?

- **Checked** ones force `throws` on every layer and are awkward in lambdas, so people swallow them to get done.
- **`@Transactional`** rolls back by default only on unchecked exceptions and `Error`; a checked one **still commits**.

```java
public abstract class BusinessException extends RuntimeException {
    private final String code;   // "BALANCE_INSUFFICIENT": clients act on the code
    protected BusinessException(String code, String msg) { super(msg); this.code = code; }
}
```

A shared handler maps the `code` to an HTTP status and a `ProblemDetail` (the standard error format, RFC 9457). Details in [Handling errors with @RestControllerAdvice](https://steelreed.com/en/interview/spring-boot/spring-restcontrolleradvice-exception-handling/).

## 3. When should you catch an exception?

Only when you **can do something**:
- retry or use a fallback;
- translate to a domain error in an adapter, keeping the `cause`: `new XxxException(msg, e)`;
- add context and rethrow.

Otherwise let it reach the shared handler and log it there, once.

## Follow-up questions

- **Should "not found" be an exception?** Usually not; use `Optional` or a typed result.
- **What makes a good error message?** What failed and with which data; never show SQL or stack traces to clients.
- **Trap:** "`@Transactional` rolls back on any exception." A checked exception still commits by default.
