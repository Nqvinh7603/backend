---
title: "How do you onboard a new developer onto the team?"
level: mid
access: pro
order: 620
subtopic: people
tags: [onboarding, mentoring]
posts: [mentoring-cho-senior-engineer]
related: [mentoring-story-star, giving-critical-feedback-engineer]
quiz:
  question: "How do you measure whether onboarding a new developer succeeded?"
  options:
    - "Time to first PR in production, and their level of autonomy"
    - "Pages of documentation they read in the first week"
    - "Hours spent pairing with their buddy in the first month"
    - "Score on a codebase knowledge quiz at month end"
  answer: 0
  why: "The goal is for the newcomer to deliver value on their own early, so measure time to first PR and autonomy. Documents read say nothing about whether they can do the work."
---

## Short answer

The goal is for the newcomer to **deliver value on their own as early as possible**: a working environment on **day one**, a small PR in production in **week one**, a dedicated **buddy**, and a **30-60-90 day** plan.

```mermaid
flowchart TD
  N["Newcomer joins"] --> B["Fixed buddy, daily 1:1"]
  B --> E["One-command setup"]
  E -->|"over 1 day is a team bug"| F["Fix the setup script"]
  E --> T["Pre-picked small ticket"]
  T --> P["PR reaches production"]
  P --> M["Measure: days to first PR"]
```

**3 points to say:**

1. **App running on day 1**, **a PR in production in week 1**; setup taking over a day is the team's bug.
2. **A fixed buddy** (not the manager), frequent 1:1s in week one, a **30-60-90 day** plan with clear goals.
3. Measure by **time to first PR** and autonomy, not by how many documents they read.

## 1. What's the plan by milestone?

| Milestone | Goal |
|---|---|
| Day 1 | Machine, access, the app running locally with one command (Docker Compose / Testcontainers) |
| Week 1 | A pre-picked small ticket through review, CI and deploy; a 1-hour architecture overview |
| 30 days | Medium tickets alone within one module; on-call shadowing |
| 60 days | A feature spanning several services; starts reviewing PRs |
| 90 days | Owns an area, joins the on-call rotation |

If setup takes more than a day, that's **a team bug** to fix.

## 2. How do you support a newcomer?

- A **buddy** who isn't the manager; short daily 1:1s in week one, then less often.
- The newcomer **fixes the onboarding docs** when they're wrong: learning while improving docs for the next person.
- **Pairing** for the hard parts: deploys, production debugging.

## 3. Sample story (short STAR)

> "When the team took on two new people, setup took three days. I rewrote the bootstrap script with Docker Compose and pre-picked five 'good first issue' tickets. Both had PRs in production on day three, and later onboardings needed only half a day of setup."

## Follow-up questions

- **How do you tell a newcomer is struggling?** Few questions, a first PR that drags on, silence in stand-up; ask proactively instead of waiting.
- **How does onboarding differ for juniors and seniors?** Juniors need structure; seniors need context and decision rights.
- **Trap:** "Have newcomers read docs for the first two weeks." Learning through real work is faster and keeps motivation up.

::::deep[Picking a newcomer's first ticket]
A good first ticket is small (a few hours to a day), has few dependencies, has existing tests to follow, and **goes through the whole pipeline** from code to production. The point isn't the feature's value; it's for the newcomer to touch review, CI, deploy and monitoring once, clearing every access and tooling snag in week one.
::::
