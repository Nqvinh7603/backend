---
title: "What are the Scrum events, and what goes into your team's Definition of Done?"
level: junior
access: pro
order: 510
subtopic: estimation
tier: extended
tags: [scrum, agile, definition-of-done, sprint]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, ci-required-checks-block-merge, code-review-purpose-pr-preparation]
quiz:
  question: "A story is coded and the demo runs on a dev machine, but it has no tests and no review. Under most teams' Definition of Done, the story is:"
  options:
    - "Done, because the PO saw the demo"
    - "Not done, because it misses shared criteria like tests and review"
    - "80% done, worth 80% of its story points"
    - "Done, with tests added next sprint"
  answer: 1
  why: "The Definition of Done is a shared quality bar for all work: without tests and review it isn't done, and there is no \"almost done\". Pushing tests to next sprint is hidden debt that velocity doesn't show."
  wrong:
    - "A demo on a dev machine does not meet the shared criteria. The PO seeing it does not replace tests and review."
    - "Scrum has no partial done: a story meets the Definition of Done or it does not, and earns no points until then."
    - "Pushing tests to the next sprint is hidden debt: this sprint's velocity is inflated and the tests often never get written."
---

## Short answer

Scrum has 5 events, all inside a **Sprint** (one month at most, usually 2 weeks). The **Definition of Done** is a list of criteria **shared by all work**: miss one and it isn't done.

| Event | Purpose |
|---|---|
| Sprint Planning | pick the work and the sprint goal |
| Daily Scrum (15 min) | check progress, unblock |
| Sprint Review | demo to stakeholders, gather feedback |
| Retrospective | the team improves how it works |

**3 points to say:**

1. Every event lives inside the Sprint.
2. The DoD applies to every story.
3. Not tested means not done.

## 1. A DoD for a backend team

Like a pre-flight checklist: no pilot skips it, even in a hurry.

- Code reviewed, CI green (unit and integration tests).
- The story's acceptance criteria are met.
- Database migrations tried on staging.
- Logs and metrics for the new flow; API docs updated.
- Deployed to staging and checked.

## 2. How does the DoD differ from acceptance criteria?

- **Acceptance criteria**: per story, "cancelling before shipping refunds the order".
- **DoD**: for every story, "tested, reviewed, on staging".
- A story is done only when it meets **both**.

## Follow-up questions

- **Is backlog refinement an event?** No, it's an ongoing activity to clarify and split work.
- **Is the Daily Scrum a status report for the boss?** No; it's for developers to coordinate, and deep discussions happen afterwards.
- **Trap:** "Coded means done; testing is QA's problem." If the DoD includes tests, they are the whole team's work inside the story.
