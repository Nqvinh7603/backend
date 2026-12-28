---
title: "How do you onboard a new developer onto the team?"
level: mid
access: pro
order: 620
subtopic: people
tier: extended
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
  wrong:
    - "Finishing the docs does not mean they can do the work. It measures input, not outcome."
    - "Many hours with a buddy can be a sign of dependence rather than of working alone."
    - "A quiz score measures memory of the codebase, not shipping a real change to production."
---

## Short answer

Help the newcomer work on their own early: the app running on day one, a small PR in production in week one, a buddy, and 30-60-90 day milestones.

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

1. One-command setup.
2. A small ticket through the whole process.
3. Measure days to the first PR.

## 1. Day one: the app runs with one command

At 9 a.m. the newcomer clones the repo and runs the setup script. It fails because it needs an environment variable that only the existing team knows about. If setup takes more than a day, that is the team's bug, so fix the script together and the next person won't get stuck.

The buddy should be one fixed person who spends 15 minutes a day asking "where are you stuck?". Newcomers are often reluctant to ask first.

## 2. Week one: a small PR reaches production

Pick the ticket before they arrive, for example fixing an error message. The code is a few lines, but they go through review, CI, deploy and checking the logs afterwards. On the next ticket they only have the business logic to worry about.

## 3. The 30-60-90 day plan and how to measure it

- 30 days: handles small tasks in one module and knows whom to ask.
- 60 days: builds medium features alone and takes part in reviews.
- 90 days: joins the on-call rota and comments on designs.

At the end of each milestone, review it with them and adjust the plan. Two things are worth tracking: days to the first PR in production, and what they still need the buddy for after a month. Ask which docs were wrong or missing too, and fix those right away.

## Follow-up questions

- **What if the team has no time to onboard?** Keep the three cheapest pieces: 15 minutes a day with a buddy, the setup script, and one ticket picked in advance.
- **What do you check when the first PR is late?** Whether it stalled at setup, waiting for review, or because the ticket was too big, then fix that step.
- **Trap:** Assigning a week of reading and counting pages. When the first ticket comes, they still don't know how to run the tests or deploy.
