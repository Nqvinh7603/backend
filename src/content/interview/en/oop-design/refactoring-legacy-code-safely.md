---
title: "How do you safely refactor legacy code with no tests, and when should you not refactor?"
level: senior
access: pro
order: 640
subtopic: clean-code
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
---

## Short answer

**Lock in current behavior first** with **characterization tests**, then **refactor in small steps**, tests green after each one, across **many small PRs**. **Never mix refactoring with business changes** in the same commit.

```mermaid
flowchart TD
  A["Characterization tests<br/>lock current behavior"] --> B["Refactor one small step"]
  B --> C["Tests still green?"]
  C -->|"Yes"| D["Small PR, merge"]
  C -->|"No, results differ"| E["Revert, ask the owner"]
  D --> B
```

**3 points to say:**

1. **Lock behavior** with characterization tests: record real output for many inputs, including the "wrong" cases the system relies on.
2. **Small steps, small PRs**, refactoring kept apart from business changes; for high risk use **shadow runs + feature flags**.
3. A different result, even by 1 unit, is a **behavior change**: revert and ask the owner. Don't refactor code that is **about to be dropped or that nobody needs to change**.

## 1. A 300-line `if/else` method with no tests: which steps?

1. **Find a seam** (a point where you can slip a test in): pull dependencies (time, DB, HTTP) out into parameters or interfaces.
2. **Characterization/golden master tests**: run on anonymized real data, store the output, compare byte by byte. For money logic, compare to the last unit.
3. **Mechanical, IDE-assisted refactoring**: extract method, rename, group branches by type.
4. **Move one branch at a time** into its own strategy/class, one PR per branch.
5. **Shadow/parallel runs** when the risk is high: run old and new, return the old result, log differences; roll out with a feature flag.
6. **Delete the old code** once differences stay at zero for long enough.

## 2. The refactor shifts totals by 1 unit on 338 of 20,000 orders?

That's **a behavior change**, not a detail: **revert that step**.
- **Usual causes**: rounding moved (per line vs on the total), or a `double` crept in.
- **When and how to round is a business rule**: ask accounting/the owner and write it down as a tested spec.
- **If it should change**: do it as a separate change, announced, with a plan to reconcile old orders.

## 3. Can tests block refactoring?

Yes. Unit tests that **mock every collaborator** check **how things are called** (`verify(repo).save(...)`) rather than results, so they break whenever internal structure changes even though behavior doesn't. Prefer **behavioral tests through the public API**, with fakes/Testcontainers for the DB.

## 4. When shouldn't you refactor?

- The code is **stable and nobody changes it**.
- The module is **about to be replaced**.
- **Right before a big release**.
- **There's no way to verify behavior**.

Apply the **boy scout rule**: improve what you're touching, and don't start a separate overhaul without a business reason.

## Follow-up questions

- **Introducing clean code to a team with a legacy codebase?** Agree on a few rules; apply formatters/Sonar to new code only (a quality gate on "new code"); refactor hotspots.
- **How do you measure success?** Incident/rollback counts and lead time, not "Sonar score".
- **Which book to mention?** "Working Effectively with Legacy Code" (Feathers): legacy code is code without tests.
- **Trap:** "Do one big refactor and be done." Big-bang rewrites are where projects die; go step by step, always deployable.
