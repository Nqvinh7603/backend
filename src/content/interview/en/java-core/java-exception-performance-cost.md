---
title: "Are exceptions expensive in Java? How do you optimize them?"
level: senior
access: pro_only
order: 530
subtopic: exceptions
tier: extended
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
  wrong:
    - "The JVM consults the exception table only when something is thrown; entering `try` adds no instructions."
    - "`throws` is only information for the compiler to check; it produces no code at runtime."
    - "An empty `catch` is a bad habit because it hides errors, but the JIT still optimizes the method as usual."
---

## Short answer

Yes, mostly when the exception is created (capturing the stack trace) and when it is logged. A `try` block that throws nothing is almost free.

```mermaid
flowchart TD
  T["try block, nothing thrown"] -->|"almost free"| F["Nothing to worry"]
  N["new Exception"] -->|"fillInStackTrace"| S["Capture 100–200 frames"]
  S --> U["Unwind to catch"]
  U --> L["Log stack trace<br/>often the costliest"]
```

**3 points to say:**

1. Don't use exceptions for normal flow.
2. For "not found", return `Optional`.
3. Frequent business errors can turn off the stack trace.

## 1. `fillInStackTrace()` records the whole call chain

When `new InsufficientBalanceException(...)` runs, the `Throwable` constructor calls `fillInStackTrace()`, which walks every frame on the stack and records it. A request in a Spring app passes through filters, proxies and a controller and can be 100–200 frames deep, and the deeper the stack, the longer this takes.

Then `log.error("...", e)` turns all those frames into text and writes them out, which often costs even more. Log the same error in several layers and you pay for it several times.

## 2. When bad input is common, check first instead of throwing

An import file with many blank cells in a number column creates that many `NumberFormatException`s if you write it like the first line.

```java
// bad: an error that happens often on a busy path
try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }
// better: check first, or return Optional
Optional<User> findUser(long id);
```

For a rare error, go ahead and throw. Readable code is worth more than a few microseconds.

## 3. Turning off the stack trace for business errors

The last constructor argument below is `writableStackTrace`. Pass `false` and Java skips capturing the stack.

```java
class InsufficientBalanceException extends RuntimeException {
    InsufficientBalanceException(String msg) { super(msg, null, false, false); }
}
```

Do this only when the message alone explains what happened. Technical errors still need the stack trace to find the bug.

## Follow-up questions

- **Should you optimise right away?** Measure first. A request that waits a few ms on the database won't notice a few microseconds for an exception.
- **Why does the log sometimes show a bare `NullPointerException`?** The JVM drops the stack trace when the same error keeps repeating in JIT-compiled code. Look for its first occurrence in the log.
- **Trap:** Moving `try` out of a loop to speed it up gains almost nothing, because the cost is in throwing. Throw less often instead.
