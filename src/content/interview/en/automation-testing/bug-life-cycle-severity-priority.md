---
title: "What states does a bug go through in its life cycle? How do severity and priority differ?"
level: junior
access: free
order: 140
subtopic: manual-basics
tags: [bug-life-cycle, severity, priority, manual-testing]
posts: [lo-trinh-automation-test-java]
related: [writing-good-bug-report, smoke-sanity-regression-testing]
quiz:
  question: "The company logo on the home page has the wrong color right before a client launch. Which severity and priority fit?"
  options:
    - "High severity, high priority"
    - "High severity, low priority"
    - "Low severity, high priority"
    - "Low severity, low priority"
  answer: 2
  why: "Severity measures how broken the system is: a wrong logo color breaks no feature, so it is low. Priority measures business urgency: the client meeting is close, so it is high."
  wrong:
    - "Fixing it urgently is right, but a wrong logo color breaks no function, so severity is not high."
    - "Both are reversed: nothing is broken, so severity is low, and the client launch makes the fix urgent."
    - "Low severity is right, but the client launch is about to happen, so priority must be high."
---

## Short answer

A bug goes from **New** → **Assigned** → **Fixed** → **Retest** → **Closed**, or **Reopened** if it still fails. **Severity** is the technical impact (tester assesses). **Priority** is how urgently to fix (PO decides).

```mermaid
flowchart LR
  N["New"] --> A["Assigned"] --> F["Fixed"] --> R["Retest"]
  R -->|"passes"| C["Closed"]
  R -->|"still fails"| O["Reopened"] --> A
  N -->|"not a bug, duplicate"| X["Rejected"]
```

**3 points to say:**

1. The tester closes the bug after retesting, not the dev.
2. Severity: how badly it breaks.
3. Priority: fix it sooner or later.

## 1. Four combinations

| | High priority | Low priority |
|---|---|---|
| High severity | payment fails | crash in a rarely used feature |
| Low severity | wrong logo before a demo | typo on the help page |

## 2. Other common states

- **Deferred**: moved to a later release, with a reason.
- **Duplicate**: same as an existing bug, link it.
- **Cannot reproduce**: needs more steps, data, logs.

## Follow-up questions

- **Dev says "not a bug"?** Check the spec; if it's vague, ask the PO instead of arguing on gut feeling.
- **What does a bug reopened many times say?** A rushed fix, no reproducing test, or an unclear report.
- **Trap:** assuming high severity is always fixed first. Fix order follows priority, set by the business.
