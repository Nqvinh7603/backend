---
title: "Are exceptions expensive in Java? How do you optimize them?"
level: senior
access: pro
order: 530
subtopic: exceptions
tags: [exceptions, performance]
posts: [exception-trong-java]
related: [java-checked-vs-unchecked-exceptions, exception-in-executor-and-async-thread, jit-compilation-and-jvm-warmup]
quiz:
  question: "On a hot path, which part of an exception costs the most?"
  options:
    - "Entering a `try` block, since the JVM must save state every time"
    - "Declaring `throws` in the method signature"
    - "An empty `catch` block, because it stops the JIT optimizing the method"
    - "Creating it: the constructor calls `fillInStackTrace()`"
  answer: 3
  why: "A `try` block that does not throw is almost free; the cost is in creating the exception (capturing the stack trace) and in logging it. Frequent business errors can disable the stack trace."
---

## Short answer

Yes, but **the expensive part is creating the exception, not the `try` block**: the constructor calls `fillInStackTrace()`, which walks the whole call stack (Spring stacks are often 100–200 frames deep). It only matters when **exceptions drive normal flow on a hot path**.

```mermaid
flowchart TD
  T["try block, nothing thrown"] -->|"almost free"| F["Nothing to worry"]
  N["new Exception"] -->|"fillInStackTrace"| S["Capture 100–200 frames"]
  S --> U["Unwind to catch"]
  U --> L["Log stack trace<br/>often the costliest"]
```

**3 points to say:**

1. The cost is in **creating** (capturing the stack trace) and **logging**; a `try` block that throws nothing is almost free.
2. Don't use exceptions for **normal flow on a hot path**: check first, return `Optional` or a **result type**.
3. High-frequency business errors: **disable the stack trace** with `super(msg, null, false, false)`; an NPE without a stack trace comes from **`OmitStackTraceInFastThrow`**.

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

## Follow-up questions

- **Should you optimize right away?** Measure first. If a request makes DB/HTTP calls of a few ms, a few microseconds for an exception doesn't matter; floods of logged stack traces are what clog I/O.
- **How should exceptions be logged?** Once each, at the final handling layer, with a correlation ID.
- **Trap:** "Wrapping code in `try` slows it down." The cost is in throwing, not in the `try` block.
