---
title: "Clean code: error handling, boundaries and behaviour-preserving refactoring"
description: "The PR says it only tidies the code and the unit tests are green, yet 338 of 20,000 orders are off by one dong. How to record what the old code does before touching it, what tests tend to miss, and why an SDK's error codes should stop at the adapter."
date: 2026-11-18
area: oop-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [clean-code, refactoring, characterization-test, checked-exception, anti-corruption-layer]
---

> **Clean code** series: [1. Code that humans and AI can read](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) · **2. Error handling, boundaries and refactoring**

:::summary
A refactor changes how code is written and keeps its results, including the results of the cases that fail. For old code without tests, run it on a large number of inputs, save the output, and make the new code match it exactly. Where behavior does need to change, put that in its own commit and say so in the PR.
:::

::::sheet
### Catching exceptions and writing error messages
Catch an exception only where you can handle it, and leave the rest to one central handler. After a `catch`, data must still be consistent.

```java
throw new PaymentException(
  "Failed to capture payment " + paymentId
  + " for order " + orderId
  + ": gateway returned 402", cause);
```

### Checked and unchecked exceptions
A **checked exception** forces callers to `catch` it or declare `throws`, so it spreads through many methods. Spring services usually use unchecked exceptions for business errors.

| Kind | When to use |
| --- | --- |
| Checked | Errors the caller can usually handle right there |
| Unchecked | Default for business errors |
| Wrap | A library's checked exceptions, in the adapter, keeping `cause` |

### Choosing a mock, a fake or a real object
Tests should check behaviour, not repeat the implementation. If you mock everything and `verify` each call, tests fail on every refactor.

- Real objects for value objects and pure logic
- A **fake** (HashMap, `Clock.fixed`) for stateful dependencies
- A **mock** when the call itself is the behaviour
- Testcontainers for SQL and Kafka, not mocked JDBC

### Wrapping a third-party SDK in an adapter
The SDK's types stay inside the adapter, and other code calls your own interface. Switching vendors only takes a new adapter.

```mermaid
flowchart TD
  S["Service"] --> P["Port: SmsSender"]
  P --> A["Adapter: AcmeSmsSender"]
  A --> V["Acme SDK"]
  R["ArchUnit in CI"] -.->|"blocks vendor imports"| S
```

### Safe refactoring with a golden master
Refactoring changes structure and keeps behaviour. A **golden master** is the old code's output on many inputs, and the new code must match it exactly.

```mermaid
flowchart TD
  A["Generate 20,000 inputs, fixed seed"] --> B["Run old code, record output"]
  B --> C["One small refactor step"]
  C --> D{"Identical output?"}
  D -->|yes| E["Separate refactor commit"]
  D -->|no| F["Revert that step"]
```

### Remember
- An error message says what failed, for whom and why, and keeps `cause`.
- A class that needs five mocks usually does too much.
- Keep refactor commits apart from behaviour changes.
- How money is rounded is a business rule.
### Interview points
- Checked or unchecked in Spring? → Unchecked for business errors, and wrap library checked exceptions.
- When do you use a mock? → When the call itself is the behaviour under test.
- How do you refactor untested code? → Build a golden master, take small steps, test each one.
### Common mistakes
- Rounding money too early, which put 338/20,000 orders off by one dong.
- Trusting the golden master and skipping edge values when moving `double` to `BigDecimal`.
- Logging and rethrowing at every layer, so one error is logged five times.
::::

An AI splits a 95-line checkout function into smaller ones, the PR says "refactor only", and the old unit tests are all green. Before merging, someone runs both versions on 20,000 generated orders, and 338 are off by one dong. The new version rounds the discount as soon as it is computed, the old one rounded only at the end. The old tests check what their author thought of, and nobody had thought of rounding.

## Record legacy behavior with a golden master

**Before refactoring, run the old code on many inputs and keep the output, called a golden master. The new version must match it line by line.**

```java
@Test
void refactorKeepsBehaviour() {
    List<Map<String, Object>> cases = cases(7, 20_000);   // fixed seed, includes bad input
    List<String> before = cases.stream().map(new legacy.OrderProcessor()::process).toList();
    List<String> savedRows = new ArrayList<>();
    AtomicInteger ids = new AtomicInteger(1000);
    CheckoutService svc = new CheckoutService(
            (id, cid, total, pm) -> savedRows.add(id + "," + cid + "," + total + "," + pm),
            () -> "O" + ids.incrementAndGet());
    List<String> after = cases.stream().map(svc::process).toList();
    assertEquals(before, after);   // every element, including "ERROR:<code>"
    // and compare savedRows with legacy.OrderProcessor.DB: side effects are behavior too
}
```

