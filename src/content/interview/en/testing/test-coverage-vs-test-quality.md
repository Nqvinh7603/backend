---
status: hidden
title: "The team has 85% coverage but bugs still slip through. How do you assess the test suite?"
level: senior
access: pro
order: 170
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
  wrong:
    - "Coverage does not need assertions: any executed line counts, so coverage stays high."
    - "It is the reverse: every branch ran, so coverage is high, and with no assertions no mutant gets killed."
    - "Running a line is not checking its result. Mutants change the code and no test fails, so the mutation score is low."
---

## Short answer

**Coverage** only tells you which lines **ran**, not whether the result **was checked**. Start from **the bugs that actually escaped**, then use **mutation testing** (PIT) to find missing asserts.

```mermaid
flowchart TD
  B["Escaped bug"] --> Q["Logic or wiring?"]
  Q -->|"logic"| U["Add unit test case"]
  Q -->|"wiring"| I["Integration test<br/>real DB, HTTP"]
  U --> P["Mutation testing PIT<br/>read surviving mutants"]
```




**3 points to say:**

1. Coverage measures lines run, not asserts.
2. Learn from escaped bugs: a missing case or a missing integration test.
3. Mutation testing reveals missing asserts.

## 1. How do you analyze escaped bugs?

Like a doctor reviewing missed diagnoses: which cases slipped through, and why the check missed them.

- **Wiring bugs**: a query wrong on real PostgreSQL, JSON, security, while unit tests mocked everything.
- **Edge cases**: null, empty lists, money rounding, time zones.
- **Misread requirements**: the test checks what the code does, not what the business needs.

## 2. How does mutation testing work?

PIT **changes the code on purpose** and runs the tests. If no test fails, the mutant "survives": an assert is missing.

```java
if (total > 1_000_000) discount = 0.05;  // PIT changes > to >=
// surviving mutant → nothing tests exactly 1,000,000
```

It is slow, so run it on core packages (pricing, payments) or only on code changed in the PR.

## 3. What should the goals become?

- Every bug fix comes with a **test that reproduces it**, written first.
- Important logic keeps a stable **mutation score**.
- Every outbound call (DB, HTTP, broker) has an **integration test**.

## Follow-up questions

- **Is branch coverage better?** More useful than line coverage, but it still doesn't measure asserts.
- **A hard coverage gate?** Teams write tests to hit the number; only alert on a sharp drop.
- **Trap:** "High coverage means safe." A test that calls a method without asserting still gives it 100% coverage.
