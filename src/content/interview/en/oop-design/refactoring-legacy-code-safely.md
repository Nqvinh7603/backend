---
title: "How do you safely refactor legacy code with no tests, and when should you not refactor?"
level: senior
access: pro_only
order: 640
subtopic: clean-code
tier: extended
tags: [refactoring, legacy-code, testing]
posts: [clean-code-loi-boundary-va-refactor, design-pattern-qua-refactor, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [code-complexity-and-dry, strategy-pattern-spring, clean-code-naming-and-functions]
quiz:
  question: "While refactoring a legacy fee function, a characterization test shows one case is off by 1 unit of currency. What do you do?"
  options:
    - "Treat it as a behavior change: revert and ask the owner"
    - "Keep the new version, since the old one may have been wrong"
    - "Update the characterization test to match the new output"
    - "Ignore it, since 1 unit is within rounding error"
  answer: 0
  why: "Any difference, even 1 unit, is a behavior change that something may depend on. Editing the test to match defeats the very thing that locks the behavior in."
  wrong:
    - "A refactor must not change results. Whether the old code was wrong is the owner's call, fixed in a separate change."
    - "This test exists to lock the old behavior; if you edit it to match, nothing warns you when behavior changes."
    - "With money, 1 unit multiplies over millions of transactions, and reconciliation may match to the exact unit."
---

## Short answer

Record the current behavior with characterization tests, then refactor in small steps with the tests always green. Business changes go in their own PR.

```mermaid
flowchart TD
  A["Characterization tests<br/>lock current behavior"] --> B["Refactor one small step"]
  B --> C["Tests still green?"]
  C -->|"Yes"| D["Small PR, merge"]
  C -->|"No, results differ"| E["Revert, ask the owner"]
  D --> B
```

**3 points to say:**

1. Record current results before changing anything.
2. Small steps, small PRs.
3. Even a 1-unit difference is a behavior change.

## 1. Steps for refactoring a 300-line method with no tests

Before touching a line, run the fee method on many real inputs and save the outputs. Those input and output pairs become the characterization tests. Keep the results that look wrong too, since another system may rely on them. If the method reads the system clock, the DB or HTTP directly, move those out into parameters so the tests give the same result on every run.

With tests in place, use the IDE's extract method and rename, one step at a time, and rerun the tests after each. For high-risk parts, run old and new code side by side, keep returning the old result, log the differences, then switch over gradually with a feature flag.

## 2. A characterization test is off by 1 unit: revert

A common cause is rounding that moved. Take three order lines of 10,005 each and a 10% fee: rounding each line gives 3 × 1,001 = 3,003, rounding the total gives 3,002.

A different result means the behavior changed, so revert the last step and ask the owner. Don't edit the test to match the new output, because that test is what holds the old behavior in place.

## 3. When should you not refactor?

Leave alone stable code nobody edits, a module about to be replaced, and everything right before a big release. If there is no way to check the behavior, it's too early to start.

## Follow-up questions

- **Can tests block refactoring?** Yes: tests that mock everything break on structural changes even when behavior is unchanged.
- **How do you measure success?** Incidents and rollbacks, not Sonar scores.
- **Trap:** Proposing to rewrite everything in one go. Nothing can be deployed the whole time and the project is easily abandoned; split the work so you can always deploy.
