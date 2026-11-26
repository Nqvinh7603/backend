---
title: "How do you safely refactor legacy code with no tests, and when should you not refactor?"
level: senior
access: pro
order: 270
tags: [refactoring, legacy-code, testing]
posts: [clean-code-loi-boundary-va-refactor, design-pattern-qua-refactor, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [code-complexity-and-dry, strategy-pattern-spring, clean-code-naming-and-functions]
---

## Short answer

First lock down current behavior with characterization tests (record real outputs over many inputs, including "wrong" cases the system relies on), then refactor in small steps with tests green after each, across many small PRs, never mixing refactoring and business changes in the same commit. Don't refactor when the code is about to be retired, nobody needs to change it, or the risk outweighs the benefit.

## Deep dive

### Steps for a 300-line `if/else` method
1. **Find a seam** to get tests in: pull dependencies (time, DB, HTTP) out into parameters or interfaces.
2. **Characterization/golden master tests**: run on anonymized real data, store outputs, compare exactly. For money, compare to the last unit.
3. **Mechanical, IDE-assisted refactors**: extract method, rename, group branches by type.
4. **Move one branch at a time** into a strategy/class, one PR per branch.
5. **Shadow/parallel run** when risk is high: run old and new, return the old result, log differences; roll out gradually behind a feature flag.
6. Delete the old code once differences stay at zero long enough.

### A refactor shifts totals by 1 unit on 338 of 20,000 orders
That's a **behavior change**, not a detail: revert that step. The usual cause is moving when rounding happens (per line vs on the total) or a `double` sneaking in. When and how to round is a business rule: ask accounting/the owner, write it down as a spec with tests; if they decide to change it, do it as a separate change with communication and a reconciliation plan for old orders.

### Tests can block refactoring too
Unit tests that mock every collaborator verify *how* things are called (`verify(repo).save(...)`) rather than outcomes, so they break on every internal restructuring even when behavior is unchanged. Prefer behavior tests through the public API, with fakes/Testcontainers for the DB.

### When not to refactor
Stable code nobody touches; a module about to be replaced; right before a major release; no way to verify behavior. Follow the "boy scout rule": improve what you're already touching, don't launch a separate overhaul without a business reason.

## Tips & follow-ups

- Bringing clean code to a team with an old codebase: agree on a few rules, automate with formatters/Sonar applied to new code only (a quality gate on "new code"), refactor by hotspot.
- Cite "Working Effectively with Legacy Code" (Feathers): legacy code is code without tests.
- Senior angle: measure with incidents/rollbacks and lead time, not "Sonar score".
- **Common misconception:** "Do one big refactor and be done." Big-bang rewrites are where projects die; go step by step and stay deployable.
