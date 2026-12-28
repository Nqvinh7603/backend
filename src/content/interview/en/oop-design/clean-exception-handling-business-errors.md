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

Swallowing an exception hides the error while the wrong data stays. Business errors should be clearly named unchecked exceptions, handled in one place in `@RestControllerAdvice`.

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

## 1. `catch (Exception e) {}` erases every trace of the error

A customer places an order and never gets the email. The API returned 200 and the log is empty. Only the code shows that the mail call sits inside an empty catch block, so nobody knows when it broke or how many orders it affected. If the swallowed step were a stock update, the system would keep running on wrong numbers.

## 2. A checked exception doesn't roll back `@Transactional`

By default Spring rolls back only on `RuntimeException` and `Error`. If a method writes to the DB and then throws a checked exception, the write is still committed unless you set `rollbackFor`. Checked exceptions also force `throws` on the layers above and are awkward in lambdas, so people often catch them just to move on.

That is why business errors should extend one shared unchecked class:

```java
public abstract class BusinessException extends RuntimeException {
    private final String code;   // "BALANCE_INSUFFICIENT": clients act on the code
    protected BusinessException(String code, String msg) { super(msg); this.code = code; }
}
```

A shared handler maps the `code` to an HTTP status and a `ProblemDetail` (the standard error format, RFC 9457). Details in [Handling errors with @RestControllerAdvice](https://steelreed.com/en/interview/spring-boot/spring-restcontrolleradvice-exception-handling/).

## 3. Catch an exception only when you can handle it

Catch it when you:

- can retry, or have a fallback;
- translate it to a domain error in an adapter, keeping the `cause`: `new XxxException(msg, e)`;
- add context and rethrow.

Otherwise let it reach the shared handler and log it there once. If every layer logs it, one error shows up several times and is hard to count.

## Follow-up questions

- **Should "not found" be an exception?** Usually not; use `Optional` or a typed result.
- **What makes a good error message?** What failed and with which data; never show SQL or stack traces to clients.
- **Trap:** Catching and throwing a new exception without passing `e` as the `cause`. The log then shows only the rethrow, and the original stack trace is lost.
