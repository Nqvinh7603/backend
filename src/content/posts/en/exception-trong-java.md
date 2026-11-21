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

Every program runs into trouble: a missing file, a flaky network, bad input, a division by zero. This post covers the core Java side: the `Throwable` hierarchy, checked vs unchecked, `throw`/`throws`, `try-catch-finally`, try-with-resources, the path up the call stack, and what exceptions cost. [Part 2](/en/posts/xu-ly-loi-spring-boot) moves on to custom exceptions and Spring Boot: `@RestControllerAdvice`, `ProblemDetail` and DTO validation.

:::summary
- An exception is an object; the code that detects a problem `throw`s, the code with enough context `catch`es. If nobody catches it, the thread dies.
- Checked (`Exception` minus `RuntimeException`): the compiler enforces "catch or declare". Unchecked (`RuntimeException`, `Error`): optional.
- `catch` blocks are checked top to bottom and only the first match runs, so subclasses go before superclasses.
- `finally` runs even when `try` throws or returns; for resources, use try-with-resources (it keeps suppressed exceptions).
- When wrapping, always keep the `cause`; don't swallow, don't throw a bare `Exception`.
- The main cost is capturing the stack trace at construction, so don't use exceptions for normal control flow.
- Trap #1: a `return` in `finally` swallows the exception from `try`.

**Picture it:** an exception is a fire alarm: whoever smells smoke just pulls it, and the fire brigade (the layer that knows how to handle it) decides what to do.
:::

::::sheet
### What an exception is
An exception is an **object** describing a runtime problem. The code that detects it **`throw`s**, the code with enough context **`catch`es**; if nobody catches it, the thread dies.

```mermaid
flowchart TD
  C["method3 detects a problem: throw"] --> B["method2: no match, passes it on"]
  B --> A["method1: matching catch, handles it"]
  A -.->|nobody catches| M["JVM prints stack trace, thread stops"]
```

### The Throwable tree
Everything you can throw is a `Throwable`. The compiler forces "catch or declare `throws`" on **checked** exceptions, not on **unchecked** ones.

| Branch | Kind | Example |
| --- | --- | --- |
| `Error` | unchecked, don't catch | `OutOfMemoryError` |
| `Exception` (minus Runtime) | checked | `IOException`, `SQLException` |
| `RuntimeException` | unchecked, usually a bug | `NullPointerException` |

### Catching in the right order
`catch` blocks are checked **top to bottom** and only the first match runs, so **subclasses go before superclasses**.

```java
try {
    process(Files.readString(path));
} catch (NoSuchFileException e) { // specific first
    log.warn("Missing file {}", path);
} catch (IOException e) {         // general after
    throw new ConfigException("Read failed", e);
}
```

### finally and try-with-resources
**`finally`** runs even when `try` throws or returns. For resources, use **try-with-resources**: it closes in reverse order and keeps `close()` failures as suppressed exceptions.

- No exception: `cleanup` and the code after both run
- Exception not caught here: `cleanup` runs, code after doesn't
- Exceptions: `System.exit()`, a JVM crash, a hung thread
- A `return` in `finally` swallows the `try` exception

### Using exceptions well
Throw when a method **can't keep its contract**; when wrapping, always keep the **`cause`**. The main cost is capturing the stack trace when the exception is created.

- Don't swallow errors with `catch (Exception e) {}`
- Don't throw a bare `Exception`; throw a specific type
- Don't use exceptions for normal control flow
- Catching `InterruptedException`? Restore the interrupt flag

### Remember
- Checked: catch or declare is enforced; unchecked: optional.
- Catch subclasses before superclasses.
- Open resources with try-with-resources, not manual `finally` closing.
- Always keep the cause when wrapping an exception.
### Interview points
- Checked vs unchecked? → The compiler enforces catch or `throws` on checked.
- Does `finally` always run? → Almost, except `System.exit()` or a dead JVM.
- Where's the cost of an exception? → Capturing the stack trace, proportional to depth.
### Common mistakes
- A `return` in `finally` makes the original exception vanish without a trace.
- Wrapping an exception without passing the `cause`, losing the original stack trace.
- Production logs show a bare NPE: that's `OmitStackTraceInFastThrow`.
::::

::::lab
**Task:** Write the in-memory `TransferService` for MiniWallet (Phase 0, `wallet-core`) with its own business exceptions, then look at what the caller sees for each failure.

**Write yourself:** the exceptions, `TransferService.transfer`, `TransferDemo` · **Agent may help with:** `Account`, `LedgerEntry`, the test skeleton.

