---
title: "Java exceptions: checked vs unchecked, try-catch-finally and the call stack"
description: "A payment method catches everything and returns null, and 1,200 orders hang without anyone noticing. From there: throwing exceptions that tell the caller what to do, checked and unchecked, where to catch, and closing files without losing the error."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [checked-exception, try-catch-finally, try-with-resources, call-stack, stack-trace]
---

> **Exceptions and error handling** series: **1. Exceptions in Java** · [2. Custom exceptions and error handling in Spring Boot](/en/posts/xu-ly-loi-spring-boot)

:::summary
A good exception tells the caller whether to fix the data, try again or stop. Catch it only where there is something to do about it, keep the original cause when you wrap it, and open files and connections with try-with-resources. The two quickest ways to make an error vanish are a `catch` that returns `null` and a `return` inside `finally`.
:::

::::sheet
### Exceptions, `throw` and `catch`
An exception is an object that describes a problem at run time. The method that detects it throws, and a method that can handle it catches. If nobody catches it, the thread stops.

```mermaid
flowchart TD
  C["method3 detects a problem: throw"] --> B["method2: no match, passes it on"]
  B --> A["method1: matching catch, handles it"]
  A -.->|nobody catches| M["JVM prints stack trace, thread stops"]
```

### Checked and unchecked exceptions
Everything you can throw is a `Throwable`. The compiler makes you catch or declare a **checked exception**, but not an **unchecked exception**.

| Branch | Kind | Example |
| --- | --- | --- |
| `Error` | unchecked, don't catch | `OutOfMemoryError` |
| `Exception` (minus Runtime) | checked | `IOException`, `SQLException` |
| `RuntimeException` | unchecked, usually a bug | `NullPointerException` |

### Order of `catch` blocks
Java checks `catch` blocks from top to bottom and runs only the first match, so subclasses must come before superclasses.

```java
try {
    process(Files.readString(path));
} catch (NoSuchFileException e) { // specific first
    log.warn("Missing file {}", path);
} catch (IOException e) {         // general after
    throw new ConfigException("Read failed", e);
}
```

### `finally` and try-with-resources
`finally` runs even when `try` throws or returns. To close files and connections, use **try-with-resources**, which closes them in the reverse order of opening.

- If nothing catches the exception, `finally` still runs but the code after it doesn't
- `finally` doesn't run after `System.exit()` or a JVM crash
- A `return` in `finally` discards the exception from `try`
- A failure while closing is attached to the main exception as suppressed

### Throwing specific exceptions and keeping the `cause`
Throw when a method can't do what it promises. When you wrap an exception, always pass the original one as the **cause**.

- Don't leave a `catch (Exception e) {}` block empty
- Throw a specific type, not a bare `Exception`
- Return an `Optional` for normal results such as "not found"
- After catching `InterruptedException`, call `interrupt()` on the thread again

### Remember
- The compiler only forces you to handle checked exceptions.
- Catch subclasses before superclasses.
- Open files and connections with try-with-resources.
- Pass the original exception along when you wrap it.
### Interview points
- How do checked and unchecked differ? → The compiler makes you catch or declare checked ones.
- Does `finally` always run? → Yes, unless `System.exit()` is called or the JVM dies.
- Why is creating an exception slow? → The JVM captures the stack trace, and deeper stacks cost more.
### Common mistakes
- Writing `return` in `finally` loses the original exception.
- Wrapping without the `cause` loses the original stack trace.
- Not knowing that `OmitStackTraceInFastThrow` strips the stack trace from repeated NPEs.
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

Your payment method runs quietly for months, until one evening the payment gateway is slow and every call times out after 3 seconds:

```java
Receipt pay(Gateway gateway, Order order) {
    try {
        return gateway.charge(order);
    } catch (Exception e) {
        log.error("pay failed", e);
        return null;
    }
}
```

There is a `try` and there is a log line, so at a glance it looks careful. But the controller receives `null` and returns 200 with an empty body. After one peak hour, 1,200 orders are stuck at "processing". Customers don't know whether to click again or wait. The log has every error, while the methods that called `pay()` carry on as if the payment went through.

## Choosing an exception by how the caller will handle it

`pay()` doesn't know who is calling, so it can't decide how to handle the error by itself. Its job is to throw the right type of exception, so the caller can pick one of three responses.

```mermaid
flowchart LR
  F["An error happens"] --> I["Bad input:<br/>caller fixes and resends"]
  F --> T["Transient:<br/>caller retries"]
  F --> B["Bug, environment:<br/>stop, log, return 500"]
```

A negative amount or an expired discount code means the customer has to fix it and send again, so the API returns 400 or 409 with the reason. A timeout may work in a moment, so try a few more times and return 503 if it still fails. A `null` where none is allowed, or a machine out of memory, can't be handled by the caller: stop the request, log the full stack trace, return 500.

Here is `pay()` rewritten to keep those three cases separate:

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

`throw` stops the method on that line. The JVM walks back up through the methods still waiting for a result, which is called the call stack, and looks for the first `catch` of a matching type. If nobody catches it, the thread stops and prints a stack trace.

