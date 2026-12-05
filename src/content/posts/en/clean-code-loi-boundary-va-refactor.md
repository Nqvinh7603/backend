---
title: "Clean code: error handling, boundaries and behaviour-preserving refactoring"
description: "Why a \"just tidying\" refactor still shifts money: hidden behaviour lives in error paths, SDK boundaries, type changes and rounding. Pin behaviour with a golden master first, wrap SDKs behind adapters, and review AI-written characterization tests and refactors."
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
```mermaid
flowchart LR
  K["Lock behavior:<br/>golden master"] --> B["Refactor<br/>one small step"]
  B --> S{"Identical<br/>output?"}
  S -->|yes| C["Commit<br/>the refactor alone"]
  S -->|no| R["Revert<br/>that step"]
```

- A refactor changes structure and keeps observable behavior; hidden behavior lives in error paths, boundaries and type changes.
- Lock behavior first with a **golden master**: 20,000 inputs from a fixed seed, and the new code must match the old exactly.
- A golden master only protects inputs its generator produces; type or library changes need dedicated probes.
- Third-party SDK types live only in the adapter; domain errors are unchecked; a `catch` leaves state consistent.
- AI writes characterization tests and mechanical refactor steps quickly; you review the input set and every difference.

**Read on if:** you're about to have an AI refactor untested legacy code, or review a "refactor only" PR.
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

## 1. The problem

An AI refactors a 95-line checkout function, the PR says "refactor only", and the old unit tests stay green. A 20,000-order golden master goes red: 338 orders are off by one dong because the discount is rounded too early. No old test checked rounding.

## 2. Key idea

Unit tests check what the author thought of. Hidden behavior lives where nobody thought. Rule: **lock behavior first, change structure second**, and each commit changes only one of the two. At a boundary, translate foreign things into your own types exactly once.

| Where behavior hides | Example | Why old tests miss it |
| --- | --- | --- |
| Error paths | `catch (Exception e)` silently drops a broken line item | tests only feed valid input |
| Boundaries | the SDK returns `4xxx` for client-side errors | the mock returns what you told it to |
| Type changes | `Double.parseDouble` accepts `NaN`, `new BigDecimal(String)` doesn't | nobody generates `NaN` input |
| Rounding | rounding each step versus once at the end | off by one dong looks right |

### 2.1 Which technique?

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Golden master | untested legacy code with comparable output | output contains times or random ids you can't pin |
| Edge-value probes | the refactor changes types or parsing libraries | only renaming or IDE function extraction |
| Adapter around an SDK | SDKs or other teams' APIs that change versions, throw odd errors | stable standard libraries like `java.time` |


## 3. In Java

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

Other languages: Go keeps golden files in `testdata/`; Node.js has Jest snapshot tests; C# has Verify.

::::deep[Error handling and boundaries]
- **Unchecked domain errors** (`InsufficientStockException extends RuntimeException`): Spring rolls back on unchecked exceptions by default, and callers don't need `throws` everywhere. Keep checked exceptions for library APIs where callers can recover on the spot.
- Never `catch (Exception e)` and swallow it. When wrapping, keep the `cause`; messages never include card numbers or tokens.
- A `catch` must leave state consistent: roll back, or change nothing until success is certain.
- **Adapter**: SDK types and exceptions live in one package; nothing else imports the vendor package (check with `grep` or ArchUnit).
- **Learning tests**: a few tests calling the SDK directly to record the behavior you rely on (which error code means what). Rerun them on every upgrade.
::::

## 4. Working with AI

**Hand to AI:** listing branches and edge values, writing a seeded input generator and characterization tests, proposing small refactor steps, writing adapters and learning tests.

**Check yourself in AI-written code:**

- [ ] Test expectations come from the **old** code's output, not the AI's reasoning or the new code.
- [ ] The input set has a fixed seed and includes error cases; print case counts per result type.
- [ ] Tests compare side effects (saved rows, sent events), not just return values.
- [ ] No `catch (Exception e)` swallowing errors; no vendor imports outside the adapter.
- [ ] The PR description lists every behavior difference; behavior changes sit in their own commit.

## 5. Exercises

### Exercise 1: Review an AI-written golden master

The AI's PR says: "Golden master, 20,000 cases, green, the refactor is safe". Find what the test doesn't protect, show how to prove it, fix it.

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
The test only compares the 8,495 successful cases; the 11,505 error cases (57%) are unprotected. It also protects only one direction: the new code wrongly rejecting a valid order fails, but wrongly **accepting** an order that should be rejected stays green.

Prove it with a mutant: make the new parser treat unknown payment methods as `COD`. The old code returns `ERROR:...`, the `if` skips it, the test stays green, and 2,179 bad orders now go through.

Fix: compare every element, compare saved data too, print case counts per result type. "Error cases don't affect revenue" is wrong: accepting an order over the COD limit or with a `NaN` price is lost money.
::::

### Exercise 2: Read an incident after an SDK upgrade

After an SMS SDK upgrade, OTP delivery drops from 99.2% to 71%, with no 5xx alerts. The log repeats `SmsResult.Rejected: rate limited (code 4290)`. The adapter treats `vendorCode / 1000 == 4` as `Rejected` (client-side, no retry). Diagnose it, say what to do in 15 minutes, fix the root cause.

::::deep[Solution 2]
- **Diagnosis:** the new version uses `4290` for rate limiting, a temporary error. The adapter files every `4xxx` under "retry is pointless" and returns `Rejected`. `Rejected` is a normal result, not an exception, so no alert fires.
- **15 minutes:** roll back to the old SDK, or hotfix: `4290` throws `SmsUnavailableException` so the layer above retries with backoff. Add an alert on the `Rejected` rate.
- **Root fix:** replace the `/ 1000` rule with an explicit error-code table, defaulting unknown codes to temporary with a warning log. Write learning tests for error-code semantics and rerun them on every SDK upgrade.
::::

## Summary

- A refactor keeps observable behavior, including error paths and rounding.
- Lock behavior with a golden master first; expectations come from the old code.
- Compare side effects too; type changes need dedicated probes.
- SDK types and error codes live only in the adapter, with learning tests.
- Behavior changes go in their own commit and are listed in the PR.

Further reading: [Readable code for people and AI](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien).

## Useful phrases for interviews

- "Before touching legacy code, I pin its current behaviour down with characterization tests."
- "This commit is behaviour-preserving, and the golden master is the evidence."
- "Swallowing that exception turns a parsing error into silently wrong data."
- "I'd keep the vendor's types behind an adapter so they never cross the boundary."
- "The rounding mode is a business rule, not an implementation detail."
- "I prefer a fake over a mock here, so the test survives refactoring."
- "Let's split this into a refactoring PR and a behaviour-change PR."
- "Clean code isn't the goal; we refactor where the code is about to change a lot."