1. Create `WalletException extends RuntimeException` and three subclasses: `InsufficientFundsException` (carrying balance and requested amount), `SameAccountException`, `InvalidAmountException`.
2. Write `transfer(String fromId, String toId, Money amount)`: run every check before changing a balance, then write two `LedgerEntry` lines.
3. Write `assertThrows` tests for the three errors; each also checks that balances and ledger did not change.
4. Write `TransferDemo.main` trying four transfers: `catch (InsufficientFundsException)` before `catch (WalletException)`, `finally` prints `audit written`.
5. Add one over-balance transfer with no `try`, run it and read the stack trace.

### What you should see
```text
A->B 300: OK, transfer #1 | audit written
A->B 5000: REJECTED, missing 4300.00 VND | audit written
A->A 100: REJECTED, SameAccountException: cannot transfer from account A to itself | audit written
A->B -1: REJECTED, InvalidAmountException: amount must be positive, got -1.00 VND | audit written
A=700.00 VND B=300.00 VND ledger lines=2
Exception in thread "main" miniwallet.core.InsufficientFundsException: account A has 700.00 VND, needs 5000.00 VND
	at miniwallet.core.Account.debit(Account.java:22)
	at miniwallet.core.TransferService.transfer(TransferService.java:38)
	at miniwallet.core.TransferDemo.main(TransferDemo.java:19)
```

### Break it
Wrap the body of `transfer` in `try` and add `finally { return transferId; }`. The exception is swallowed: the tests go red with `Expected miniwallet.core.InsufficientFundsException to be thrown, but nothing was thrown`, and the demo prints `A->B 5000: OK, transfer #-1`.

### Questions the agent asks you
- Why are these exceptions unchecked?
- What does the compiler say if you swap the two `catch` blocks?
- Writing the ledger throws `IOException` after the debit: where do you wrap it, how do you keep the `cause`, and what about the balance?
::::


## 1. What an exception is

**Key idea:** an exception is an object describing something that went wrong at runtime. It separates *detecting* a problem from *handling* it.

Being an object, it has a class, state (message, cause, stack trace) and can be subclassed, so you can define your own. The basic flow:

- The called method (callee) detects a problem, creates an exception and throws it with `throw`.
- The calling method (caller) catches and handles it, or lets it keep going up.
- Nobody catches it: it reaches the top of the stack, the JVM prints the stack trace and the thread stops (for a console app, the whole program dies).

The win: business code doesn't get tangled with endless C-style `if (errorCode != 0)` checks. The detecting code usually doesn't know whether to retry, tell the user or roll back; the handling code does.

## 2. The Throwable hierarchy

**Key idea:** everything throwable is a `Throwable`. `Error` means the JVM is in trouble (don't catch it), `Exception` is something the app can handle, and `RuntimeException` is usually a bug.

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

- `Throwable`: the root; only `Throwable` and its subclasses can be used with `throw`.
- `Error`: JVM or environment problems (`OutOfMemoryError`, `StackOverflowError`, `NoClassDefFoundError`). Applications generally **should not** catch these and try to "fix" them.
- `Exception`: conditions an application can anticipate and handle.
- `RuntimeException`: a subclass of `Exception`, usually a programming bug or a violated precondition.

### Checked vs unchecked

:::tradeoff[Checked vs unchecked exceptions]{level=junior}
The group you pick decides what the caller has to do:

| | Checked | Unchecked |
| --- | --- | --- |
| Which classes | `Exception` except the `RuntimeException` branch | `RuntimeException`, `Error` and subclasses |
| Checked by the compiler? | Yes: you must **catch it or declare it with `throws`** | No |
| Typical meaning | External, recoverable failures: I/O, network, files | Bugs and contract violations: nulls, bad indexes, bad arguments |
| Examples | `IOException`, `SQLException`, `InterruptedException` | `NullPointerException`, `IllegalStateException` |
:::

:::pitfall[A checked exception does not have to be inside a try-catch]{level=junior}
The compiler's rule is "catch or declare": catch it, or declare it with `throws` and make it the caller's problem. And "unchecked = logic error" only holds for `RuntimeException`; `Error` is unchecked too, but it isn't a bug in your logic.
:::

:::til[Checked vs unchecked exists only in the compiler]{level=mid}
At the bytecode level the JVM doesn't distinguish checked from unchecked; it is purely a Java compiler rule. That's why Kotlin, Scala and Lombok's `@SneakyThrows` can throw checked exceptions without declaring them.
:::

Choosing checked or unchecked in application code (why checked exceptions spread `throws` through every layer, don't mix with lambdas, and how to wrap a library's exceptions at the boundary with their `cause`) is discussed in [Clean code: error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor).

## 3. Throwing: `throw` and `throws`

**Key idea:** `throw` is a statement that throws an instance right now. `throws` is part of the method signature and lists the checked exceptions so callers know to handle them.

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

The overriding rule: an overriding method **can't throw broader checked exceptions** than the method it overrides. If an interface declares `void run()` with no `throws`, an implementation can't throw `IOException`.

## 4. Catching: `try-catch`

**Key idea:** `catch` blocks are checked top to bottom and only the first matching handler runs. So subclasses must come before superclasses.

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

- Put `catch (IOException)` before `catch (NoSuchFileException)` and the compiler rejects it ("exception has already been caught"), because the second block is unreachable.
- Multi-catch `catch (A | B e)`: `A` and `B` **must not** be related by inheritance (compile error); `e` is effectively final.
- Don't want to handle it here? Let it propagate (and declare `throws` if it's checked).