Look at the `e` at the end of each `throw` inside a `catch`. That is the original cause. Leave it out and the log only says "gateway timeout", with nothing about where it broke. The order of the two `catch` blocks matters as well: `SocketTimeoutException` is a subclass of `IOException`, so it goes first. Swap them and the code doesn't compile: `exception SocketTimeoutException has already been caught`.

## Checked exceptions versus unchecked exceptions

Everything you can throw is a `Throwable`, which splits into `Error` and `Exception`. An `Error` reports a serious problem in the JVM itself, such as running out of memory; don't catch it. `Exception` splits again. `RuntimeException` and its subclasses are unchecked, and so is `Error`: the compiler says nothing. The rest, such as `IOException`, are checked: you have to `catch` them or write `throws` on the method.

For my own business exceptions I choose unchecked. A checked one makes every method in between declare `throws`, although none of them can do anything about the error, and it gets in the way as soon as you use a lambda or a stream. It is only worth it when the caller is right next to the code and really has a way to recover.

Don't throw for ordinary situations either. Looking up an email and finding nothing is a valid result, so return an `Optional`. The expensive part of an exception is creating it, because the JVM has to capture the whole call stack.

## Placing try-catch in the layer that can handle the exception

Before you write `catch`, try saying out loud what you will do after catching. Turning it into a clearer exception, as `pay()` just did, is something. So is retrying. If the answer is only "log it", don't catch it and let the exception reach the layer above, because when every layer catches, logs and rethrows, one error shows up five times in the log.

`catch (Exception e)` only makes sense in the outermost layer: Spring's `@RestControllerAdvice`, a loop that reads messages, a background job. Catching there means one bad message doesn't stop the whole consumer. [Part 2](https://steelreed.com/en/posts/xu-ly-loi-spring-boot/) continues from here with Spring Boot.

One exception that often gets caught and ignored is `InterruptedException`. It means that something else has asked this thread to stop. If you can't rethrow it, call `Thread.currentThread().interrupt()`, otherwise the thread never learns that it was asked to stop.

## Closing files with try-with-resources instead of finally

`finally` runs whether `try` ended normally, threw, or returned halfway, so people used to close files there. A common mistake is writing `return` inside it: the exception being thrown is dropped, and the method returns as if there had been no error.

These days, open files, `Connection`s and streams with try-with-resources: `try (var in = Files.newInputStream(path)) { … }`. They close by themselves when the block ends, the last one opened first. If closing fails too, the original exception still comes out, and the closing error is attached to it and shows up in the stack trace under `Suppressed`.

## Exercises

### Exercise 1: Find the bugs in a retry that catches every exception

You ask an AI to make `pay()` more fault tolerant, and it gives you this with the note "retries 3 times, safe". The happy-path test still passes. Find the bugs, think of a test that turns it red, then fix it.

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
1. It retries on every exception. A declined card still hits the gateway 3 times, and a `NullPointerException` from a bug is "retried" too. Test: a fake gateway that always throws `CardDeclinedException`; check that it was called once and that you get a `CardDeclinedException`. This code calls it 3 times and reports "gateway down".
2. The final exception doesn't carry the original cause.
3. A timeout doesn't mean the card wasn't charged. Calling again without an idempotency key can charge the customer twice.

The fix: call the `pay()` above in place of `gateway.charge`, catch only the temporary error (`PaymentUnavailableException`), wait a little between attempts, send the same idempotency key every time, and when the attempts run out, throw again with the last error as the `cause`.
::::

### Exercise 2: NullPointerException logged without a stack trace

After 6 hours the service only logs `java.lang.NullPointerException`, with no `at` lines, about 40,000 times a minute. Right after startup the stack traces were complete. What is going on, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
When the same spot keeps throwing an NPE, HotSpot compiles that code and reuses one ready-made exception that has no stack trace. The flag is called `OmitStackTraceInFastThrow` and it is on by default. In a test on JDK 25 with a loop that only throws NPEs, the stack trace disappeared after about 6,600 times; your machine will give a different number.

In the first 15 minutes, search the log for the earliest errors after the latest startup. Those still have their `at` lines, and the message says which variable was null: `Cannot invoke "Order.id()" because "order" is null`. If the old logs are gone, restart one machine with `-XX:-OmitStackTraceInFastThrow`.

The real fix is to stop `null` at the entrance, by validating requests and using `Objects.requireNonNull` in constructors. Add an alert on the error rate so that next time you hear about it sooner than 6 hours. The flag doesn't have to stay off.
::::

## Useful phrases for interviews

- "The compiler enforces a catch-or-declare rule for checked exceptions; unchecked ones are left to the developer."
- "When I wrap an exception, I always pass the original as the cause so we don't lose the stack trace."
- "If we see a bare NullPointerException with no stack trace in production, I'd suspect OmitStackTraceInFastThrow."
- "Catch blocks are checked from top to bottom, so the more specific exception has to come first."
- "try-with-resources closes resources in reverse order and keeps a failure in `close()` as a suppressed exception."
- "I'd never put a `return` in a `finally` block, because it silently discards the exception from the `try`."
- "Exceptions are for when a method can't keep its contract, not for normal control flow."
- "Checked versus unchecked only exists in the compiler; at the bytecode level the JVM treats them the same."
