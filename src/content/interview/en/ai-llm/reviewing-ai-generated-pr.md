---
title: "An agent opens a 1,400-line PR with every test green: how do you review it?"
level: senior
access: pro
order: 730
subtopic: ai-written-code
tags: [code-review, ai-generated-code, pull-request]
posts: [duyet-code-ai-viet, code-review-hieu-qua]
related: [ai-written-tests-mutation-testing, ai-refactor-lost-transaction, code-review-what-to-look-for]
quiz:
  question: "An agent opens a 1,400-line PR, all tests green, mixing renames with logic changes. What is a sensible review?"
  options:
    - "Read carefully from the first line to the last, since AI can err anywhere"
    - "Merge right away since tests are green, and fix bugs later"
    - "Let machines run every check, split the PR, read high-risk areas closely"
    - "Have another agent review it and sign off instead of a human"
  answer: 2
  why: "Machines run the checks first (tests, ArchUnit, secret scan, migration lint), a PR mixing renames and logic gets split, then a human reads money, permission, PII and migration code line by line. AI can do a first pass, but a human signs off on high-risk areas."
---

## Short answer

**Don't read from line 1 to line 1,400.** Let **machines run every check gate** first, then **triage by risk**: money, permissions, PII, migrations and concurrency get read line by line, the rest gets skimmed.

```mermaid
flowchart TD
  A["1,400-line PR"] --> B["Machines run check gates"]
  B --> C["Split: rename, tests, logic"]
  C --> D["Triage by risk"]
  D -->|"money, auth, PII"| E["Read every line"]
  D -->|"renames, formatting"| F["Skim"]
```

**3 points to say:**

1. Machines first: **compile, tests, ArchUnit, linters, dependency and secret scans, migration lint**.
2. A PR mixing **renames with logic changes** gets **split**; demand **spec tests of the old behavior** merged before the refactor.
3. Tests from the same agent tend to confirm what it believes: use **mutation testing (PIT)**; AI does the first pass, **a human signs off** on high-risk areas.

## 1. Why are AI-written PRs hard to review?

- The code **looks right**: clean syntax, nice names, a confident description.
- Tests written by **the same agent** tend to re-check what it believes: green doesn't mean bugs get caught.
- Bugs usually hide **where the diff doesn't show**: business invariants, missing authorisation, migrations incompatible with the running version, transactions lost when methods are split.

## 2. The review process?

1. **A templated PR description**: source, behaviour change or not, risk areas, migration and rollback, how it was verified.
2. **Split the PR**: (a) IDE renames, (b) characterization tests, merged first, (c) logic changes.
3. **Mutation testing (PIT)** for critical packages: surviving mutants are untested behaviour.
4. **AI review as a first pass** to summarise and catch common bugs; **a human signs off** on high-risk areas.

## 3. How do you triage risk?

| Area | Review approach |
|---|---|
| Money, permissions, PII, migrations, concurrency | Read every line |
| Ordinary business logic | Read against the characterization tests |
| Renames, formatting, imports | Skim; machines already checked |

## Follow-up questions

- **Is review by another AI enough?** Useful as a first pass, but it tends to miss the same kinds of bugs and isn't accountable.
- **Reducing repeat mistakes?** Turn conventions into tests (ArchUnit) so the agent reads the failure and fixes it.
- **Trap:** "212 green tests mean behaviour didn't change." The tests may just reassert the new code.

::::deep[Why characterization tests must merge before the refactor]
A characterization test records the **current** behaviour of the old code, odd corners included. Merging it first, against the old code, proves the test matches what's running. The refactoring PR can then go green only if it preserves that behaviour. If tests and refactor ship in one PR written by the same agent, nothing guarantees the tests describe the old behaviour rather than the new one.
::::