### How exceptions travel up the call stack

`main` calls `method1`, which calls `method2`, which calls `method3`. Each level catches its own type (`Ex1`, `Ex2`, `Ex3`), and `method3` throws:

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

- **`Ex3`**: `method2` catches it. The rest of its `try` is skipped, but the code **after** its try-catch runs normally. `method1` and `main` never learn anything happened.
- **`Ex2`**: `method2`'s frame is discarded; `method1` handles it and continues after its own try-catch.
- **`Ex1`**: it goes all the way to `main`.
- Nothing matches: the thread dies and the default `UncaughtExceptionHandler` prints the stack trace.

::::deep[Inside the JVM: the exception table and stack unwinding]
Every method has an **exception table** in its bytecode; each row holds a `from..to` instruction range, a `target` (where to jump) and a `type`. When an exception is thrown, the JVM looks up the current frame's table. If no row matches, it pops the frame and checks the caller's; this frame-by-frame peeling is called stack unwinding.
::::

## 5. `finally`

**Key idea:** `finally` runs whether `try` finishes normally, throws, or `return`s halfway. Use it for cleanup; for resources, try-with-resources is better.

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

"`finally` always runs" has its own exceptions: `System.exit()`, a JVM crash or `kill -9`, a thread stuck forever inside `try`, a daemon thread when the JVM shuts down.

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

A `return` (or `throw`) in `finally` **overrides** whatever the `try` produced; the original exception vanishes without a trace. Never `return` from `finally`.
:::

### try-with-resources (Java 7+)

:::tradeoff[try-with-resources vs closing resources by hand in `finally`]{level=mid}
Anything that implements `AutoCloseable` should be opened with try-with-resources instead of being closed by hand in `finally`:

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
- If both the body and `close()` throw, the body's exception is primary and the `close()` failure is attached via `getSuppressed()` (suppressed = carried along, not overwriting). With a hand-written `finally`, the `close()` exception typically overwrites the original.
:::

## 6. When to use exceptions

**Key idea:** throw when a method can't keep its contract and the caller has the context to decide. Catch where you can handle it; otherwise rethrow, always with the `cause`.

Wrap into a business exception and keep the cause so the stack trace stays whole:

```java
try {
    paymentGateway.charge(order);
} catch (IOException e) {
    throw new PaymentUnavailableException("Gateway unreachable for order " + order.id(), e); // keep the cause
}
```

What **not** to do:

- Use exceptions for normal control flow (e.g. catching `NumberFormatException` to test whether a string is numeric in a hot loop): creating one is expensive because `fillInStackTrace()` walks the whole stack.
- Swallow exceptions: `catch (Exception e) {}` is how you get bugs that take a whole day to find. At minimum, log with the stack trace, or rethrow.
- Throw a bare `Exception` (`throw new Exception("Error")`): callers are forced into `catch (Exception e)`, which quietly catches real bugs too (NPEs, bad indexes). Throw a specific type (`IllegalArgumentException`, `IllegalStateException`) or a business exception.
- Catch `Throwable`/`Error`, except at the outermost boundary (top-level handlers, frameworks).

If you catch `InterruptedException` and don't rethrow, call `Thread.currentThread().interrupt()` to restore the interrupt flag.

### Going deeper: cost and performance

