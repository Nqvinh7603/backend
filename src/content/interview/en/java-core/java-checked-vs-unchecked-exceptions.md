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

A checked exception (like `IOException`) must be caught or declared with `throws`, or the code won't compile. For unchecked ones (`RuntimeException` and subclasses) the compiler doesn't insist.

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

## 1. The compiler makes you handle checked exceptions

Call `Files.readString(path)` with nothing around it and `javac` stops on that line with `unreported exception IOException`. `IOException` extends `Exception`, so the compiler makes you choose: catch it here, or put `throws IOException` in the method signature and leave it to the caller. Whether the file exists makes no difference.

`IllegalArgumentException` extends `RuntimeException`. You can write `throw new IllegalArgumentException("amount < 0")` anywhere and nobody has to declare it.

The two keywords are easy to mix up: `throw` throws right now, `throws` is the notice in the signature.

## 2. Choosing the parent class for a custom exception

Ask whether the caller can do anything about it. If a config file is broken and there is a fallback file, checked makes sense. If an order exceeds stock, the layers in between can only pass it up, so extend `RuntimeException` and let `@RestControllerAdvice` turn it into a response.

Spring adds one more reason: by default `@Transactional` rolls back only on an unchecked exception or an `Error`.

## 3. Keeping the cause when wrapping `SQLException`

```java
try {
    repository.save(order);
} catch (SQLException e) {
    throw new OrderSaveException("Cannot save " + order.id(), e); // keep cause
}
```

The `e` at the end keeps the original stack trace under `Caused by`. Forget it and the log only says "Cannot save", with no hint about which column was wrong.

## Follow-up questions

- **Where do you log errors?** Once, in the shared handler; logging and rethrowing duplicates logs.
- **Can exceptions drive normal branching?** Better not, since building the stack trace is costly. For "not found" return `Optional`.
- **Trap:** A `catch (Exception e)` added to be safe also swallows a `NullPointerException` from broken code, and that bug stays quiet until the data is wrong.
