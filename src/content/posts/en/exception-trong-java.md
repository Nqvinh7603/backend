---
title: "Java exceptions: checked vs unchecked, try-catch-finally and the call stack"
description: "The Throwable hierarchy, checked vs unchecked, throw/throws, try-catch-finally, try-with-resources, how exceptions travel up the call stack, when to use exceptions and what they cost."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [checked-exception, try-catch-finally, try-with-resources, call-stack, stack-trace]
---

> **Exceptions and error handling** series: **1. Exceptions in Java** · [2. Custom exceptions and error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)

Every program runs into trouble sooner or later: a file is missing, the network flakes, a user sends garbage, someone divides by zero. Left unhandled, an error kills the current thread (and for a console app, the whole program). **Exceptions** are Java's way of separating *detecting* a problem from *handling* it: the code that notices the problem throws, and whichever code has enough context to deal with it catches.

This is part 1 of the series and focuses on **core Java**: the `Throwable` hierarchy, checked vs unchecked, `throw`/`throws`, `try-catch-finally`, try-with-resources, how exceptions travel up the call stack, when to use exceptions at all, and what they cost. [Part 2](/en/posts/xu-ly-loi-spring-boot) moves on to custom exceptions and takes everything into Spring Boot: `@RestControllerAdvice`, `ProblemDetail` and DTO validation.

## 1. What an exception is

An exception is an **object** that describes something that went wrong at runtime. Being an object, it is defined by a class, carries state (message, cause, stack trace) and can be subclassed, so you can define your own.

The basic flow:

- A method (the callee) detects a problem, creates an exception instance and throws it with `throw`.
- The calling method (the caller) can catch it and handle it, or let it keep going up.
- If nobody catches it, it reaches the top of the thread's stack, the JVM prints the stack trace and the thread terminates.

The big win: business code doesn't get tangled up with endless `if (errorCode != 0)` checks C-style. The place that detects an error usually doesn't know what to do about it (retry? tell the user? roll back?), while the place that handles it does.

## 2. The Throwable hierarchy

```mermaid
flowchart LR
  Object --> Throwable
  Throwable --> Exception
  Throwable --> Error
  Exception --> IOException
  Exception --> SQLException
  Exception --> ClassNotFoundException
  Exception --> RuntimeException
  RuntimeException --> NullPointerException
  RuntimeException --> IllegalArgumentException
  RuntimeException --> ArithmeticException
  RuntimeException --> IndexOutOfBoundsException
  IllegalArgumentException --> NumberFormatException
  Error --> OutOfMemoryError
  Error --> StackOverflowError
  Error --> LinkageError
```

- `Throwable`: the root of everything that can be thrown. Only `Throwable` and its subclasses can be used with `throw`.
- `Error`: serious JVM or environment problems (`OutOfMemoryError`, `StackOverflowError`, `NoClassDefFoundError`). Applications generally **should not** catch these and try to "fix" them.
- `Exception`: conditions an application can anticipate and handle.
- `RuntimeException`: a subclass of `Exception`, usually a programming bug or a violated precondition.

### Checked vs unchecked

:::tradeoff[Checked vs unchecked exceptions]{level=junior}
Java splits exceptions into two groups, and the group you pick decides what the caller has to do:

| | Checked | Unchecked |
| --- | --- | --- |
| Which classes | `Exception` except the `RuntimeException` branch | `RuntimeException`, `Error` and subclasses |
| Checked by the compiler? | Yes: you must **catch it or declare it with `throws`** | No |
| Typical meaning | External, recoverable failures: I/O, network, files | Bugs and contract violations: nulls, bad indexes, bad arguments |
| Examples | `IOException`, `SQLException`, `InterruptedException` | `NullPointerException`, `IllegalStateException` |
:::

:::pitfall[A checked exception does not have to be inside a try-catch]{level=junior}
The compiler's rule for checked exceptions is "catch or declare": either catch it, or declare it with `throws` and make it the caller's problem. Also, "unchecked = logic error" only holds for `RuntimeException`; `Error` is unchecked too, but it isn't a bug in your logic.
:::

