---
title: "How do you keep code review from becoming a bottleneck or a fight about formatting?"
level: senior
access: pro
order: 340
subtopic: code-review
tier: extended
tags: [code-review, ci, team-process]
posts: [code-review-hieu-qua]
related: [code-review-purpose-pr-preparation, code-review-what-to-look-for]
quiz:
  question: "The team keeps arguing about formatting and brace placement in code review. What is the best way to handle it?"
  options:
    - "Have a senior settle each formatting comment to end the debate"
    - "Require every comment to be fixed before merge"
    - "Put formatting in CI; taste-only comments are NITs that do not block merge"
    - "Skip code review for every PR under 100 lines"
  answer: 2
  why: "What a machine can check belongs in CI (Spotless), and pure taste is a NIT that does not block merge. Requiring every comment fixed or having someone arbitrate each one only slows review further."
  wrong:
    - "The senior becomes a new bottleneck, and every PR re-argues something a machine can decide."
    - "If taste comments also block merge, review gets slower and arguments about formatting get worse."
    - "Small PRs can still carry bugs or security holes. Skipping review does not settle formatting and removes a check."
---

## Short answer

Keep PRs small, set a review-time target and measure it, and let CI check everything a machine can check. Taste comments are tagged NIT and don't block the merge.

```mermaid
flowchart TD
  P["PRs wait 2–3 days"] --> M["Measure time to first review"]
  M --> C["Format, lint, ArchUnit in CI"]
  C --> O["CODEOWNERS, PRs under 400 lines"]
  O --> R["First review under 1 day"]
```

**3 points to say:**

1. Formatting and lint run in CI.
2. Measure the wait for the first review.
3. On a NIT, the author decides.

## 1. Move formatting and architecture rules into CI

A PR that fixes shipping fees has 14 comments, and 11 of them are about braces and import order. The other three are about the fee formula, and they are easy to miss in that crowd.

Run Spotless or Prettier plus a linter in CI. Bad formatting turns the build red, so reviewers no longer have to mention it. A rule such as "controllers don't call repositories" can be a test too, written with ArchUnit.

## 2. Cut the time from opening a PR to the first review

When a PR waits two or three days, its author has moved on and has to reread everything on return. Measure that wait first, then set a target, for example under one working day. These help you reach it:

- Keep PRs under about 400 lines so they can be read in one sitting.
- Use CODEOWNERS to assign reviewers automatically, rotating so they don't all land on one senior.
- Have each person reserve a fixed slot in the day for reviews.

## 3. Separate blocking comments from NITs

Bugs, security holes and wrong business logic must be fixed before merging. For variable names or style preferences, start the comment with `NIT:` and the author may take it or leave it. When you don't follow something, ask "why this approach?".

## Follow-up questions

- **What if two people keep arguing over one comment?** After two rounds, talk for 5 minutes, then record the outcome as a team convention.
- **An urgent PR during an incident?** Allow the merge with one approval and complete the review afterwards.
- **Trap:** Requiring NITs to be fixed before merging. PRs wait longer, and people start bundling work into big PRs so they have to open fewer of them.
