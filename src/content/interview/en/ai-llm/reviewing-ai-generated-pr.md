---
title: "An agent opens a 1,400-line PR with every test green: how do you review it?"
level: senior
access: pro
order: 100
tags: [code-review, ai-generated-code, pull-request]
posts: [duyet-code-ai-viet, code-review-hieu-qua]
related: [ai-written-tests-mutation-testing, ai-refactor-lost-transaction, code-review-what-to-look-for]
---

## Short answer

Not from line 1 to line 1,400. First let machines run every gate (compile, tests, ArchUnit, linters, dependency and secret scans, migration linting). Then triage by risk: files touching money, permissions, personal data, migrations or concurrency get read line by line; the rest gets a skim. If the PR mixes mechanical renames with logic changes, ask for a split, and require characterization tests of the old behaviour before the refactor.

## Deep dive

### Why AI-written PRs are hard to review

- The code looks right: clean syntax, good names, a confident description.
- Tests written by the same agent tend to re-check what it believed; green doesn't mean they catch bugs.
- Bugs tend to sit where the diff doesn't show them: business invariants, missing permission checks, migrations incompatible with the running version, a transaction lost when a method was split.

### Process

1. A PR description template: source, behaviour change or not, risk areas, migration and rollback, how it was checked.
2. Split: (a) IDE renames, (b) characterization tests, merged first, (c) the logic change.
3. Mutation testing (PIT) for important packages: surviving mutants are behaviour the tests don't check.
4. An AI first pass to summarise and find common bugs; a human signs off on high-risk areas.

## Tips & follow-ups

- Follow-up: "Is having another AI review it enough?" → useful as a first pass, but it tends to miss the same kinds of bugs and isn't accountable.
- Bonus points: turn conventions into tests (ArchUnit) so the agent can read the failure and fix it.
- **Common misconception:** "212 green tests means no behaviour change."