:::til[Checked vs unchecked exists only in the compiler]{level=mid}
The JVM doesn't distinguish checked from unchecked exceptions at the bytecode level; it is purely a Java compiler rule. That's why Kotlin, Scala and Lombok's `@SneakyThrows` can throw checked exceptions without declaring them.
:::

## 3. Throwing: `throw` and `throws`

- `throw` is a **statement**: it throws a specific instance right now.
- `throws` is **part of the method signature**: it lists the checked exceptions the method may throw so callers know to handle them.

```java
public class AccountService {

    // Checked: the caller must handle it or declare it too
    public String readStatement(Path file) throws IOException {
        return Files.readString(file);
    }

    // Unchecked: no declaration required, but document it in the Javadoc
    public void withdraw(Account account, long amount) {
        if (amount <= 0) {
            throw new IllegalArgumentException("amount must be positive, got " + amount);
        }
        if (account.balance() < amount) {
            throw new InsufficientBalanceException(account.id(), amount);
        }
        // ...
    }
}
```

Overriding comes with a rule: an overriding method **can't throw broader checked exceptions** than the method it overrides. If an interface declares `void run()` with no `throws`, an implementation can't throw `IOException`.

## 4. Catching: `try-catch`

```java
try {
    String content = Files.readString(path);
    int value = Integer.parseInt(content.trim());
    process(value);
} catch (NoSuchFileException e) {          // most specific first
    log.warn("Config file missing: {}", path);
} catch (NumberFormatException | IllegalStateException e) {  // multi-catch
    log.warn("Bad config content", e);
} catch (IOException e) {                   // more general later
    throw new UncheckedIOException(e);
}
```

Rules to remember:

- `catch` blocks are checked **top to bottom**, and **only one** handler (the first match) runs.
- Order matters: **subclasses first, superclasses last**. Put `catch (IOException)` before `catch (NoSuchFileException)` and the compiler rejects it ("exception has already been caught"), because the second block is unreachable.
- Multi-catch `catch (A | B e)`: `A` and `B` **must not** be related by inheritance (compile error), and `e` is effectively final.
- If you don't want to handle it here, let it propagate (and declare `throws` if it's checked).

### How exceptions travel up the call stack

Say `main` calls `method1`, which calls `method2`, which calls `method3`, and each level has its own `try-catch` for a different exception type (`Ex1`, `Ex2`, `Ex3`). Then `method3` throws:

```mermaid
sequenceDiagram
  participant M as main (catch Ex1)
  participant A as method1 (catch Ex2)
  participant B as method2 (catch Ex3)
  participant C as method3
  M->>A: call
  A->>B: call
  B->>C: call
  C--)B: throws
  Note over B: Is it Ex3? If so, handle it and continue after method2's try-catch
  B--)A: No match: method2's frame is popped, exception goes up
  Note over A: Is it Ex2? If so, handle it, and the rest of method2 never runs
  A--)M: No match: method1's frame is popped
  Note over M: Is it Ex1? If not, the thread dies and prints the stack trace
```

The cases:

- **It's an `Ex3`**: `method2` catches it. The rest of `method2`'s `try` block (after the call to `method3`) is skipped, but the code **after** its try-catch runs normally. `method1` and `main` never learn anything happened.
- **It's an `Ex2`**: `method2` can't handle it, so its frame is discarded and the exception reaches `method1`, which handles it. Code after `method1`'s try-catch keeps running.
- **It's an `Ex1`**: it goes all the way to `main`.
- Nothing matches: the thread dies and the default `UncaughtExceptionHandler` prints the stack trace.

Under the hood, every method has an **exception table** in its bytecode (`from..to` instruction range, `target`, `type`). When an exception is thrown, the JVM looks up the current frame's table; if no entry matches, it pops the frame and checks the caller's (stack unwinding).

## 5. `finally`

`finally` runs whether the `try` finishes normally, throws, or `return`s halfway. Use it for cleanup.

