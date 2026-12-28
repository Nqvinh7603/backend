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

A bug moves from New through Assigned, Fixed and Retest to Closed, or Reopened if it still fails. Severity is the technical damage, assessed by the tester. Priority is how soon to fix it, decided by the PO.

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

## 1. Bug states from New to Closed

A tester clicks Pay, gets a 500 error and files a bug as New. The team lead gives it to a developer, so it becomes Assigned. The developer fixes it, puts the new build on the test environment and moves it to Fixed.

The tester repeats the original steps (Retest), then sets it to Closed if they work, or Reopened if they don't, and it goes back to the developer. Developers don't close their own bugs, since working on their machine doesn't prove it works on the test environment.

## 2. Examples where severity and priority differ

A logo in the wrong color breaks no feature, so severity is low. But the client launch is this afternoon, so priority is high.

Now take a report screen someone opens once a year, which crashes on click: high severity, possibly low priority. A failing payment is high on both. A typo on the help page is low on both.

## 3. The Deferred, Duplicate and Cannot reproduce bug states

A bug pushed to a later release becomes Deferred, with the reason written down. One that already exists is a Duplicate and links to the original. If the developer can't make it happen it's Cannot reproduce, and the tester needs to add steps, data and logs.

## Follow-up questions

- **What if the developer says "not a bug"?** Open the spec and compare. If the spec doesn't say, ask the PO and record the answer in the bug.
- **What does a bug reopened many times tell you?** Usually a rushed fix, no test that reproduces it, or a report with unclear steps.
- **Trap:** Order the work by severity and the team is busy with a report hardly anyone opens while the client looks at the wrong logo.