Most of the cost is **capturing the stack trace** at construction, not the `throw`/`catch` itself. The deeper the stack (Spring + Hibernate easily hit 100+ frames), the more it costs.

:::til[Helpful NullPointerExceptions (Java 14+)]{level=junior}
Java 14+ has **helpful NullPointerExceptions** (on by default since 15): the message tells you exactly what was null, e.g. `Cannot invoke "String.length()" because "user.name" is null`.
:::

::::deep[Disabling stack traces and OmitStackTraceInFastThrow]
For high-frequency business exceptions that don't need a stack trace, use the `Throwable(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace)` constructor with `writableStackTrace = false`.

:::pitfall[`OmitStackTraceInFastThrow` strips the stack trace from production NPEs]{level=senior}
HotSpot enables `-XX:+OmitStackTraceInFastThrow` by default: when the same `NullPointerException`/`ArithmeticException` is thrown repeatedly from the same JIT-compiled spot, the JVM reuses a preallocated instance **with no stack trace**. If production logs show a bare `java.lang.NullPointerException` with no lines under it, this is why. Find the first occurrence in the logs or turn the flag off while debugging.
:::
::::

### Checked exceptions and lambdas

`Function`, `Supplier` and friends don't declare `throws`, so a lambda can't throw a checked exception. The fixes: wrap it in an unchecked exception (`UncheckedIOException`) inside the lambda, or define your own functional interface with `throws`. This is one reason Spring and Hibernate moved almost entirely to unchecked exceptions.

## Exercises

### Exercise 1: Fix the compile error

**The task (paraphrased):** a method takes an int and throws `new Exception("...")` when the value is below a threshold, with no declaration. Make it compile.

::::deep[Solution to Exercise 1]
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
::::

### Exercise 2: Which ones throw?

**The task (paraphrased):** six tiny `main` methods (division by zero, a bad index, a bad cast, a method call on null...). Predict which throw at runtime and explain why.

::::deep[Solution to Exercise 2]
| Snippet | Result | Why |
| --- | --- | --- |
| Print `1 / 0` | `ArithmeticException: / by zero` | Integer division by zero |
| 5-element array, read `list[5]` | `ArrayIndexOutOfBoundsException` | Valid indexes are 0..4 |
| `"abc".charAt(3)` | `StringIndexOutOfBoundsException` | Valid indexes are 0..2 |
| `(String) new Object()` | `ClassCastException` | The object isn't really a String; the compiler allows it because it's a legal downcast |
| `Object o = null; o.toString()` | `NullPointerException` | Calling a method on null |
| Print `1.0 / 0` | **No** exception, prints `Infinity` | IEEE 754 floating point: division by zero gives `Infinity`/`NaN` |

The first five are all unchecked (`RuntimeException`), so the compiler doesn't make you declare them and they only show up at runtime.
::::

### Exercise 3: The `finally` questions

**The task:** given `try { s1; s2; s3; } catch (Ex1 e) { s4; } finally { s5; } s6;` where `s2` may throw, which statements run in each case?

::::deep[Solution to Exercise 3]
- No exception: `s1, s2, s3, s5, s6`.
- It throws `Ex1`: `s1, s2 (throws), s4, s5, s6`.
- It throws something else: `s1, s2 (throws), s5`, then the exception goes to the caller; `s6` does **not** run.
::::

### Exercise 4: Checking a score with `throw` and `finally`

**The task (paraphrased):** write `checkScore(int score)` that throws an `IllegalArgumentException` when the score is outside 0–10 and prints it otherwise. `main` reads an integer from the keyboard, calls `checkScore` inside a `try`, prints the error if there is one, and always prints a closing line in `finally`.

::::deep[Solution to Exercise 4]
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

- `IllegalArgumentException` is unchecked, so `checkScore` doesn't need `throws`. Put the bad value in the message (`got 11`) so the log tells you immediately what happened.
- Users can also type letters: `Scanner.nextInt()` throws `InputMismatchException` (also unchecked). If you don't catch it, the `finally` line is still printed and then the program dies with a stack trace.
- The senior move: separate validation from printing. `checkScore` should only check and then return or throw; what to print is the caller's job. That makes the boundaries 0, 10, -1 and 11 trivial to unit test.
::::

## Remember

- Explain how checked differs from unchecked, and why `Error` is unchecked but not a logic bug.
- Predict which statements run when an exception passes through `try-catch-finally` and through several levels of the call stack.
- Know why try-with-resources beats closing by hand in `finally` (suppressed exceptions), and why you never `return` from `finally`.
- List the rules for using exceptions: keep the cause, don't swallow, don't throw a bare `Exception`, don't use them for control flow.
- Know where the cost of an exception lies and why a production NPE can lose its stack trace.

