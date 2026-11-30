---
title: "An agent opens a 1,400-line PR with every test green: how do you review it?"
level: senior
access: pro
order: 730
subtopic: ai-written-code
tags: [code-review, ai-generated-code, pull-request]
posts: [duyet-code-ai-viet, code-review-hieu-qua]
related: [ai-written-tests-mutation-testing, ai-refactor-lost-transaction, code-review-what-to-look-for]
---

## Short answer

**Don't read from line 1 to line 1,400.** First let **the machines run every gate** (compile, tests, ArchUnit, linters, dependency and secret scans, migration lint). Then **triage by risk**: files touching **money, permissions, personal data, migrations, concurrency** get read line by line; the rest gets skimmed. A PR mixing **mechanical renames with logic changes** must be **split**, and **characterization tests of the old behaviour** must come before the refactor.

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

## Summary

- Machines first: compile, tests, ArchUnit, lint, secret scans.
- Read high-risk areas closely, skim the rest.
- Split PRs: renames / characterization tests / logic.
- Mutation testing for AI-written tests; humans sign off on risky areas.

## Follow-up questions

- **Is review by another AI enough?** Useful as a first pass, but it tends to miss the same kinds of bugs and isn't accountable.
- **Reducing repeat mistakes?** Turn conventions into tests (ArchUnit) so the agent reads the failure and fixes it.
- **Trap:** "212 green tests mean behaviour didn't change." The tests may just reassert the new code.

::::deep[Why characterization tests must merge before the refactor]
A characterization test records the **current** behaviour of the old code, odd corners included. Merging it first, against the old code, proves the test matches what's running. The refactoring PR can then go green only if it preserves that behaviour. If tests and refactor ship in one PR written by the same agent, nothing guarantees the tests describe the old behaviour rather than the new one.
::::