```java
try {
    step1();
    step2();        // may throw
    step3();
} catch (BusinessException e) {
    recover();
} finally {
    cleanup();      // (*)
}
afterAll();         // (**)
```

| Scenario | `step3` | `recover` | `cleanup` (*) | `afterAll` (**) |
| --- | --- | --- | --- | --- |
| No exception | runs | no | runs | runs |
| `step2` throws `BusinessException` | skipped | runs | runs | runs |
| `step2` throws something else (no matching catch) | skipped | no | **runs** | **no**: the exception goes to the caller |
| `recover()` itself throws | | | runs | no |

"`finally` always runs" has exceptions of its own: `System.exit()`, a JVM crash or `kill -9`, a thread stuck forever inside `try`, or a daemon thread when the JVM shuts down.

### A `finally` trap

:::pitfall[A `return` in `finally` swallows the exception from `try`]{level=mid}
```java
static int trap() {
    try {
        throw new IllegalStateException("boom");
    } finally {
        return 42;   // swallows the exception; the method returns 42
    }
}
```

A `return` (or `throw`) in `finally` **overrides** whatever the `try` produced. The original exception vanishes without a trace. Never `return` from `finally`.
:::

### try-with-resources (Java 7+)

:::tradeoff[try-with-resources vs closing resources by hand in `finally`]{level=mid}
Rather than closing resources by hand in `finally`, use try-with-resources with anything that implements `AutoCloseable`:

```java
try (var conn = dataSource.getConnection();
     var ps = conn.prepareStatement("SELECT name FROM users WHERE id = ?")) {
    ps.setLong(1, id);
    try (var rs = ps.executeQuery()) {
        return rs.next() ? rs.getString(1) : null;
    }
}
```

- Resources are closed in **reverse** order of opening.
- If both the body and `close()` throw, the body's exception is the primary one and the `close()` failure is attached via `getSuppressed()`. With a hand-written `finally`, the `close()` exception typically overwrites the original.
:::

## 6. When to use exceptions

- A method should throw when it **can't fulfill its contract** and the caller is the one with enough context to decide what to do.
- If a handler can't deal with it, it should **rethrow**, or wrap it in a more meaningful exception, but **always keep the cause**:

```java
try {
    paymentGateway.charge(order);
} catch (IOException e) {
    throw new PaymentUnavailableException("Gateway unreachable for order " + order.id(), e); // keep the cause
}
```

- **Don't** use exceptions for normal control flow (like using `NumberFormatException` to test whether a string is numeric in a hot loop). Creating an exception is expensive because `fillInStackTrace()` walks the whole stack.
- **Don't** swallow exceptions: `catch (Exception e) {}` is how you get bugs that take a whole day to find. At minimum, log with the stack trace, or rethrow.
- **Don't** throw a bare `Exception` (`throw new Exception("Error")`): the caller can't tell what went wrong, has to write `catch (Exception e)`, and that catch block quietly swallows real bugs too (NPEs, bad indexes). Throw a specific type (`IllegalArgumentException`, `IllegalStateException`) or a custom exception that carries business meaning.
- **Don't** catch `Throwable`/`Error` except at the outermost boundary (top-level handlers, frameworks).
- `InterruptedException`: if you catch it and don't rethrow, call `Thread.currentThread().interrupt()` to restore the interrupt flag.

### Going deeper: cost and performance

- Most of the cost of an exception is **capturing the stack trace** at construction, not the `throw`/`catch` itself. The deeper the stack (Spring + Hibernate easily hit 100+ frames), the more it costs.
- For high-frequency business exceptions that don't need a stack trace, use the `Throwable(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace)` constructor with `writableStackTrace = false`.
:::pitfall[`OmitStackTraceInFastThrow` strips the stack trace from production NPEs]{level=senior}
HotSpot's `-XX:+OmitStackTraceInFastThrow` (on by default): when the same `NullPointerException`/`ArithmeticException` is thrown repeatedly from the same JIT-compiled spot, the JVM reuses a preallocated instance **with no stack trace**. If your production logs show a bare `java.lang.NullPointerException` with no lines under it, this is why; find the first occurrence in the logs or turn the flag off while debugging.
:::
:::til[Helpful NullPointerExceptions (Java 14+)]{level=junior}
Java 14+ has **helpful NullPointerExceptions** (on by default since 15): the message tells you exactly what was null, e.g. `Cannot invoke "String.length()" because "user.name" is null`.
:::

