---
title: "What is code review for, and how do you prepare a PR before asking for review?"
level: junior
access: free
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
---

## Short answer

Code review is not just for catching bugs: it **keeps the codebase consistent**, **spreads knowledge** and is where the team **agrees on standards**. Before sending a PR, I **review my own diff**, keep the PR **small with one purpose**, write a description of "why, how it was tested, what the risks are", and get CI green.

```mermaid
flowchart TD
  D["Read diff like a reviewer"] --> O["One PR, one purpose"]
  O --> S["About 100–400 lines"]
  S --> W["Describe: why, tests, risks"]
  W --> C["Green CI, then ask"]
```

**3 points to say:**

1. Review is for **quality**, **knowledge sharing** (lower bus factor) and **agreeing on standards**.
2. Self-review first, **one PR one purpose**, **100–400 lines**; keep refactoring separate from behavior changes.
3. Describe **why, how it was tested, what the risks are**; **label comments** so the author knows which ones block merging.

## 1. What is code review for?

- **Quality and consistency**: a codebase that's easy to read and maintain.
- **Knowledge sharing**: lowers the "bus factor" (the risk that one person leaving means nobody understands a module).
- **Agreeing on standards**: argue once in review, then write it down as a convention.
- **Two-way learning**: a junior reviewing a senior's code is valuable too.

## 2. Checklist before sending a PR

- Read the diff in the review UI as a reviewer would; remove debug logs and dead code.
- **One PR, one purpose**; keep refactors separate from behaviour changes.
- **About 100–400 lines**. Split big PRs into vertical slices or merge in parts behind a feature flag.
- Description: context (ticket), why this approach, how it was tested, where to look closely, deploy risks (migrations, config).
- Tests and CI green before asking anyone.

## 3. How do you label comments?

- **TODO / must fix**: correctness, security, standard violations; blocks the merge.
- **NIT**: small detail, not blocking.
- **OPTIONAL**: a suggestion; the author decides.
- **FYI**: information, no action needed.

## 4. Sample PR description

> "This PR adds retries to the payment call. I chose client-side retries over consumer-side because… Tested with WireMock across 3 timeout scenarios. Please look closely at the idempotency key in `PaymentClient`."

## Follow-up questions

- **How many lines is right for a PR?** Give a number with the reason (the reviewer's cognitive load), not just "smaller is better".
- **A big PR that can't be split?** Split by vertical slice, or merge gradually behind a feature flag.
- **What is a pull request?** A proposal to bring one branch into another, plus a place to review, comment and run CI. Branch protection on `main` (required review, green CI, no force pushes) makes the PR **the only door** code can come through.
- **Trap:** "Review is for the better engineer to approve code." The main goal is shared understanding and a maintainable codebase.

::::deep[Why a few hundred lines]
Studies of code review show defect detection drops clearly once a PR goes beyond a few hundred lines, or once a single review session runs past 60 minutes. Reviewers start skimming instead of reading. So splitting PRs helps review quality, not just speed.
::::
