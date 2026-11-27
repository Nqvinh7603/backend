---
title: "Java exceptions: checked vs unchecked, try-catch-finally and the call stack"
description: "A failure must tell the caller what it can do: fix the input, retry, or stop. The Throwable hierarchy, checked vs unchecked, try-catch-finally, try-with-resources, propagation through the call stack, the cost of stack traces, and how to review AI-written error handling."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [checked-exception, try-catch-finally, try-with-resources, call-stack, stack-trace]
---

> **Exceptions and error handling** series: **1. Exceptions in Java** · [2. Custom exceptions and error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)

:::summary
```mermaid
flowchart LR
  F["Something fails"] --> I["Bad input:<br/>caller fixes and resends"]
  F --> T["Transient:<br/>caller retries"]
  F --> B["Bug, environment:<br/>stop, log, return 500"]
```

- Every failure must answer one question: what **can the caller do**: fix the input, retry, or stop.
- Exceptions separate *detecting* a problem from *deciding* about it; catch where there is enough context, not at every layer.
- Checked: the compiler enforces "catch or declare `throws`"; unchecked (`RuntimeException`, `Error`) does not. Catch subclasses before superclasses.
- `finally` runs even when `try` throws or `return`s; open resources with try-with-resources; a `return` in `finally` swallows the exception.
- Keep the `cause` when wrapping; never swallow, never throw a bare `Exception`; the cost is capturing the stack trace.

**Read on if:** your code has `catch (Exception e)`, or you are about to review retry or error-handling code written by an AI.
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

## 1. The real problem

The payment gateway times out after 3 seconds. `pay()` has `catch (Exception e) { log.error(...); return null; }`, and the controller returns 200 with an empty body. In one peak hour, 1,200 orders sit at "processing" forever, and nobody knows whether to retry or tell the customer.

## 2. Why failures need a category

**Key idea:** the code that detects a failure rarely knows what to do about it; it must carry enough information for a higher layer to choose: fix the input, retry, or stop.

```mermaid
flowchart TD
  C["Callee detects the failure"] -->|"throw, with data"| M["Middle layers: not enough context,<br/>let it propagate"]
  M --> H["Boundary: controller, consumer, job"]
  H -->|"bad input"| R4["400 or 409 with a reason"]
  H -->|"transient"| RT["bounded retry, or 503"]
  H -->|"bug, environment"| R5["500, full stack trace in the log, alert"]
```

| Kind of failure | What the caller can do | Java | Go | Node.js |
| --- | --- | --- | --- | --- |
| Bad input, business rule violated | fix it and resend | `IllegalArgumentException`, a business exception | return a sentinel `error` (`ErrInsufficientFunds`) | `throw` a custom `Error` class |
| Transient (timeout, lost connection) | retry later | `SocketTimeoutException` wrapped in your own exception | an `error` checked with `errors.Is` | an `Error` with a `code` such as `ETIMEDOUT` |
| Bug, broken environment | nothing, just stop | `NullPointerException`, `OutOfMemoryError` | `panic` | an uncaught error, the process exits |

Every language has these three kinds; they differ only in how a failure travels: Java uses exceptions, Go and Rust return errors as values (`error`, `Result`). The `pay()` in section 1 collapsed all three into one `null`, so no layer can choose any more.

## 3. Mental model

**Key idea:** pick how to report a failure by what the caller can do, and catch it where a decision is made, usually at the edge of the system.

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Unchecked business exception (`InsufficientFundsException`) | a rule is violated and the caller needs an error code and data (balance, amount needed) | "not there" is a normal outcome, such as looking a user up by email |
| `Optional` or a return value | "not found" is a valid result | the caller must not be allowed to ignore the failure |
| Checked exception | a narrow API whose nearby caller can really recover (fall back to a default config file) | the failure has to cross lambdas, streams or many layers |
| Catch and wrap with the `cause` | at a boundary: turn a library's `IOException` into a domain error | at every layer, just to log and rethrow |
| Retry | transient failures, idempotent operations | bad input, bugs, or a charge without an idempotency key |
| `catch (Exception e)` | the outermost handler: `@RestControllerAdvice`, a consumer loop | business code |

## 4. In Java

**Key idea:** throw the type that says what the caller can do, keep the `cause` when wrapping, and let try-with-resources close resources.