- The seed `7` is fixed, so an order that fails today fails again tomorrow.
- The 20,000 cases must include bad input.
- The reference output has to come from the old code. If an AI works out the expected results, you're only testing its reasoning.
- Rows saved and events sent are behavior too, so compare them as well.
- Pin the current time and random ids first, as `ids` does above, or every comparison fails.

Once the golden master is in place, change the code one small step at a time:

```mermaid
flowchart LR
  K["Lock behavior:<br/>golden master"] --> B["Refactor<br/>one small step"]
  B --> S{"Identical<br/>output?"}
  S -->|yes| C["Commit<br/>the refactor alone"]
  S -->|no| R["Revert<br/>that step"]
```

If the output differs, revert the last step, so you never search for the bug across many changes.

## Test edge values and fix bugs in a separate commit

**A golden master only catches bugs on the inputs it has, so add edge-value tests when you change a data type.**

For example, switching from `double` to `BigDecimal` keeps all 20,000 cases green, because no order has a price of `NaN`:

| Call | Result |
| --- | --- |
| `Double.parseDouble("NaN")` | Returns `NaN` |
| `new BigDecimal("NaN")` | Throws |

Changing the library that parses numbers needs extra tests too. A rename or a function extracted by the IDE doesn't.

If you meet a `catch (Exception e)` that quietly skips a broken line item, don't fix it in the refactoring PR:

1. Leave it and write it down.
2. In the next commit, throw a business exception that extends `RuntimeException`, with its `cause`, so Spring rolls back the whole order.
3. If that commit causes trouble, revert just that one and keep the refactor.

## Wrap a third-party SDK in one adapter

**Keep the SDK's types, error codes and exceptions inside one adapter, because an upgrade can change what they mean.**

- The rest of the code calls your own interface, such as `SmsSender`.
- Add an ArchUnit rule, or a `grep` in CI, that stops imports of the vendor's package elsewhere.
- Standard libraries like `java.time` don't need wrapping.

Next to the adapter, keep a few learning tests: they call the SDK directly and record which codes are temporary and which make retrying pointless. Rerun them on every upgrade to see what the vendor changed. Exercise 2 is an incident without them.

## Exercises

### Exercise 1: Review an AI-written golden master

The AI's PR says: "Golden master, 20,000 cases, green, the refactor is safe". What kind of bug does this test miss? Prove it, then fix it.

```java
@Test
void goldenMaster() {
    for (Map<String, Object> c : cases(7, 20_000)) {
        String before = new legacy.OrderProcessor().process(c);
        String after = svc.process(c);
        // only compare successful orders to keep it short, error cases don't affect revenue
        if (before.startsWith("OK")) assertEquals(before, after);
    }
}
```

::::deep[Solution 1]
It only compares the 8,495 successful cases and skips the 11,505 failing ones (over 57%). So it catches bugs in one direction only: if the new code wrongly rejects a valid order the test fails, but if it wrongly accepts an order that should be rejected the test stays green.

To prove it, plant a bug: make the new parser treat an unknown payment method as `COD`. The old code returns `ERROR:...`, the `if` skips the case, and the test stays green while 2,179 bad orders now go through.

Fix: compare every element, compare the saved data too, and print the number of cases per kind of result. "Error cases don't affect revenue" is wrong as well, since accepting an order above the COD limit or with a `NaN` price is exactly how you lose money.
::::

### Exercise 2: Find why OTPs fail after an SMS SDK upgrade

After an SMS SDK upgrade, the share of OTPs delivered drops from 99.2% to 71%, with no 5xx alerts. The log repeats `SmsResult.Rejected: rate limited (code 4290)`. The adapter treats `vendorCode / 1000 == 4` as `Rejected`, meaning our fault, don't retry. What is happening, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution 2]
The new version uses `4290` for rate limiting, which is temporary. The adapter files every `4xxx` under "retrying is pointless" and returns `Rejected`. That is an ordinary result, no exception is thrown, so no alert is sent.

In the first 15 minutes, go back to the old SDK version. Or hotfix it: on `4290`, throw `SmsUnavailableException` so the layer above retries, waiting longer each time. Add an alert on the rate of `Rejected`.

The real fix is to drop the `/ 1000` and use a table that spells out each error code, treating unfamiliar codes as temporary and logging a warning. Write learning tests for what the codes mean and rerun them on every SDK upgrade.
::::

## Useful phrases for interviews

- "Before touching legacy code, I pin its current behaviour down with characterization tests."
- "This commit is behaviour-preserving, and the golden master is the evidence."
- "Swallowing that exception turns a parsing error into silently wrong data."
- "I'd keep the vendor's types behind an adapter so they never cross the boundary."
- "The rounding mode is a business rule, not an implementation detail."
- "I prefer a fake over a mock here, so the test survives refactoring."
- "Let's split this into a refactoring PR and a behaviour-change PR."
- "Clean code isn't the goal; we refactor where the code is about to change a lot."
