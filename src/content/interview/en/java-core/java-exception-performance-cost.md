---
title: "Are exceptions expensive in Java? How do you optimize them?"
level: senior
access: pro
order: 310
tags: [exceptions, performance]
posts: [exception-trong-java]
related: [java-checked-vs-unchecked-exceptions, exception-in-executor-and-async-thread, jit-compilation-and-jvm-warmup]
---

## Short answer

Yes, and the expensive part is creating the exception, not the `try`: the constructor calls `fillInStackTrace()`, which walks the whole call stack, and a Spring application's stack is often 100–200 frames deep. A `try` block that doesn't throw is practically free. The cost usually only matters when exceptions drive normal control flow on a hot path; the fix is not to use exceptions for expected cases and, for high-frequency business exceptions, optionally disable the stack trace.

## Deep dive

The cost includes: allocating the object, capturing the stack trace (proportional to stack depth), unwinding frames to the `catch`, and usually logging the stack trace, which is even more expensive than capturing it. Typical JMH results: creating an exception with a stack trace costs a few microseconds, 1–2 orders of magnitude faster with the stack trace disabled.

```java
// bad: exceptions for the normal case
try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }

// better on a hot path: check first, or return Optional/a result
Optional<User> findUser(long id);

// high-frequency business exception that needs no stack trace
public class InsufficientBalanceException extends RuntimeException {
    public InsufficientBalanceException(String msg) {
        super(msg, null, false, false);   // disable suppression and writableStackTrace
    }
}
```

The JVM also has `-XX:+OmitStackTraceInFastThrow`: implicit exceptions like NPEs thrown repeatedly from the same spot get replaced by a preallocated instance without a stack trace. That is why production logs sometimes show a bare `java.lang.NullPointerException`; look for the first occurrence in the logs, or disable the flag while investigating.

Practical rule: exceptions are for exceptional situations; for validation failures with a high rate (say 30% of requests), consider a result type (`Result`, a sealed interface) instead of throwing.

## Tips & follow-ups

- Senior angle: measure before optimizing; in a request that spends milliseconds on DB/HTTP calls, a few microseconds for an exception rarely matters, while bursts of stack-trace logging can saturate I/O.
- Exceptions without stack traces are hard to debug; use them only for well-understood business errors, never technical failures.
- Log each exception once, at the final handling layer, with a correlation ID.
- **Common misconception:** "Wrapping code in `try` slows it down." The cost is in throwing, not in the `try` block.