### Checked exceptions and lambdas

`Function`, `Supplier` and friends don't declare `throws`, so a lambda can't throw a checked exception. The usual fixes: wrap it in an unchecked exception (`UncheckedIOException`) inside the lambda, or define your own functional interface with `throws`. This is one reason modern frameworks (Spring, Hibernate) moved almost entirely to unchecked exceptions.

## Exercises

### Exercise 1: Fix the compile error

The task (paraphrased): a method takes an int and throws `new Exception("...")` when the value is below a threshold, with no declaration. Make it compile.

Cause: `Exception` is **checked**, and the method throws it without catching it or declaring `throws`.

```java
// Option 1: declare throws and push the responsibility to callers
public void check(int value) throws Exception {
    if (value < 40) {
        throw new Exception("value is too small");
    }
}

// Option 2 (preferred): this is bad input, so use an unchecked exception with the right meaning
public void check(int value) {
    if (value < 40) {
        throw new IllegalArgumentException("value must be >= 40, got " + value);
    }
}
```

Option 1 compiles, but `throws Exception` is far too broad and forces every caller to handle something vague. Option 2 says what actually happened: the caller passed a bad argument.

### Exercise 2: Which ones throw?

The task (paraphrased): six tiny `main` methods; predict which throw at runtime and explain why.

| Snippet | Result | Why |
| --- | --- | --- |
| Print `1 / 0` | `ArithmeticException: / by zero` | Integer division by zero |
| 5-element array, read `list[5]` | `ArrayIndexOutOfBoundsException` | Valid indexes are 0..4 |
| `"abc".charAt(3)` | `StringIndexOutOfBoundsException` | Valid indexes are 0..2 |
| `(String) new Object()` | `ClassCastException` | The object isn't really a String; the compiler allows it because it's a legal downcast |
| `Object o = null; o.toString()` | `NullPointerException` | Calling a method on null |
| Print `1.0 / 0` | **No** exception, prints `Infinity` | IEEE 754 floating point: division by zero gives `Infinity`/`NaN` |

The first five are all unchecked (`RuntimeException`), so the compiler doesn't make you declare them and they only show up at runtime.

### Exercise 3: The `finally` questions

Given `try { s1; s2; s3; } catch (Ex1 e) { s4; } finally { s5; } s6;` where `s2` may throw:

- No exception: `s1, s2, s3, s5, s6`.
- It throws `Ex1`: `s1, s2 (throws), s4, s5, s6`.
- It throws something else: `s1, s2 (throws), s5`, then the exception goes to the caller; `s6` does **not** run.

### Exercise 4: Checking a score with `throw` and `finally`

The task (paraphrased): write a method `checkScore(int score)` that throws an `IllegalArgumentException` when the score is outside 0–10 and prints it otherwise. `main` reads an integer from the keyboard, calls `checkScore` inside a `try`, prints the error if there is one, and always prints a closing line in `finally`.

```java
import java.util.InputMismatchException;
import java.util.Scanner;

public class ScoreCheck {
    static void checkScore(int score) {
        if (score < 0 || score > 10) {
            throw new IllegalArgumentException("Invalid score: must be between 0 and 10, got " + score);
        }
        System.out.println("Your score is: " + score);
    }

    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        try {
            System.out.print("Enter a score: ");
            checkScore(in.nextInt());
        } catch (IllegalArgumentException e) {
            System.out.println("Error: " + e.getMessage());
        } catch (InputMismatchException e) {
            System.out.println("Error: please enter a whole number");
        } finally {
            System.out.println("Program finished.");
        }
    }
}
```

