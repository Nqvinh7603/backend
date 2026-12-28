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

Scrum has 5 events: the Sprint (one month at most) contains the four in the table. The Definition of Done (DoD) is a set of criteria shared by every story.

| Event | Purpose |
|---|---|
| Sprint Planning | pick the work and the sprint goal |
| Daily Scrum (15 min) | check progress, unblock |
| Sprint Review | demo to stakeholders, gather feedback |
| Retrospective | the team improves how it works |

**3 points to say:**

1. The Sprint is itself an event.
2. The DoD applies to every story.
3. Miss one criterion and it isn't done.

## 1. The events in a two-week Sprint

On Monday morning the team holds Sprint Planning, agrees on the goal "customers can cancel an order" and picks stories. Every day developers adjust the plan at the Daily Scrum. At the end of the second week they collect feedback at the Sprint Review, then hold a Retrospective to choose one thing to fix in how they work.

## 2. A backend team's DoD

The "cancel order" story can be demoed on a dev machine, but it has no tests and nobody has reviewed it. By this list it isn't done:

- Code reviewed, CI green for unit and integration tests.
- The story's acceptance criteria are met.
- Migrations tried on staging.
- Logs and metrics exist for the new flow, API docs are updated.
- Deployed to staging and checked there.

Scrum has no "80% done". A story that misses the DoD goes back to the Product Backlog and earns no points yet.

## 3. Acceptance criteria are per story, the DoD is shared

"Cancelling before shipping refunds the order" is an acceptance criterion and applies only to the cancel story. "Tested and reviewed" is the DoD, and every story has to meet it. A story needs both to be finished.

## Follow-up questions

- **Is backlog refinement an event?** No. It's an ongoing activity to split up stories.
- **Is the Daily Scrum a status report for the boss?** No. Developers use it to coordinate with each other.
- **Trap:** Moving tests to the next sprint while counting the story as done. Velocity looks higher than it is, and the owed tests often never get written.