## Interview questions

### Junior

:::interview[What's the difference between checked and unchecked exceptions?]{level=junior}
**Checked exceptions are subject to the compiler's "catch or declare" rule; unchecked ones aren't.**

Checked means subclasses of `Exception` outside `RuntimeException`; unchecked means `RuntimeException` and `Error`. Checked is meant for recoverable external failures (I/O); unchecked for programming errors and contract violations.
:::

:::interview[How is `throw` different from `throws`?]{level=junior}
**`throw` is a statement that throws an instance; `throws` is part of a method signature that declares the checked exceptions it may throw.**

`throws` tells callers what they need to handle.
:::

:::interview[Does `finally` always run?]{level=junior}
**Almost always, even when the `try` returns or throws.**

The exceptions: `System.exit()`, a JVM crash or kill, a thread stuck forever, or a daemon thread at JVM shutdown.
:::

:::interview[Why must a subclass catch come before its superclass?]{level=junior}
**Because catch blocks are checked top to bottom and only the first match runs.**

If the superclass came first, the subclass handler could never be reached, and the compiler reports it as unreachable.
:::

:::interview[What's the difference between `final`, `finally` and `finalize`?]{level=junior}
**Only the names are alike: `final` is a keyword that locks something (a variable can't be reassigned, a method can't be overridden, a class can't be extended); `finally` is a block that always runs after `try`/`catch`; `finalize()` is an old `Object` method the GC may call before reclaiming an object.**

`finally` is for cleanup, though new code prefers try-with-resources. `finalize()` has been deprecated since Java 9 and marked for removal since JDK 18 (JEP 421): you don't know when it runs, it may never run, and it slows the GC down. Release resources with `AutoCloseable` + try-with-resources; use `Cleaner` if you need a safety net.
:::

### Mid

:::interview[What problem does try-with-resources solve, and what is a suppressed exception?]{level=mid}
**It closes `AutoCloseable` resources automatically in reverse order, and it doesn't let a `close()` failure overwrite the original exception.**

If both the body and `close()` throw, the body's exception is primary and the `close()` failure is attached via `getSuppressed()`. With a hand-written `finally`, the original often gets overwritten.
:::

:::interview[For a custom exception, extend `Exception` or `RuntimeException`? How do you wrap exceptions properly? How does `Error` differ from `Exception`?]{level=mid}
**Extend `RuntimeException` by default; extend `Exception` (checked) only when the caller really can recover and you want the compiler to force them to handle it.**

```java
public class PaymentFailedException extends RuntimeException {
    public PaymentFailedException(String orderId, Throwable cause) {
        super("Payment failed for order " + orderId, cause);   // keep the cause
    }
}
```

When you catch a lower-layer error (`SQLException`, `IOException`) and throw your own layer's exception, always pass the `cause`; forget it and the log loses the original stack trace ("Caused by"). Name it after the business problem and include the data you need for debugging (an id). Spring's `@Transactional` rolls back by default only on unchecked exceptions and `Error`, one more reason to pick `RuntimeException`. An `Error` (`OutOfMemoryError`, `StackOverflowError`) is a JVM or environment failure the app usually can't recover from, so business code doesn't catch `Error` or `Throwable`.
:::

### Senior

:::interview[Are exceptions expensive? How would you optimize?]{level=senior}
**Yes: the main cost is capturing the stack trace at construction (`fillInStackTrace`), proportional to stack depth.**

- Don't use exceptions for frequent control flow.
- For high-volume business exceptions, disable the stack trace with the `writableStackTrace=false` constructor.
- Be aware that `OmitStackTraceInFastThrow` makes repeated NPEs lose their stack traces in logs.
:::

:::interview[Where does an exception thrown in an `@Async` method or an executor thread go?]{level=senior}
**Not to the caller or to `@ControllerAdvice`; you have to handle it deliberately or it's lost.**

- `Future`/`CompletableFuture`: it's wrapped and surfaces on `get()`/`join()` (as `ExecutionException`/`CompletionException`).
- A `void` `@Async` method: it goes to the `AsyncUncaughtExceptionHandler` (which just logs by default).
- A plain thread: the `UncaughtExceptionHandler`.

Why you unwrap `CompletionException` before checking the error type, and how `exceptionally` differs from `handle`, is in the [CompletableFuture post](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo).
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