```java
Receipt pay(Gateway gateway, Order order) {
    // Bad input: the caller can fix it; the message carries the bad value
    if (order.amount() <= 0)
        throw new IllegalArgumentException("amount must be positive, got " + order.amount());
    try {
        return gateway.charge(order);                    // declares throws IOException (checked)
    } catch (SocketTimeoutException e) {                 // subclass of IOException: goes first
        // Transient: an upper layer may retry; keep the cause for the original stack trace
        throw new PaymentUnavailableException("gateway timeout for order " + order.id(), e);
    } catch (IOException e) {
        // Not recoverable here: wrap as unchecked, still keeping the cause
        throw new IllegalStateException("gateway protocol error for order " + order.id(), e);
    }
}
```

No `catch (Exception e)` and no `return null`: every failure goes up with the right type and enough data. The code above was run on JDK 21 against a fake gateway: a timeout comes out as `PaymentUnavailableException` with `cause=java.net.SocketTimeoutException: Read timed out`. Other languages: Go writes `return fmt.Errorf("charge %s: %w", id, err)` to keep the cause; C# has `InnerException`; Node.js has `new Error(msg, { cause })`.

::::deep[What an exception is: callee, caller and when nobody catches it]
An exception is an object describing a runtime problem; it separates *detecting* a problem from *handling* it.

| Who | Does what |
| --- | --- |
| Callee (the called method) | Detects the problem, creates an exception, `throw`s it |
| Caller | `catch`es and handles it, or lets it keep going up |
| Nobody catches it | It reaches the top of the stack, the JVM prints the stack trace and the thread stops (for a console app, the whole program dies) |

Business code doesn't get tangled with endless C-style `if (errorCode != 0)` checks. The detecting code usually doesn't know whether to retry, tell the user or roll back; the handling code does.

Being an object, an exception has a class, state (message, cause, stack trace) and can be subclassed, so you can define your own.
::::

