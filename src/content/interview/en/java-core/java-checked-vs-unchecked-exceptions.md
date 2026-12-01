---
title: "What is the difference between checked and unchecked exceptions? Which class should a custom exception extend?"
level: junior
access: free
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
---

## Short answer

A **checked exception** (`IOException`, `SQLException`) **must be caught or declared with `throws`**; an **unchecked** one (`RuntimeException` and subclasses) need not be. Business exceptions in modern backends usually **extend `RuntimeException`**.

```mermaid
flowchart TD
  A["Creating your own exception"] --> B["Can the caller recover?<br/>other file, retry"]
  B -->|"yes"| C["Checked<br/>extends Exception"]
  B -->|"no: business error, bug"| D["Unchecked<br/>extends RuntimeException"]
  D --> E["Handled centrally<br/>@RestControllerAdvice"]
```

**3 points to say:**

1. **Checked** exceptions are forced by the compiler to be **caught or declared**; **unchecked** ones are not; **`Error`** (OOM, StackOverflow) is an environment failure, don't catch it.
2. Business exceptions **extend `RuntimeException`** and are named after the business meaning; Spring likewise turns `SQLException` into the unchecked `DataAccessException`.
3. When wrapping, **always keep the `cause`**, catch **subclasses before superclasses**; clean up with **try-with-resources**.

## 1. What does the exception tree look like?

```
Throwable
├── Error                        (OOM, StackOverflow: don't catch)
└── Exception                    (checked)
    ├── IOException, SQLException...
    └── RuntimeException         (unchecked)
        ├── NullPointerException, IllegalArgumentException...
        └── OrderNotFoundException (yours)
```

## 2. How do checked and unchecked differ?

| Criterion | Checked | Unchecked |
|---|---|---|
| Extends | `Exception` (not via `RuntimeException`) | `RuntimeException` |
| Compiler forces handling | Yes | No |
| Use when | The caller can really recover (try another file, retry) | Programming errors, business errors handled centrally |
| Example | `IOException` | `IllegalArgumentException` |

That is also why Spring turns `SQLException` into the unchecked `DataAccessException`.

## 3. How do `throw` and `throws` differ?

- **`throw`**: the statement that throws a specific exception, `throw new IllegalArgumentException("amount < 0")`.
- **`throws`**: part of the method signature, declaring which checked exceptions it may throw.

## 4. How do you catch and wrap correctly?

```java
try {
    repository.save(order);
} catch (SQLException e) {
    throw new OrderPersistenceException("Cannot save order " + order.id(), e); // keep the cause
}
```

- **Always pass the `cause`** to keep the original stack trace.
- **Catch subclasses before parents**: `catch (Exception e)` before `catch (IOException e)` gives the compiler error "already been caught".
- **Multi-catch** for identical handling: `catch (IOException | SQLException e)`.

## 5. How do you clean up resources reliably?

`finally` always runs, whether there's an exception or a `return` (unless the JVM stops entirely, e.g. `System.exit`). For resources implementing `AutoCloseable`, use **try-with-resources** instead of closing by hand in `finally`:

```java
try (var reader = Files.newBufferedReader(path)) {
    return reader.readLine();
}   // reader.close() runs automatically, even if readLine() throws
```

## Follow-up questions

- **Why are checked exceptions awkward in lambdas?** `Function` and other functional interfaces declare no `throws`, so you must wrap.
- **Where do you log exceptions?** Once, at the final handling layer (e.g. `@RestControllerAdvice`); log-and-rethrow produces duplicate logs.
- **How do you name them?** By business meaning (`InsufficientBalanceException`), with an error code that maps to an HTTP status.
- **Can you use exceptions for control flow?** No: creating one is expensive (it captures a stack trace) and the code gets hard to read. Return `Optional` for an ordinary "not found"; save exceptions for the abnormal.
- **Trap:** "Catch `Exception` to be safe." It swallows programming bugs and hides the real error.
