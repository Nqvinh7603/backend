---
title: "What is code review for, and how do you prepare a PR before asking for review?"
level: junior
access: free
order: 10
tags: [code-review, pull-request]
posts: [code-review-hieu-qua]
related: [code-review-what-to-look-for, code-review-bottleneck-automation]
---

## Short answer

Code review isn't just bug hunting: it keeps the codebase consistent and maintainable, spreads knowledge so no one is the only person who understands a module, and is where the team aligns on standards. Before sending a PR I review my own diff, keep it small (a few hundred lines at most, one purpose), write a description covering why, how it was tested and the risks, and make sure CI is green.

## Deep dive

### Pre-PR checklist
- Read your own diff in the review UI as if you were the reviewer; remove debug logs and dead code.
- One PR, one purpose. Keep refactors separate from behaviour changes.
- Size: roughly 100–400 lines. Review studies show defect detection drops sharply once a PR exceeds a few hundred lines or a review session runs past 60 minutes. For big changes, split into vertical slices or merge behind a feature flag.
- Description: context (ticket), why this approach, how you tested it, what reviewers should focus on, deploy risks (migrations, config).
- Tests and CI green before you ask anyone.

### Comment labels
Agreed labels tell the author what blocks the merge:
- **TODO / must fix**: correctness, security, violation of agreed standards; blocks merge.
- **NIT**: small detail, non-blocking.
- **OPTIONAL**: suggestion; author decides.
- **FYI**: information only, no action needed.

### Sample phrasing
"This PR adds retries to the payment call. I put the retry in the client rather than the consumer because… Tested with WireMock across 3 timeout scenarios. Please look closely at the idempotency key handling in `PaymentClient`."

## Tips & follow-ups

- Follow-up: "How big should a PR be?" → give a number and the reason (reviewer cognitive load), not just "as small as possible".
- Senior signal: treat review as two-way learning; juniors reviewing senior code adds value too.
- **Common misconception:** review is for someone better to "approve" your code. Its main goal is shared understanding and a maintainable codebase.