Running it with `8`, `11` and `abc`:

```text
Enter a score: 8
Your score is: 8
Program finished.

Enter a score: 11
Error: Invalid score: must be between 0 and 10, got 11
Program finished.

Enter a score: abc
Error: please enter a whole number
Program finished.
```

Notes:

- `IllegalArgumentException` is unchecked, so `checkScore` doesn't need a `throws` clause. Put the bad value in the message (`got 11`) so the log tells you immediately what happened.
- Besides out-of-range scores, users can type letters: `Scanner.nextInt()` throws `InputMismatchException` (also unchecked). If you don't catch it, the `finally` line is still printed and then the program dies with a stack trace.
- The senior move: separate validation from printing. `checkScore` should only check and then return or throw; deciding what to print belongs to the caller. That makes the boundaries 0, 10, -1 and 11 trivial to unit test.

## Interview questions

### Junior

:::interview[What's the difference between checked and unchecked exceptions?]{level=junior}
Checked exceptions (subclasses of `Exception` outside `RuntimeException`) are enforced by the compiler: catch them or declare them with `throws`. Unchecked ones (`RuntimeException`, `Error`) aren't. Checked is meant for recoverable external failures (I/O); unchecked for programming errors and contract violations.
:::

:::interview[How is `throw` different from `throws`?]{level=junior}
`throw` is a statement that throws an exception instance. `throws` is part of a method signature and declares which checked exceptions the method may throw, so callers handle them.
:::

:::interview[Does `finally` always run?]{level=junior}
Almost always, even when the `try` returns or throws. The exceptions: `System.exit()`, a JVM crash or kill, a thread stuck forever, or a daemon thread at JVM shutdown.
:::

:::interview[Why must a subclass catch come before its superclass?]{level=junior}
Catch blocks are checked top to bottom and only the first match runs. If the superclass came first, the subclass handler could never be reached, and the compiler reports it as unreachable.
:::

### Mid

:::interview[What problem does try-with-resources solve, and what is a suppressed exception?]{level=mid}
It closes `AutoCloseable` resources automatically in reverse order. If both the body and `close()` throw, the body's exception is primary and the `close()` failure is attached via `getSuppressed()`, instead of overwriting the original as often happens with a hand-written `finally`.
:::

### Senior

:::interview[Are exceptions expensive? How would you optimize?]{level=senior}
The main cost is capturing the stack trace at construction (`fillInStackTrace`), proportional to stack depth. Don't use exceptions for frequent control flow; for high-volume business exceptions you can disable the stack trace with the `writableStackTrace=false` constructor. Also be aware that `OmitStackTraceInFastThrow` makes repeated NPEs lose their stack traces in logs.
:::

:::interview[Where does an exception thrown in an `@Async` method or an executor thread go?]{level=senior}
Not to the caller or to `@ControllerAdvice`. With `Future`/`CompletableFuture` it's wrapped and surfaces on `get()`/`join()` (as `ExecutionException`/`CompletionException`). For a `void` `@Async` method it goes to the `AsyncUncaughtExceptionHandler` (which just logs by default). For a plain thread, the `UncaughtExceptionHandler`. You have to handle it deliberately or it's lost.
:::

## Useful phrases for interviews

- "The compiler enforces a catch-or-declare rule for checked exceptions; unchecked ones are left to the developer."
- "When I wrap an exception, I always pass the original as the cause so we don't lose the stack trace."
- "If we see a bare NullPointerException with no stack trace in production, I'd suspect OmitStackTraceInFastThrow."
- "Catch blocks are checked from top to bottom, so the more specific exception has to come first."
- "try-with-resources closes resources in reverse order and keeps a failure in `close()` as a suppressed exception."
- "I'd never put a `return` in a `finally` block, because it silently discards the exception from the `try`."
- "Exceptions are for when a method can't keep its contract, not for normal control flow."
- "Checked versus unchecked only exists in the compiler; at the bytecode level the JVM treats them the same."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
