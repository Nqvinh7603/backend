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

Yes, but **the costly part is creating the exception** (it captures the whole call chain) and logging it. **A `try` block that throws nothing is almost free**.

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

## 1. Where does the cost go?

Like photographing a crime scene: every throw records the whole path of calls (the stack trace), sometimes 100–200 levels deep with Spring.

- Creating the exception and capturing the stack trace.
- Writing the stack trace to the log, often even more expensive.

## 2. When should you avoid throwing?

```java
// bad: an error that happens often on a busy path
try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }
// better: check first, or return Optional
Optional<User> findUser(long id);
```

## 3. How do you turn off the stack trace?

```java
class InsufficientBalanceException extends RuntimeException {
    InsufficientBalanceException(String msg) { super(msg, null, false, false); }
}
```

Only for well-understood business errors; technical errors need the stack trace to find bugs.

## Follow-up questions

- **Should you optimise right away?** Measure first: a request that waits a few ms on the database won't notice a few microseconds.
- **Why does the log sometimes show a bare `NullPointerException`?** The JVM drops the stack trace when the same error repeats many times; look for the first occurrence.
- **Trap:** "Wrapping code in `try` makes it slow." The cost is in throwing, not in the `try` block.
