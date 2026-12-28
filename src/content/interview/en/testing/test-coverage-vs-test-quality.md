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

Coverage tells you which lines ran, not whether anyone checked the result. Review the bugs that escaped to see which kind of test was missing, then use mutation testing (PIT) to find missing asserts.

```mermaid
flowchart TD
  B["Escaped bug"] --> Q["Logic or wiring?"]
  Q -->|"logic"| U["Add unit test case"]
  Q -->|"wiring"| I["Integration test<br/>real DB, HTTP"]
  U --> P["Mutation testing PIT<br/>read surviving mutants"]
```

**3 points to say:**

1. Coverage measures lines run, not asserts.
2. Escaped bugs: a missing case or a missing integration test?
3. Mutation testing reveals missing asserts.

## 1. Sorting the bugs that reached production

Open the bug list for the last few months and ask of each one: which test should have failed? The answers usually fall into three groups:

- Wiring bugs: a query wrong on real PostgreSQL, wrong JSON, wrong security rules, while the unit tests mocked all of it.
- Edge values: null, empty lists, money rounding, time zones.
- Misread requirements: the test asserts what the code does, and the business needed something else.

Add tests for the biggest group first.

## 2. PIT changes the code to find missing asserts

PIT produces copies of the code with one change each, called mutants, and runs the tests against every copy. If a test fails, the mutant is killed. If everything stays green, the mutant survives and that spot is unchecked.

```java
if (total > 1_000_000) discount = 0.05;  // PIT changes > to >=
// surviving mutant: nothing tests exactly 1,000,000
```

PIT reruns tests many times, so it is slow. Limit it to core packages such as pricing and payments, or to the code changed in a PR.

## 3. Goals to replace the 85% coverage figure

The first is that every bug fix comes with a test that reproduces the bug, written before the fix. For important logic, track the mutation score and don't let it drop. Every call out to a DB, HTTP service or broker needs at least one integration test.

## Follow-up questions

- **Is branch coverage better?** It is more useful than line coverage because it shows branches that never ran, but it still doesn't measure asserts.
- **Should there be a hard coverage gate?** A hard gate makes teams write tests to hit the number; alert on a sharp drop instead.
- **Trap:** Don't offer high coverage as proof of safety. A test that calls a method and asserts nothing can still reach 100%.
