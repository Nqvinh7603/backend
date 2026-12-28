---
title: "What does structured concurrency solve that CompletableFuture doesn't, and how do you use StructuredTaskScope in Java 25?"
level: senior
access: pro_only
order: 530
subtopic: java-25-concurrency
tags: [structured-concurrency, structuredtaskscope, virtual-thread, java-25]
posts: [structured-concurrency-va-scoped-value, completablefuture-va-lap-trinh-bat-dong-bo]
related: [completablefuture-parallel-calls-timeout, scopedvalue-vs-threadlocal, java-virtual-threads, virtual-thread-pinning-jep-491]
quiz:
  question: "Java 25, `StructuredTaskScope.open()` forks two branches; branch A throws after 10 ms, branch B needs 5 seconds. What does `join()` do?"
  options:
    - "Waits the full 5 seconds for B, then throws A's error"
    - "Returns normally; A's error only shows up when you call `a.get()`"
    - "Leaves B running in the background and throws A's error at once"
    - "Cancels B (interrupt) and throws `FailedException` wrapping A's error"
  answer: 3
  why: "The default joiner of `open()` waits for all branches to succeed: one failure makes the scope cancel the rest and `join()` throws `FailedException`. No branch keeps running after the `try` block ends."
  wrong:
    - "The scope cancels B as soon as A fails, so `join()` throws almost at once instead of waiting 5 seconds."
    - "With the default joiner, `join()` itself throws. You do not have to call `get()` on a subtask to see it."
    - "B is interrupted, and the scope waits for it to stop before closing. No task outlives the `try` block."
---

## Short answer

A subtask never outlives the `try` block that started it. If one branch fails, the others are cancelled. It is still a preview in Java 25 (JEP 505).

```mermaid
flowchart TD
  O["open()"] --> F1["fork: order"]
  O --> F2["fork: promotions"]
  F2 -->|"fails"| C["Cancel the other branch"]
  F1 --> J["join()"]
  C --> J
  J --> E["Results, or FailedException"]
```

**3 points to say:**

1. Errors, cancellation and timeouts follow the parent–child tree.
2. One virtual thread per branch.
3. The Java 25 API differs from Java 21's.

## 1. Cancelling the other tasks when one fails

A detail page needs an order and its promotions, so you load both in parallel. Promotions fail after 10 ms, while the order needs 5 seconds. With `CompletableFuture.allOf(...)` you still wait the full 5 seconds to get the error, and `cancel()` doesn't interrupt the running thread. Stopping early means writing the cancellation code yourself for each future.

`StructuredTaskScope` does that for you:

```java
try (var scope = StructuredTaskScope.open()) {
    var order = scope.fork(() -> orders.find(id));
    var promo = scope.fork(() -> promos.find(id));
    scope.join();                                   // failure: FailedException
    return new Page(order.get(), promo.get());     // get() before join(): IllegalStateException
}
```

When promotions fail, the scope interrupts the order branch and `join()` throws `FailedException` wrapping the original error. The `try` block waits for every branch to stop before it closes, so code that ignores interrupts will hold you up here.

For a shared deadline, use `open(joiner, cf -> cf.withTimeout(Duration.ofSeconds(2)))`; past it, `join()` throws `TimeoutException`.

## 2. Choosing a `Joiner` by the results you need

| Need | Joiner |
| --- | --- |
| All results | the default, `awaitAllSuccessfulOrThrow()` |
| The fastest result | `anySuccessfulResultOrThrow()` |
| Optional branches may fail | `awaitAll()`, then check `subtask.state()` |

If the page can still be shown without promotions, use the last row.

## Follow-up questions

- **AI generated `new StructuredTaskScope.ShutdownOnFailure()`?** That's the Java 21–24 API; it doesn't compile on 25.
- **Can another thread call `fork`?** No, only the thread that opened the scope; others get `WrongThreadException`.
- **Trap:** Forking 1,000 branches because virtual threads are cheap. With 10 connections in the pool, 990 of them stand waiting, so you still have to limit parallelism.
