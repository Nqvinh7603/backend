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
    - "This test exists to lock the old behaviour; editing it to match switches off the very alarm it provides."
    - "With money, 1 unit multiplies over millions of transactions, and reconciliation may match to the exact unit."
---

## Short answer

**Lock current behaviour first** with **characterization tests**, then **refactor in small steps**, tests always green, through many small PRs. **Never mix refactoring with business changes**.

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
3. Even a 1-unit difference is a behaviour change.

## 1. A 300-line method with no tests: what are the steps?

Like renovating a house people still live in: photograph it first, fix one room at a time, finish a room before starting the next.
1. **Characterization tests**: run many real inputs, save the outputs, including "wrong" cases the system relies on.
2. Pull dependencies (time, DB, HTTP) out into parameters so you can test.
3. Mechanical refactors with the IDE: extract method, rename.
4. High risk: **run old and new side by side**, return the old result, log differences; switch over gradually with a feature flag.

## 2. A test is off by 1 unit: now what?

That's **a behaviour change**: **revert that step** and ask the owner.
- Common causes: rounding moved (per line vs total), or a `double` sneaking in.
- Rounding is a business rule; change it separately, with notice.
- Don't edit the test to match the new output: that breaks exactly what locks the behaviour.

## 3. When should you not refactor?

- Stable code nobody touches.
- A module about to be replaced.
- Right before a big release.
- No way to check the behaviour.

Improve what you are already touching (boy scout rule); don't overhaul without a business reason.

## Follow-up questions

- **Can tests block refactoring?** Yes: tests that mock everything and verify how calls are made break on structural changes even when behaviour is unchanged.
- **How do you measure success?** Incidents, rollbacks and delivery time, not Sonar scores.
- **Trap:** "Rewrite it all in one go." Big-bang rewrites are where projects die; go step by step, always deployable.
