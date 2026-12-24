---
title: "What is the difference between checked and unchecked exceptions? Which class should a custom exception extend?"
level: junior
access: pro
order: 510
subtopic: exceptions
tags: [exceptions, error-handling]
posts: [exception-trong-java]
related: [java-final-finally-finalize, try-with-resources-suppressed-exceptions, java-exception-performance-cost]
quiz:
  question: "A method calls `Files.readString(path)` (declared to throw `IOException`) with no `try`/`catch` and no `throws`. What happens?"
  options:
    - "Compile error: `IOException` is checked and must be caught or declared"
    - "It compiles and only fails if the file does not exist"
    - "It compiles because `IOException` extends `RuntimeException`"
    - "Just a warning; the JVM wraps it into a `RuntimeException`"
  answer: 0
  why: "The compiler forces checked exceptions to be caught or declared with `throws`. `IOException` extends `Exception`, not `RuntimeException`, so it cannot be ignored."
  wrong:
    - "The compiler does not care whether the file exists; a call that may throw a checked exception must be handled."
    - "`IOException` extends `Exception` directly; `UncheckedIOException` is the `RuntimeException` version."
    - "This is a compile error, not a warning, and the JVM never wraps exceptions by itself."
---

## Short answer

A **checked exception** (like `IOException`) **must be caught or declared with `throws`**, or the code won't compile. **Unchecked** ones (`RuntimeException` and subclasses) are not forced.

```mermaid
flowchart TD
  A["Creating your own exception"] --> B["Can the caller recover?<br/>other file, retry"]
  B -->|"yes"| C["Checked<br/>extends Exception"]
  B -->|"no: business error, bug"| D["Unchecked<br/>extends RuntimeException"]
  D --> E["Handled centrally<br/>@RestControllerAdvice"]
```

**3 points to say:**

1. Business errors usually extend `RuntimeException`.
2. When wrapping an error, always keep the original (`cause`).
3. Don't catch an `Error` like running out of memory.

## 1. How do the two kinds differ?

Checked is like a "helmet required" sign: the compiler forces you to deal with it. Unchecked is like a pothole: nobody forces you, but you still fall if you hit it.

| | Checked | Unchecked |
|---|---|---|
| Extends | `Exception` | `RuntimeException` |
| Compiler forces handling | Yes | No |
| Example | `IOException` | `IllegalArgumentException` |

## 2. How do `throw` and `throws` differ?

- **`throw`**: throws an error right now, `throw new IllegalArgumentException("amount < 0")`.
- **`throws`**: in the method signature, announces which errors it may throw.

## 3. How do you wrap an error correctly?

```java
try {
    repository.save(order);
} catch (SQLException e) {
    throw new OrderSaveException("Cannot save " + order.id(), e); // keep cause
}
```

Catch subclasses before parents; clean up resources with try-with-resources.

## Follow-up questions

- **Where do you log errors?** Once, in a shared handler (`@RestControllerAdvice`); logging and rethrowing duplicates logs.
- **Can exceptions drive normal branching?** No: creating them is costly; for "not found" return `Optional`.
- **Trap:** "Catch the general `Exception` to be safe." It swallows bugs and hides the real error.
