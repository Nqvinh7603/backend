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

Let machines run every check, ask for renames to be split from logic changes, then read money, permissions, personal data and migrations line by line.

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

## 1. Split renames from logic changes

The agent renames `getUser` to `findUser` across the repo, and in the same PR changes the free-shipping condition from `>=` to `>`. Now an order of exactly 500,000 dong, right at the free-shipping mark, pays for shipping. Read top to bottom and your eyes are tired by the time you reach that line.

So the first step is to send the PR back and ask for two: one that only renames, one that changes logic. The compiler and the tests check most of a rename, so you can skim that one.

## 2. CI checks first, people read by risk

Before you open the diff, CI should have finished:

- compile, tests, linter
- ArchUnit
- secret and dependency scans
- migration lint

Sort the rest by how much damage a mistake does. Money, permissions, personal data, migrations and concurrent code get read line by line, and a human signs off. Ordinary business logic gets a careful read and a trial run. Formatting and docs get a skim.

## 3. Require tests of the old behaviour before refactoring

The agent wrote `>` and then wrote tests from that code, so the tests confirm the mistake. Ask for tests of the old behaviour before the refactor: a 500,000 dong order ships free, green on the old code. For important areas, add mutation testing (PIT), which alters the code and checks whether a test fails.

## Follow-up questions

- **Can AI review PRs?** For a first pass, yes. High-risk areas still need a human to sign off.
- **Why are AI-written PRs hard to review?** They are big, mix kinds of change, and the code is tidy, so the wrong parts look right too.
- **Trap:** Merging because every test is green. If one agent wrote both tests and code, green only tells you they agree with each other.
