---
title: "The team has 85% coverage but bugs still slip through. How do you assess the test suite?"
level: senior
access: pro
order: 140
subtopic: unit-tests
tags: [coverage, mutation-testing, test-quality]
posts: [unit-test-junit-5-va-mockito]
related: [test-pyramid-what-to-unit-test, mock-stub-spy-mockito]
quiz:
  question: "A test calls `calculateDiscount(order)` through every branch but has no assertions. What do coverage and mutation testing report?"
  options:
    - "Both are low because the test has no assertions at all"
    - "Low coverage but, oddly, a high mutation score"
    - "High coverage, but mutants survive: low mutation score"
    - "Both are high because every line and branch was executed"
  answer: 2
  why: "Coverage only counts executed lines, so it stays high. Mutation testing changes the code and checks whether a test fails; with no assertions, no mutant is killed."
---

## Short answer

**Coverage** only tells you which lines **were executed**, not which behavior **was checked**. Start from **the bugs that escaped**, then measure with **mutation testing** (PIT) to see which assertions are missing.

```mermaid
flowchart TD
  B["Escaped bug"] --> Q["Logic or wiring?"]
  Q -->|"logic"| U["Add unit test case"]
  Q -->|"wiring"| I["Integration test<br/>real DB, HTTP"]
  U --> P["Mutation testing PIT<br/>read surviving mutants"]
```

**3 points to say:**

1. **Coverage** measures executed lines, **not assertions**: 85% can still let bugs through.
2. Learn from **escaped bugs**: a missing case in a unit test, or a missing **integration test** with a real DB/HTTP.
3. **Mutation testing** finds missing assertions; change the goals to **bug-reproducing tests**, **mutation score**, integration tests for adapters.

## 1. How do you analyze escaped bugs?

Tabulate the last 10–20 bugs: the layer at fault, the kind of bug, which test should have caught it. Typical findings:

- **Integration bugs**: a query wrong on real PostgreSQL, JSON serialization, security config, timeouts, while unit tests mock all of it.
- **Edge cases**: nulls, empty lists, timezones, money rounding, concurrency.
- **Misunderstood requirements**: tests confirm what the code does, not what the business needs.

## 2. What signs of weak tests show in the code?

- No assertions, or only `assertNotNull`.
- **"Mirror" tests**: stub returns X, then assert the result is X.
- Happy path only; long-`@Disabled` tests; flaky tests retried until green.
- All `verify` against the implementation: small refactors break dozens of tests.

## 3. How does mutation testing work?

PIT **changes the code** and runs the tests; a **surviving** mutant means no test noticed.

```java
if (total > 1_000_000) discount = 0.05;   // PIT flips it to >=, or deletes the assignment
// a surviving mutant → no test covers exactly 1,000,000
```

It's slow, so run it on a few core packages (pricing, payment) or only on code changed in the PR.

## 4. What should the goals become?

- Every bug fix comes with **a reproducing test first**.
- Important business logic keeps a stable **mutation score**.
- **Integration tests for each outbound adapter** (DB, HTTP, message broker).
- Track **escaped-bug rate** and **flaky-test rate**.

## Follow-up questions

- **Is branch coverage better?** More useful than line coverage, but it still doesn't measure assertion quality.
- **A hard coverage gate?** It tends to make teams write tests to hit the number; use it only as an alert on sudden drops.
- **Is PIT slow?** Yes; limit it by package or to changed code (`scmMutationCoverage`).
- **Trap:** "High coverage means safety." A test that calls a method without asserting still gives that method 100% coverage.
