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
### Handling errors properly
Treat a `try` block like a transaction: **`catch` must leave the state consistent**. Catch only where you can act (retry, fallback); handle the rest centrally.

```java
throw new PaymentException(
  "Failed to capture payment " + paymentId
  + " for order " + orderId
  + ": gateway returned 402", cause);
```

### Checked or unchecked
A **checked exception** forces callers to `catch` or declare `throws`, so it spreads through signatures. Spring services use **unchecked** for domain errors.

| Kind | When to use |
| --- | --- |
| Checked | Errors callers often recover from locally |
| Unchecked | Default for domain exceptions |
| Wrap | Library checked ones, at the boundary, keep `cause` |

### Mock, fake or real object
Tests check **behaviour**, not a copy of the implementation. Mocking everything and `verify`ing each call breaks tests on refactor.

- **Real object**: value objects, pure logic
- **Fake** (HashMap, `Clock.fixed`): stateful dependencies
- **Mock**: when the interaction itself is the behaviour
- Real SQL, Kafka: Testcontainers, not mocked JDBC

### Wrap the SDK behind an adapter
Third-party types live only in the **adapter**; the core talks through its own interface. Switching vendors means writing a new adapter.

```mermaid
flowchart TD
  S["Service"] --> P["Port: SmsSender"]
  P --> A["Adapter: AcmeSmsSender"]
  A --> V["Acme SDK"]
  R["ArchUnit in CI"] -.->|"blocks vendor imports"| S
```

### Safe refactoring with a golden master
Refactoring changes structure and **keeps behaviour**. Record the old code's output on many inputs; every later version must match exactly.

```mermaid
flowchart TD
  A["Generate 20,000 inputs, fixed seed"] --> B["Run old code, record output"]
  B --> C["One small refactor step"]
  C --> D{"Identical output?"}
  D -->|yes| E["Separate refactor commit"]
  D -->|no| F["Revert that step"]
```

### Remember
- Error message: what failed, for whom, why, keep `cause`.
- Needing five mocks usually means the class does too much.
- Keep refactor commits apart from behaviour changes.
- How money is rounded is a business rule.
### Interview points
- Checked or unchecked in Spring? → Unchecked domain, wrap library checked ones at boundary.
- When do you use a mock? → When the interaction is the behaviour under test.
- Refactor untested legacy code? → Golden master first, small steps, test every step.
### Common mistakes
- Rounding money at an intermediate step: off by 1 in 338/20,000 orders.
- Trusting the golden master for all inputs: `double` to `BigDecimal` needs probes.
- Logging and rethrowing at every layer: one error logged five times.
::::

The checkout function is 95 lines long and nobody likes touching it. An AI splits it into smaller functions, it reads much better, the PR says "refactor only", and the old unit tests are all green. Before merging, someone runs the old and the new version on 20,000 generated orders and compares every result. 338 of them are off by one dong. The new version rounds the discount as soon as it is computed, and the old one rounded only at the end.

The old unit tests weren't wrong. They check what their author thought of, and nobody had thought of rounding.

## Record the old code before you understand it

Faced with a function like that, the reflex is to read until you understand all of it, then write tests. The other way round is faster: run it on a great many inputs, keep the output as the reference, and require the new version to match line by line. That saved output is called a golden master.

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

The `7` is a fixed seed, so if an order fails today, the same order fails tomorrow. The 20,000 cases must include bad input. The reference output has to come from the old code. An AI writes this kind of test quickly, but if it works out the expected results itself, you're only testing its reasoning. The last comment is the part people skip: rows saved and events sent are behavior too, so compare them as well.

With the net in place you can start changing things, one small step at a time.

```mermaid
flowchart LR
  K["Lock behavior:<br/>golden master"] --> B["Refactor<br/>one small step"]
  B --> S{"Identical<br/>output?"}
  S -->|yes| C["Commit<br/>the refactor alone"]
  S -->|no| R["Revert<br/>that step"]
```

If something differs, go back one step, and there's no pile of changes to search through. If the function outputs the current time or random ids, pin those first, as `ids` does in the code above, or every comparison will fail.

## What the generator didn't think of

A golden master only guards the inputs it has. You switch from `double` to `BigDecimal` and all 20,000 cases stay green, because no order has a price of `NaN`. In production you learn that `Double.parseDouble("NaN")` is fine with it and `new BigDecimal("NaN")` throws. Whenever I change a data type or the library that parses numbers, I add a few cases of my own for values at the edges. For a rename or a function extracted by the IDE, I don't bother.

Then you'll meet a `catch (Exception e)` that quietly skips a broken line item and carries on. It looks like a bug, and it probably is. But fix it in this PR and the PR is no longer a refactor. Leave it, write it down, and fix it in the next commit: throw a business exception that extends `RuntimeException`, with its `cause`, so Spring rolls back the whole order. If that commit causes trouble, you can revert just that one and keep the cleanup.

## Lock other people's SDKs in one package

Code you didn't write changes its behavior too, and nobody sends you a PR to review. Upgrade an SMS SDK by one version and an error code may mean something else.

So the SDK's types, error codes and exceptions should live in one adapter only. The rest of the code calls your own interface, such as `SmsSender`. To be sure of it, add an ArchUnit rule, or just a `grep` in CI, that stops anyone importing the vendor's package elsewhere. Standard libraries like `java.time` don't need wrapping.

Next to the adapter, keep a few tests that call the SDK directly and record what you rely on: which codes are temporary, which ones make retrying pointless. These are called learning tests. They don't check your code at all, but rerun them on every upgrade and you find out what the vendor changed. Exercise 2 is what happens without them.

## Exercises

### Exercise 1: Review an AI-written golden master

The AI's PR says: "Golden master, 20,000 cases, green, the refactor is safe". What does this test fail to guard? Prove it, then fix it.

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
It only compares the 8,495 successful cases and skips the 11,505 failing ones (over 57%). So it guards one direction only: if the new code wrongly rejects a valid order the test fails, but if it wrongly accepts an order that should be rejected the test stays green.

To prove it, plant a bug: make the new parser treat an unknown payment method as `COD`. The old code returns `ERROR:...`, the `if` skips the case, and the test stays green while 2,179 bad orders now go through.

Fix: compare every element, compare the saved data too, and print the number of cases per kind of result. "Error cases don't affect revenue" is wrong as well, since accepting an order above the COD limit or with a `NaN` price is exactly how you lose money.
::::

### Exercise 2: Read an incident after an SDK upgrade

After an SMS SDK upgrade, the share of OTPs delivered drops from 99.2% to 71%, with no 5xx alerts. The log repeats `SmsResult.Rejected: rate limited (code 4290)`. The adapter treats `vendorCode / 1000 == 4` as `Rejected`, meaning our fault, don't retry. What is happening, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution 2]
The new version uses `4290` for rate limiting, which is temporary. The adapter files every `4xxx` under "retrying is pointless" and returns `Rejected`. That is an ordinary result, no exception is thrown, so no alert goes off.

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
