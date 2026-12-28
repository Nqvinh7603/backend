---
title: "What is code review for, and how do you prepare a PR before asking for review?"
level: junior
access: pro
order: 310
subtopic: code-review
tags: [code-review, pull-request]
posts: [code-review-hieu-qua]
related: [code-review-what-to-look-for, code-review-bottleneck-automation]
quiz:
  question: "You have a new feature plus a module-wide rename refactor, 1,500 lines in total. What should you do before sending it for review?"
  options:
    - "Send one PR so the reviewer sees the full context"
    - "Send it now; the reviewer will split it up while reading"
    - "Add a few other small fixes to avoid opening many PRs"
    - "Self-review, and split the refactor from behavior changes into small PRs"
  answer: 3
  why: "One PR, one purpose, about 100–400 lines, with refactors separate from behavior changes, is what reviewers can read carefully. A mixed 1,500-line PR usually gets rubber-stamped."
  wrong:
    - "The context is complete, but nobody reads 1,500 lines closely, and rename lines bury the behavior changes."
    - "Splitting is the author's job. The reviewer cannot tell mechanical renames from behavior changes."
    - "Adding more makes the PR bigger with more purposes, harder to review and to revert part by part."
---

## Short answer

Review catches bugs, keeps code consistent and gets more people to understand it. Before sending, read your own diff, keep the PR small and write a clear description.

```mermaid
flowchart TD
  D["Read diff like a reviewer"] --> O["One PR, one purpose"]
  O --> S["About 100–400 lines"]
  S --> W["Describe: why, tests, risks"]
  W --> C["Green CI, then ask"]
```

**3 points to say:**

1. Review also spreads knowledge.
2. One PR, one purpose.
3. Self-review before asking.

## 1. Code review catches bugs and spreads knowledge

The diff has a line `if (amount < 0)` and the reviewer asks "what if the amount is 0?". An edge case is caught before the merge. The reviewer also had to understand the transfer code to ask, so the team now has two people who can fix it.

Beyond logic, a reviewer looks at security and at whether the code follows the team's shared standard. Leave spacing and import order to a tool.

## 2. Read your own diff and write the PR description

Open the PR as a draft and read it in the review UI as if someone else had written it. Forgotten debug logs tend to show up here. Then write the description:

- Why the change is needed.
- How it was tested.
- Risks, and screenshots if there is UI.

Ask once CI is green. If a reviewer finishes reading and CI is red, the code changes again and they have to reread it.

## 3. Split a large PR into smaller ones

When a new feature comes with a module-wide rename, the renamed lines hide the ones that change behavior, and a PR that size usually gets rubber-stamped. Split it by purpose and aim for about 100 to 400 lines each:

1. The rename, with no behavior change. It may be long but reads fast.
2. The new classes with their tests.
3. The wiring into the main flow, behind a feature flag.

## Follow-up questions

- **You disagree with a comment?** Reply with reasons and data; if unsure, ask a third person.
- **Small PRs for a big feature?** Use a feature flag to merge piece by piece without turning it on for users.
- **Trap:** Send one huge PR "for full context" and the reviewer skims it and clicks approve. Put the context in the description.
