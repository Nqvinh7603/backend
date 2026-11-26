---
title: "What is the difference between checked and unchecked exceptions? Which class should a custom exception extend?"
level: junior
access: free
order: 130
tags: [exceptions, error-handling]
posts: [exception-trong-java]
related: [java-final-finally-finalize, try-with-resources-suppressed-exceptions, java-exception-performance-cost]
---

## Short answer

Checked exceptions (subclasses of `Exception` but not of `RuntimeException`, e.g. `IOException`, `SQLException`) must be caught or declared with `throws`; the compiler enforces it. Unchecked exceptions (`RuntimeException` and subclasses, e.g. `NullPointerException`, `IllegalArgumentException`) are not enforced. `Error` (`OutOfMemoryError`, `StackOverflowError`) signals JVM/environment failures you usually should not catch. Business exceptions in modern backends usually extend `RuntimeException`.

## Deep dive

```
Throwable
├── Error                       (OOM, StackOverflow: don't catch)
└── Exception                   (checked)
    ├── IOException, SQLException...
    └── RuntimeException        (unchecked)
        ├── NullPointerException, IllegalArgumentException...
        └── OrderNotFoundException (yours)
```

- `throw` is the statement that throws a specific exception: `throw new IllegalArgumentException("amount < 0")`.
- `throws` belongs to the method signature and declares which checked exceptions it may throw.

Catch subclasses before superclasses: if `catch (Exception e)` comes before `catch (IOException e)`, the latter is unreachable and the compiler reports "already been caught". For exceptions handled the same way, use multi-catch `catch (IOException | SQLException e)`.

### Wrapping exceptions properly

```java
try {
    repository.save(order);
} catch (SQLException e) {
    throw new OrderPersistenceException("Cannot save order " + order.id(), e); // keep the cause
}
```

Always pass the `cause` to preserve the original stack trace. Use checked exceptions when the caller can genuinely recover (try another file, retry); use unchecked for programming errors and business errors handled centrally upstream (e.g. `@RestControllerAdvice`). Spring translates `SQLException` into the unchecked `DataAccessException` for exactly this reason.

## Tips & follow-ups

- Follow-up: "Why are checked exceptions awkward in lambdas?" → functional interfaces like `Function` declare no `throws`, so you must wrap them.
- Senior angle: log each exception once at the final handling layer; logging and rethrowing creates duplicate logs.
- Name exceptions after business meaning (`InsufficientBalanceException`) and attach an error code to map to an HTTP status.
- **Common misconception:** "Catching generic `Exception` is safer." It swallows programming bugs and hides the real failure.
