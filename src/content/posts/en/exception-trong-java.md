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
  F["An error happens"] --> I["Bad input:<br/>caller fixes and resends"]
  F --> T["Transient:<br/>caller retries"]
  F --> B["Bug, environment:<br/>stop, log, return 500"]
```

- Every error must answer one question: what can the caller **do**: fix the input, retry, or stop.
- Exceptions separate where an error is *detected* from where it is *decided*; catch at the layer with enough context, not at every layer.
- Checked: the compiler forces "catch or declare `throws`"; unchecked (`RuntimeException`, `Error`) doesn't. Catch subclasses before superclasses.
- `finally` runs even when `try` throws or returns; open resources with try-with-resources; `return` inside `finally` swallows the exception.
- Keep the `cause` when wrapping; don't swallow errors or throw plain `Exception`; the cost is capturing the stack trace.

**Read on if:** your code has `catch (Exception e)`, or you're about to review AI-written retry or error handling code.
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

## 1. The problem

The payment gateway times out after 3 seconds. `pay()` has `catch (Exception e) { log.error(...); return null; }`, and the controller returns 200 with an empty body. In one peak hour, **1,200 orders** sit at "processing" forever, and nobody knows whether to retry or tell the customer.

## 2. Key idea

The place that detects an error rarely knows what to do about it. It must carry enough information for an upper layer to decide. Middle layers without context let the error fly up; the boundary layer (controller, consumer, job) decides.

| Error kind | What the caller can do | Java | The boundary returns |
| --- | --- | --- | --- |
| Bad input, business rule broken | fix and resend | `IllegalArgumentException`, a business exception | 400, 409 with a reason |
| Transient (timeout, lost connection) | retry later | `SocketTimeoutException` wrapped in your own exception | bounded retry, or 503 |
| Bug, broken environment | nothing, just stop | `NullPointerException`, `OutOfMemoryError` | 500, log the full stack trace |

`pay()` above folded all three kinds into one `null`, so no layer can choose any more.

### 2.1 Checked or unchecked?

The tree: `Throwable` → `Error` (the JVM is in trouble, don't catch) and `Exception` → `RuntimeException` (unchecked). **Checked** means an `Exception` outside `RuntimeException`: the compiler forces you to catch it or declare `throws`. It's a compiler rule only; the JVM doesn't care.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Unchecked business exception | a rule is broken and the caller needs a code and data | "nothing found" is a normal result |
| `Optional` | "not found" is a valid result | the caller must not ignore the error |
| Checked exception | narrow API, nearby caller that can really recover | the error must pass through lambdas, streams, many layers |
| Catch and wrap with `cause` | at a boundary: `IOException` becomes a domain error | at every layer just to log and rethrow |
| `catch (Exception e)` | the outermost handler: `@RestControllerAdvice`, a consumer loop | in business code |

`finally` runs whether `try` finishes, throws or returns. A `return` inside `finally` **swallows** the exception from `try`. Open resources (`Connection`, streams) with **try-with-resources**: they close automatically, and errors while closing are kept as suppressed exceptions.

## 3. In Java

Throw the kind of error that says what the caller can do, and keep the `cause` when wrapping.

```java
Receipt pay(Gateway gateway, Order order) {
    if (order.amount() <= 0)                             // bad input: message includes the value
        throw new IllegalArgumentException("amount must be positive, got " + order.amount());
    try {
        return gateway.charge(order);                    // throws IOException (checked)
    } catch (SocketTimeoutException e) {                 // subclass of IOException: goes first
        throw new PaymentUnavailableException("gateway timeout for order " + order.id(), e);
    } catch (IOException e) {                            // can't recover here
        throw new IllegalStateException("gateway protocol error for order " + order.id(), e);
    }
}
// timeout -> PaymentUnavailableException, cause=java.net.SocketTimeoutException: Read timed out
```

No `catch (Exception e)`, no `return null`. Other languages: Go's `fmt.Errorf("charge %s: %w", id, err)` keeps the cause; Node.js has `new Error(msg, { cause })`.

::::deep[The cost of exceptions, and NPEs without stack traces]
- The expensive part of an exception is **capturing the stack trace** at creation, not the `throw`. Don't use exceptions for normal control flow (checking whether an email exists).
- **Helpful NullPointerExceptions** (Java 14+) name the null variable: `Cannot invoke "Order.id()" because "order" is null`.
- HotSpot enables `-XX:+OmitStackTraceInFastThrow` by default: when the same NPE is thrown repeatedly in JIT-compiled code, the JVM reuses one instance **without a stack trace**. Production logs have full `at` lines at first and only a bare `java.lang.NullPointerException` hours later.
- When catching `InterruptedException`, call `Thread.currentThread().interrupt()` or rethrow; swallowing it means the thread can't be stopped.
::::

## 4. Working with AI

AI tends to write error handling "to be safe": catch `Exception`, log, return `null`, retry everything. The code runs and happy-path tests pass, but the caller can no longer decide.

**Hand to AI:** listing every exception a method can throw (including from libraries), writing an `assertThrows` test for each branch, summarising a long stack trace into "the root error and which frame of our code threw it".

**Check in AI-written code:**

- [ ] No `catch (Exception e)` outside the outermost handler; no `catch` that returns `null`.
- [ ] Every wrapped exception passes the `cause`.
- [ ] Retries only for transient errors, bounded, on idempotent operations.
- [ ] Resources are opened with try-with-resources; no `return` inside `finally`.
- [ ] Tests check both the exception type and that state is unchanged (balance, data).

## 5. Exercises

### Exercise 1: Review a retry function

The AI says: "fault tolerant, retries 3 times". Find the bugs, name a test that proves them, fix it.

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

::::deep[Solution to Exercise 1]
1. **Retries every exception**: a declined card still hits the gateway 3 times, and an NPE from a bug is "retried" too. Test: a fake gateway that always throws `CardDeclinedException`; assert one call and a `CardDeclinedException`. The current code calls 3 times and reports "gateway down".
2. **Loses the cause**: the final exception doesn't carry the original error.
3. **Retries a charge without an idempotency key**: a timeout doesn't mean nothing was charged; a retry may charge twice.

Fix: catch only `PaymentUnavailableException` (transient), back off between attempts, send the same idempotency key on every attempt, and rethrow with the last error as the `cause`.
::::

### Exercise 2: Read a missing-stack-trace incident

After 6 hours the service logs only bare `java.lang.NullPointerException` lines, no `at` lines, about 40,000 per minute. Right after startup there were full stack traces. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** `OmitStackTraceInFastThrow`: a repeated NPE in JIT-compiled code reuses an instance without a stack trace.
- **15 minutes:** search the logs for the first occurrences after the latest startup; they still have the full trace and the null variable name. If logs have rotated away, restart one instance with `-XX:-OmitStackTraceInFastThrow`.
- **Root fix:** stop nulls at the boundary (validate input, `Objects.requireNonNull` in constructors); alert on error rate. No need to disable the flag permanently.
::::

## Summary

- Every error belongs to one group: bad input, transient, bug; the caller does something different for each.
- Checked exceptions must be caught or declared; catch subclasses before superclasses.
- Catch where a decision is made; keep the `cause` when wrapping; never swallow errors.
- Try-with-resources for resources; no `return` inside `finally`.
- Retry only transient errors, bounded, on idempotent operations.

Read more: [Part 2: Custom exceptions and error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot).

## Useful phrases for interviews

- "The compiler enforces a catch-or-declare rule for checked exceptions; unchecked ones are left to the developer."
- "When I wrap an exception, I always pass the original as the cause so we don't lose the stack trace."
- "If we see a bare NullPointerException with no stack trace in production, I'd suspect OmitStackTraceInFastThrow."
- "Catch blocks are checked from top to bottom, so the more specific exception has to come first."
- "try-with-resources closes resources in reverse order and keeps a failure in `close()` as a suppressed exception."
- "I'd never put a `return` in a `finally` block, because it silently discards the exception from the `try`."
- "Exceptions are for when a method can't keep its contract, not for normal control flow."
- "Checked versus unchecked only exists in the compiler; at the bytecode level the JVM treats them the same."
