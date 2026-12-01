---
title: "Tell me about joining a project already in production: how did you get to know the codebase?"
level: junior
access: pro
order: 120
subtopic: new-work
tags: [onboarding, codebase, behavioral]
posts: [mentoring-cho-senior-engineer, uoc-luong-va-chia-viec]
related: [onboarding-new-developer, code-review-purpose-pr-preparation, estimating-feature-work]
quiz:
  question: "Joining a running project, you describe how you learned the codebase. Which order does the page recommend?"
  options:
    - "Read all the code start to finish before changing anything"
    - "Take a big feature right away to learn fastest"
    - "Big picture, run locally, trace one request, fix a small bug"
    - "Read the whole wiki and old docs before running the app"
  answer: 2
  why: "A deliberate order: big picture, run locally, trace one request, then a small bug with a test through review, CI and deploy. Just reading all the code is a weak answer with no order and no result."
---

## Short answer

The interviewer wants **an ordered approach** and **concrete results**, not "I read the code": **the big picture** → **run it locally** → **trace one request** → **fix a small bug** through the whole process → **write down** what you learned.

```mermaid
flowchart TD
  B["Big picture: docs, diagrams"] --> L["Run it locally"]
  L --> R["Trace one request"]
  R --> F["Small bug with a test"]
  F --> P["Full review, CI, deploy"]
  P --> W["Write it down for others"]
```

**3 points to say:**

1. Order: **big picture → run locally → trace one request** (controller → service → repository).
2. The first contribution is **a small bug with a reproducing test**, going through **review, CI, deploy** early.
3. Search 15–30 minutes yourself, then **ask with what you tried**; finish with **a timeline** of when you picked up and delivered work on your own.

## 1. What do you do in the first week?

- **The big picture**: README, design docs, ADRs, the service map; ask "which flow brings in the money?".
- **Run it locally**: get the app, DB and sample data up; note every stumbling block.
- **Trace one representative API**: controller → service → repository, seeing how the team writes transactions, handles errors, maps DTOs, logs.
- **Read recently merged PRs**: you see the review standards and the kind of work the team does.

## 2. How do you make a first contribution without breaking anything?

- Pick up a **small bug or a "good first issue"** with tests.
- Write **a reproducing test** before fixing.
- Go through the **whole process**: branch, PR, CI, review, deploy, check metrics after the deploy.
- The goal of week one is **understanding the process**, not lines of code.

## 3. How do you ask questions effectively?

- Search on your own for 15–30 minutes first; ask with **what you tried** and **your hypothesis**.
- Batch non-urgent questions into one session with a senior.
- Write the answers into shared docs so the next person needn't ask again.

## 4. A model answer

> "When I joined a payments project already in production, on day one I read the design docs and redrew the map of its 6 services to check with a senior whether I had it right. On day two I got the local environment running and fixed the README where an environment variable was missing. Then I traced the create-transaction API from controller to repository to see how the team uses transactions and idempotency keys. By the end of the week I'd picked up a money-rounding bug, written a reproducing test, fixed and deployed it. In week three I took on my first three-day feature."

## Follow-up questions

- **What if there's no documentation?** Read the tests, the DB schema, config files, the module's commit history; draw a diagram and ask a long-timer to confirm it.
- **A very old codebase with no tests?** Write characterization tests (tests recording current behaviour) around the area before touching it.
- **Trap:** "I read all the code before doing anything." Nobody can; the interviewer wants to see you **read with a goal** and create value early.

::::deep[A 30 / 60 / 90-day plan if they ask further]
- **30 days**: run every service you own, fix a few bugs, know the main business flows, the dashboards and how on-call works.
- **60 days**: deliver a medium feature from design to deploy on your own, review other people's PRs in your module.
- **90 days**: propose an improvement backed by numbers (build time, a slow query, an error-prone spot) and lead it to completion.

Answering with a plan like this shows you set measurable goals for yourself rather than waiting to be given work.
::::
