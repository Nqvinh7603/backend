---
title: "An agent opens a 1,400-line PR with every test green: how do you review it?"
level: senior
access: pro_only
order: 740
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
  wrong:
    - "Spreading attention evenly over 1,400 lines leaves you tired at the risky parts; machines check renames faster and better."
    - "Green tests only prove what the tests check. A bug in money, permissions or a migration is costly to fix after release."
    - "An AI can do the first pass, but a human must still sign off on money, permissions, PII and migrations."
---

## Short answer

**Don't read from line 1 to line 1,400.** Let **machines run every gate** first, then **triage by risk**: money, permissions, personal data and migrations get read line by line.

```mermaid
flowchart TD
  A["1,400-line PR"] --> B["Machines run check gates"]
  B --> C["Split: rename, tests, logic"]
  C --> D["Triage by risk"]
  D -->|"money, auth, PII"| E["Read every line"]
  D -->|"renames, formatting"| F["Skim"]
```

**3 points to say:**

1. Split PRs mixing renames with logic changes.
2. Require tests of the old behaviour before refactoring.
3. A human signs off on high-risk areas.

## 1. What's the review process?

Like checking goods into a warehouse: a barcode scanner counts everything first, and people only open the high-value boxes.

- Machines run: compile, tests, ArchUnit, linters, secret and dependency scans, migration lint.
- A PR mixing renames and logic changes: ask for two PRs.
- People read risky areas closely and skim the rest.

## 2. How do you triage risk?

| Level | Areas | How to review |
|---|---|---|
| High | money, permissions, personal data, migrations, concurrency | line by line |
| Medium | ordinary business logic | read carefully, run it |
| Low | renames, formatting, docs | skim |

## 3. Can you trust tests the agent wrote?

Tests the same agent writes after the code tend to check exactly what it believes, bugs included. Use mutation testing (PIT) to see whether tests really catch behaviour changes.

## Follow-up questions

- **Can AI review PRs?** For a first pass, but a human signs off on high-risk areas.
- **Why are AI-written PRs hard to review?** They're big, mix kinds of change, and read confidently, so bugs look right.
- **Trap:** "All tests are green, so it can merge." Tests the same agent wrote may confirm its own bugs.