::::deep[The Throwable hierarchy, checked and unchecked]
`Error` means the JVM is in trouble (don't catch it), `Exception` is something the app can handle, `RuntimeException` is usually a bug.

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

| Class | Meaning |
| --- | --- |
| `Throwable` | The root; only `Throwable` and its subclasses can be used with `throw` |
| `Error` | JVM or environment problems (`OutOfMemoryError`, `StackOverflowError`, `NoClassDefFoundError`); apps **should not** catch these to "fix" them |
| `Exception` | Conditions an application can anticipate and handle |
| `RuntimeException` | A subclass of `Exception`; a programming bug or a violated precondition |

:::tradeoff[Checked vs unchecked exceptions]{level=junior}
| | Checked | Unchecked |
| --- | --- | --- |
| Which classes | `Exception` except the `RuntimeException` branch | `RuntimeException`, `Error` and subclasses |
| Checked by the compiler? | Yes: you must **catch it or declare it with `throws`** | No |
| Typical meaning | External, recoverable failures: I/O, network, files | Bugs and contract violations: nulls, bad indexes, bad arguments |
| Examples | `IOException`, `SQLException`, `InterruptedException` | `NullPointerException`, `IllegalStateException` |
:::

:::pitfall[A checked exception does not have to be inside a try-catch]{level=junior}
The rule is "catch or declare": catch it, or declare it with `throws` and make it the caller's problem. "Unchecked = logic error" only holds for `RuntimeException`; `Error` is unchecked too, but it isn't a bug in your logic.
:::

:::til[Checked vs unchecked exists only in the compiler]{level=mid}
Bytecode doesn't distinguish checked from unchecked; it is purely a Java compiler rule. That's why Kotlin, Scala and Lombok's `@SneakyThrows` can throw checked exceptions without declaring them.
:::

Choosing checked or unchecked in application code (`throws` spreading through every layer, lambdas, wrapping a library's exceptions at the boundary): [Clean code: error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor).

`Function`, `Supplier` and friends don't declare `throws`, so a lambda can't throw a checked exception. Wrap it in an unchecked exception (`UncheckedIOException`) or define your own functional interface with `throws`; this is one reason Spring and Hibernate moved almost entirely to unchecked exceptions.
::::

::::deep[Throwing and catching: `throw`, `throws`, `try-catch`, multi-catch]
`throw` throws an instance right now; `throws` is part of the signature and lists checked exceptions for callers.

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

An overriding method **can't throw broader checked exceptions** than the one it overrides: if an interface declares `void run()` with no `throws`, an implementation can't throw `IOException`.

`catch` blocks are checked top to bottom and only the first match runs, so subclasses come before superclasses.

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

- `catch (IOException)` before `catch (NoSuchFileException)`: compile error "exception has already been caught", the second block is unreachable.
- Multi-catch `catch (A | B e)`: `A` and `B` **must not** be related by inheritance; `e` is effectively final.
- Don't want to handle it here? Let it propagate (declare `throws` if it's checked).
::::

::::deep[How exceptions travel up the call stack, the exception table and stack unwinding]
`main` → `method1` → `method2` → `method3`; each level catches its own type (`Ex1`, `Ex2`, `Ex3`), and `method3` throws:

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

| Thrown | Result |
| --- | --- |
| **`Ex3`** | `method2` catches it; the rest of its `try` is skipped, the code **after** its try-catch runs normally; `method1` and `main` never know |
| **`Ex2`** | `method2`'s frame is discarded; `method1` handles it and continues after its try-catch |
| **`Ex1`** | Goes all the way to `main` |
| Nothing matches | The thread dies; the default `UncaughtExceptionHandler` prints the stack trace |

Inside the JVM: every method has an **exception table** in its bytecode; each row holds a `from..to` instruction range, a `target` (where to jump) and a `type`. When an exception is thrown, the JVM looks up the current frame's table. If no row matches, it pops the frame and checks the caller's; this frame-by-frame peeling is called stack unwinding.
::::

::::deep[`finally`, `return` in `finally` and try-with-resources]
`finally` runs whether `try` finishes, throws or `return`s halfway; for resources, use try-with-resources.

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

Exceptions to "`finally` always runs": `System.exit()`, a JVM crash or `kill -9`, a thread stuck forever inside `try`, a daemon thread when the JVM shuts down.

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

A `return` (or `throw`) in `finally` **overrides** whatever the `try` produced; the original exception vanishes without a trace.
:::

:::tradeoff[try-with-resources vs closing resources by hand in `finally`]{level=mid}
try-with-resources arrived in Java 7. Anything that implements `AutoCloseable` should be opened with it:

```java
try (var conn = dataSource.getConnection();
     var ps = conn.prepareStatement("SELECT name FROM users WHERE id = ?")) {
    ps.setLong(1, id);
    try (var rs = ps.executeQuery()) {
        return rs.next() ? rs.getString(1) : null;
    }
}
```

- Resources close in **reverse** order of opening.
- If both the body and `close()` throw, the body's exception is primary and the `close()` failure is attached via `getSuppressed()` (carried along, not overwriting). With a hand-written `finally`, the `close()` exception typically overwrites the original.
:::
::::

::::deep[When to use exceptions, their cost and `OmitStackTraceInFastThrow`]
Throw when a method can't keep its contract; catch where you can handle it, otherwise rethrow with the `cause`.

```java
try {
    paymentGateway.charge(order);
} catch (IOException e) {
    throw new PaymentUnavailableException("Gateway unreachable for order " + order.id(), e); // keep the cause
}
```

| Don't | Why |
| --- | --- |
| Use exceptions for control flow (catching `NumberFormatException` to test whether a string is numeric in a hot loop) | `fillInStackTrace()` walks the whole stack, which is expensive |
| Swallow errors: `catch (Exception e) {}` | Bugs that take a whole day to find; at minimum log with the stack trace, or rethrow |
| Throw a bare `Exception` (`throw new Exception("Error")`) | Callers are forced into `catch (Exception e)`, which quietly catches real bugs (NPEs, bad indexes); throw `IllegalArgumentException`, `IllegalStateException` or a business exception |
| Catch `Throwable`/`Error` | Only at the outermost boundary (top-level handlers, frameworks) |

If you catch `InterruptedException` and don't rethrow, call `Thread.currentThread().interrupt()` to restore the interrupt flag.

Most of the cost is **capturing the stack trace** at construction, not `throw`/`catch`. The deeper the stack (Spring + Hibernate easily hit 100+ frames), the more it costs.

:::til[Helpful NullPointerExceptions (Java 14+)]{level=junior}
Java 14+ has **helpful NullPointerExceptions** (JEP 358; on by default since 15): the message tells you exactly what was null, e.g. `Cannot invoke "String.length()" because "user.name" is null`.
:::

For high-frequency business exceptions that don't need a stack trace, use the `Throwable(String message, Throwable cause, boolean enableSuppression, boolean writableStackTrace)` constructor with `writableStackTrace = false`.

:::pitfall[`OmitStackTraceInFastThrow` strips the stack trace from production NPEs]{level=senior}
HotSpot enables `-XX:+OmitStackTraceInFastThrow` by default: when the same `NullPointerException`/`ArithmeticException` is thrown repeatedly from the same JIT-compiled spot, the JVM reuses a preallocated instance **with no stack trace**. If production logs show a bare `java.lang.NullPointerException` with no lines under it, this is why. Find the first occurrence in the logs or turn the flag off while debugging.
:::
::::

::::deep[Syntax drills 1–4: compile errors, predicting exceptions, `finally`, checking a score]
**Exercise 1: Fix the compile error.** A method takes an int and throws `new Exception("...")` when the value is below a threshold, with no declaration. Make it compile.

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

**Exercise 2: Which ones throw?** Six tiny `main` methods (division by zero, a bad index, a bad cast, a method call on null...). Predict which throw at runtime and explain why.

| Snippet | Result | Why |
| --- | --- | --- |
| Print `1 / 0` | `ArithmeticException: / by zero` | Integer division by zero |
| 5-element array, read `list[5]` | `ArrayIndexOutOfBoundsException` | Valid indexes are 0..4 |
| `"abc".charAt(3)` | `StringIndexOutOfBoundsException` | Valid indexes are 0..2 |
| `(String) new Object()` | `ClassCastException` | The object isn't really a String; the compiler allows it because it's a legal downcast |
| `Object o = null; o.toString()` | `NullPointerException` | Calling a method on null |
| Print `1.0 / 0` | **No** exception, prints `Infinity` | IEEE 754 floating point: division by zero gives `Infinity`/`NaN` |

The first five are all unchecked (`RuntimeException`), so the compiler doesn't make you declare them and they only show up at runtime.

**Exercise 3: The `finally` questions.** Given `try { s1; s2; s3; } catch (Ex1 e) { s4; } finally { s5; } s6;` where `s2` may throw, which statements run in each case?

- No exception: `s1, s2, s3, s5, s6`.
- It throws `Ex1`: `s1, s2 (throws), s4, s5, s6`.
- It throws something else: `s1, s2 (throws), s5`, then the exception goes to the caller; `s6` does **not** run.

**Exercise 4: Checking a score with `throw` and `finally`.** Write `checkScore(int score)` that throws an `IllegalArgumentException` when the score is outside 0–10 and prints it otherwise. `main` reads an integer from the keyboard, calls `checkScore` inside a `try`, prints the error if there is one, and always prints a closing line in `finally`.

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

## 5. Working with AI

**Key idea:** AI tends to write error handling "to be safe": catch `Exception`, log, return `null`, retry everything. The code runs and happy-path tests pass, but the caller loses the ability to decide.

**Give to the AI:** listing every exception a method can throw (including from libraries) and writing `assertThrows` tests for each failure branch. Also summarising a long stack trace into "what the root failure is and which frame of our code threw it".

**Check yourself in AI-written code:**

- [ ] No `catch (Exception e)` or `catch (Throwable t)` outside the outermost handler.
- [ ] No `catch` that only logs and then does `return null`, `return 0` or `return false`.
- [ ] Every wrapped exception passes the `cause` (`new XException(msg, e)`).
- [ ] Retries only for transient failures, with a bounded count, and only for idempotent operations.
- [ ] Resources (`Connection`, streams, files) opened with try-with-resources; no `return` inside `finally`.
- [ ] Catching `InterruptedException` calls `Thread.currentThread().interrupt()` or rethrows.
- [ ] Each kind of failure has a test that checks both the exception type and that state is unchanged (balances, data).

**Sample prompt:**

```text
Below is pay() and the classes it calls.
1. List every exception that can occur and put each one into one of three groups:
   bad input, transient, bug/environment.
2. For each group, say what the caller should do (HTTP status, retry or not).
3. Point out where errors are swallowed, the cause is lost, or a non-transient failure is retried.
4. Write assertThrows tests for each group. Don't change the code until I approve the list.
```

## 6. Exercises for the AI era

**Key idea:** practise judgment: review AI-written retry code, choose how to report "not found", read an incident where stack traces vanish.

### Exercise 1: Review an AI-written retry

The AI added retries around the payment gateway, described as "fault tolerant, retries 3 times". Find the bug, say which test proves it, then fix it.

```java
Receipt payWithRetry(Gateway gateway, Order order) {
    for (int i = 0; i < 3; i++) {
        try {
            return gateway.charge(order);
        } catch (Exception e) {
            log.warn("retry {}", i);
        }
    }
    throw new PaymentUnavailableException("gateway down");
}
```

::::deep[Solution to exercise 1]
Three bugs, most dangerous first:

1. **It retries every exception**, including non-transient ones: a declined card still calls the gateway 3 times; an NPE from a bug is "retried" too. Run on JDK 21 against a fake gateway that always throws `CardDeclinedException`: it prints `retry 0`, `retry 1`, `retry 2`, then throws `PaymentUnavailableException: gateway down` with `cause=null` after `calls=3`. The customer is told "gateway down" instead of "card declined".
2. **The cause is lost**: the final exception carries no original failure, so the log can't say why.
3. **It retries a charge without an idempotency key**: a timeout does not mean nothing was charged; retrying can charge twice.

The test: a fake gateway that throws `CardDeclinedException`; assert `assertThrows(CardDeclinedException.class, ...)` and that the gateway was called once.

```java
Receipt payWithRetry(Gateway gateway, Order order) {
    PaymentUnavailableException last = null;
    for (int attempt = 1; attempt <= 3; attempt++) {
        try {
            return pay(gateway, order);            // pay() from section 4: only a timeout becomes PaymentUnavailableException
        } catch (PaymentUnavailableException e) {  // only transient failures are retried
            last = e;
            log.warn("payment attempt {} failed for {}", attempt, order.id(), e);
        }
    }
    throw last;                                     // keep the original failure and its cause
}
```

The gateway must accept an idempotency key (for example `order.id()`) so a retry never charges again; add backoff between attempts.
::::

### Exercise 2: Choose between two "not found" designs

The AI offers two signatures for a repository: `User findByEmail(String email)` throwing `UserNotFoundException`, and `Optional<User> findByEmail(String email)`. The sign-up screen calls it to check whether an email is taken; the `GET /users/{id}` API calls a similar method by id. Choose for each and explain.

::::deep[Solution to exercise 2]
- Checking the email at sign-up: **`Optional`**. "Not taken" is the normal result for most requests; an exception here is exceptions as control flow, paying for a stack trace and reading worse.
- `GET /users/{id}`: the repository still returns `Optional`; the service, which knows "no such user is the caller's mistake", calls `orElseThrow(() -> new UserNotFoundException(id))`, and `@RestControllerAdvice` turns it into a 404 as a `ProblemDetail` (see [part 2](/en/posts/xu-ly-loi-spring-boot)).
- What changes the choice: for a public API whose callers often forget to check the result, an exception makes it impossible to ignore. When "not there" is most of the calls, `Optional` is cheaper and clearer.
::::

### Exercise 3: Read an incident where stack traces disappear

After 6 hours of uptime the service logs only bare `java.lang.NullPointerException` lines with no `at` lines, about 40,000 per minute. Right after startup the stack traces were complete. Diagnose it, say what to do in the first 15 minutes, and how to fix the root cause.

::::deep[Solution to exercise 3]
Diagnosis: HotSpot enables `-XX:+OmitStackTraceInFastThrow` by default. When the same NPE is thrown repeatedly from JIT-compiled code, the JVM reuses an instance with no stack trace. That is why the `at` lines were there at first and then vanished.

In 15 minutes: search the logs for the **first occurrences** of this error since the last restart; those still carry the full stack trace and the helpful NPE message (the null variable's name). If the logs have rotated away, restart one instance with `-XX:-OmitStackTraceInFastThrow` to capture it again.

Root fix: fix where the null gets in (validate input at the boundary, `Objects.requireNonNull` in constructors). Add an alert on the error rate, since 40,000 lines a minute is a logging cost too. There is no need to disable the flag permanently in production.
::::

## Remember

- [ ] Put a failure into one of three groups: bad input, transient, bug/environment, and say what the caller does with each.
- [ ] Checked exceptions must be caught or declared with `throws`; `Error` is unchecked but isn't a logic bug.
- [ ] Predict which statements run as an exception passes through `try-catch-finally` and several stack levels; catch subclasses before superclasses.
- [ ] Open resources with try-with-resources (it keeps suppressed exceptions); never `return` from `finally`.
- [ ] Keep the cause, don't swallow, don't throw a bare `Exception`, don't use exceptions for control flow.
- [ ] The cost is capturing the stack trace; production NPEs lose their stack trace because of `OmitStackTraceInFastThrow`.
- [ ] Reject AI code that retries every exception or catches and returns `null`.

## References

- [JEP 358: Helpful NullPointerExceptions](https://openjdk.org/jeps/358) (Java 14)
- [The Java Tutorials: Exceptions](https://docs.oracle.com/javase/tutorial/essential/exceptions/)

## Useful phrases for interviews

- "The compiler enforces a catch-or-declare rule for checked exceptions; unchecked ones are left to the developer."
- "When I wrap an exception, I always pass the original as the cause so we don't lose the stack trace."
- "If we see a bare NullPointerException with no stack trace in production, I'd suspect OmitStackTraceInFastThrow."
- "Catch blocks are checked from top to bottom, so the more specific exception has to come first."
- "try-with-resources closes resources in reverse order and keeps a failure in `close()` as a suppressed exception."
- "I'd never put a `return` in a `finally` block, because it silently discards the exception from the `try`."
- "Exceptions are for when a method can't keep its contract, not for normal control flow."
- "Checked versus unchecked only exists in the compiler; at the bytecode level the JVM treats them the same."
