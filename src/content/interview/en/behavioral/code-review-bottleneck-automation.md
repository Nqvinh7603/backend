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
  question: "The team keeps arguing about formatting and brace placement in code review. How does the page say to handle it?"
  options:
    - "Have a senior settle each formatting comment to end the debate"
    - "Require every comment to be fixed before merge"
    - "Put formatting in CI; taste-only comments are NITs that do not block merge"
    - "Skip code review for every PR under 100 lines"
  answer: 2
  why: "What a machine can check belongs in CI (Spotless), and pure taste is a NIT that does not block merge. Requiring every comment fixed or having someone arbitrate each one only slows review further."
  wrong:
    - "The senior becomes a new bottleneck, and every PR re-argues something a machine can decide."
    - "If taste comments also block merge, review gets slower and formatting fights get worse."
    - "Small PRs can still carry bugs or security holes. Skipping review does not settle formatting and removes a check."
---

## Short answer

Three moves: **small PRs**, **a measured response-time target**, and **automating everything a machine can check**. Pure-taste comments are tagged **NIT** and don't block merging.

```mermaid
flowchart TD
  P["PRs wait 2–3 days"] --> M["Measure time to first review"]
  M --> C["Format, lint, ArchUnit in CI"]
  C --> O["CODEOWNERS, PRs under 400 lines"]
  O --> R["First review under 1 day"]
```

**3 points to say:**

1. Let machines handle formatting.
2. Measure review wait time.
3. Taste comments are NITs.

## 1. Why shouldn't formatting be argued in review?

Like a football match with a referee: once a machine measures offside, nobody argues it face to face. Formatters (Spotless, Prettier) and linters run in CI; bad formatting turns CI red and reviewers needn't mention it. Architecture rules ("controllers don't call repositories") become tests too (ArchUnit).

## 2. How do you cut waiting time?

- **Measure** time from opening a PR to first review; set a target, e.g. under one working day.
- **Small PRs**, under about 400 lines: quick to read, reviewed properly.
- **CODEOWNERS** auto-assigns the right people; rotate so it doesn't all land on one senior.
- Set fixed review time each day.

## 3. How do you comment without blocking?

Label your comments:
- **Blocking**: bugs, security, wrong business logic.
- **NIT**: naming, taste; the author decides.
- **Question**: "why this approach?", not an order.

## Follow-up questions

- **Two people argue a comment endlessly?** After two rounds, talk for 5 minutes; if still stuck, write it up as a team convention.
- **An urgent PR during an incident?** Allow merging with one approval, review fully afterwards.
- **Trap:** requiring every comment, NITs included, to be fixed before merging: reviews slow down and people avoid opening PRs.
