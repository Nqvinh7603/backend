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

The goal is for the newcomer to **deliver value on their own as early as possible**: a working environment **on day one**, a small PR in production **in week one**, a fixed **buddy**, and a **30-60-90 day** plan.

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

1. Set up on day one.
2. First PR in production in week one.
3. Measure days to the first PR.

## 1. What's in the first week?

Like welcoming a student who switched schools: a classmate sits next to them and shows the way (the buddy), their books are ready, and they get a small exercise right away to feel they're keeping up.
- **A fixed buddy**, 15 minutes of talk every day.
- **One-command setup** (a script, Docker Compose). Taking more than a day is **the team's bug**: the newcomer fixes the script and notes what got in the way.
- **A pre-picked small ticket** that goes through review, CI and deploy, to learn the whole process.

## 2. What is 30-60-90?

- **30 days**: small tasks in one module, knows whom to ask.
- **60 days**: medium features alone, takes part in reviews.
- **90 days**: joins the on-call rota, contributes to designs.

Review with the newcomer at each milestone and adjust if it's too fast or slow.

## 3. How do you measure success?

- **Days to the first PR** in production.
- **Autonomy**: what are they still asking the buddy after a month?
- Ask the newcomer which docs were wrong or missing, then fix them right away.

## Follow-up questions

- **The newcomer is shy about asking?** The buddy asks "where are you stuck?" daily and makes clear that asking is expected.
- **The team has no time to onboard?** Good onboarding is an investment: newcomers become effective weeks sooner.
- **Trap:** measuring by pages of docs read; reading a lot doesn't mean being able to do the work.
