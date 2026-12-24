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

Code review isn't only for catching bugs: it **keeps code consistent** and **spreads knowledge**. Before sending, **review your own diff**, keep the PR **small with one purpose**, write a clear description, and get CI green.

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

## 1. What is code review for?

Like asking a friend to read your essay before submitting: they catch typos, but more importantly they understand it and suggest better ways to write it.
- Catch logic, security and edge-case bugs.
- Keep code to the team's shared standard.
- At least two people understand each part of the code.

## 2. How do you prepare a PR?

1. **Read your diff** in the review UI as a stranger would: remove debug logs and leftovers.
2. **One PR, one purpose**, about 100–400 lines. A rename across a module goes in its own PR, before the behaviour change.
3. **Description**: why, how it was tested, risks, screenshots for UI.
4. **Green CI** before adding reviewers.

## 3. Example: a 1,500-line feature plus refactor?

Split it: PR 1 renames (no behaviour change, quick approval); PR 2 adds the new classes with tests; PR 3 wires them into the main flow behind a feature flag. A mixed 1,500-line PR usually gets a rubber-stamp review.

## Follow-up questions

- **You disagree with a comment?** Reply with reasons and data; if unsure, ask a third person.
- **Small PRs for a big feature?** Use a feature flag to merge piece by piece without turning it on for users.
- **Trap:** sending one huge PR "so the reviewer has full context". Context belongs in the description, not the size.
