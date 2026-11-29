---
title: "Are exceptions expensive in Java? How do you optimize them?"
level: senior
access: pro
order: 530
subtopic: exceptions
tags: [exceptions, performance]
posts: [exception-trong-java]
related: [java-checked-vs-unchecked-exceptions, exception-in-executor-and-async-thread, jit-compilation-and-jvm-warmup]
---

## Short answer

Yes, but **the expensive part is creating the exception, not the `try` block**: the constructor calls `fillInStackTrace()`, which walks the whole call stack, and Spring stacks are often 100–200 frames deep. It only matters when **exceptions drive normal control flow on a hot path**. Optimize by not throwing for expected cases; for high-frequency business exceptions, turn off the stack trace.

## 1. Where does the cost go?

- **Creating the exception** object.
- **Capturing the stack trace**: proportional to stack depth.
- **Unwinding** the frames up to the `catch`.
- **Logging the stack trace** to a file: often more expensive than capturing it.

A typical JMH benchmark: creating an exception with a stack trace costs a few microseconds; without the stack trace it is 1–2 orders of magnitude faster. A `try` block that doesn't throw is nearly free.

## 2. When should you avoid throwing?

```java
// bad on a hot path: exceptions for the normal case
try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }

// better: check first, or return Optional / a result type
Optional<User> findUser(long id);
```

For validation failures at a high rate (say 30% of requests), consider a **result type** (`Result`, sealed interface) instead of throwing.

## 3. How do you turn off the stack trace?

```java
public class InsufficientBalanceException extends RuntimeException {
    public InsufficientBalanceException(String msg) {
        super(msg, null, false, false);   // disables suppression and writableStackTrace
    }
}
```

Only for **well-understood business errors**. Technical errors need the stack trace for debugging.

## 4. Why do production logs sometimes show a bare `NullPointerException`?

The **`-XX:+OmitStackTraceInFastThrow`** flag (on by default): JVM-thrown exceptions (like NPE) repeated many times at the same spot are replaced by a preallocated instance with no stack trace. Find the log of the **first** occurrence, or turn the flag off while investigating.

## Summary

- The cost is in creation (stack capture) and logging, not in `try`.
- Don't use exceptions for normal flow on a hot path.
- High-frequency business errors: disable the stack trace, or return a result type.
- A bare NPE comes from `OmitStackTraceInFastThrow`.

## Follow-up questions

- **Should you optimize right away?** Measure first. If a request makes DB/HTTP calls of a few ms, a few microseconds for an exception doesn't matter; floods of logged stack traces are what clog I/O.
- **How should exceptions be logged?** Once each, at the final handling layer, with a correlation ID.
- **Trap:** "Wrapping code in `try` slows it down." The cost is in throwing, not in the `try` block.
