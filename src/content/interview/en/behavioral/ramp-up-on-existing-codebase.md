---
title: "Tell me about joining a project already in production: how did you get to know the codebase?"
level: junior
access: free
order: 120
subtopic: new-work
tags: [onboarding, codebase, behavioral]
posts: [mentoring-cho-senior-engineer, uoc-luong-va-chia-viec]
related: [onboarding-new-developer, code-review-purpose-pr-preparation, estimating-feature-work]
quiz:
  question: "Joining a running project, you describe how you learned the codebase. Which order works best?"
  options:
    - "Read all the code start to finish before changing anything"
    - "Take a big feature right away to learn fastest"
    - "Big picture, run locally, trace one request, fix a small bug"
    - "Read the whole wiki and old docs before running the app"
  answer: 2
  why: "A deliberate order: big picture, run locally, trace one request, then a small bug with a test through review, CI and deploy. Just reading all the code is a weak answer with no order and no result."
  wrong:
    - "Nobody can read a large codebase in full, and reading without running does not stick. The answer shows no result either."
    - "A big feature before you know the system risks breaking things and stalling. A small bug gives faster feedback."
    - "Old docs are often out of date against the code. Running the app and tracing a request shows the real system."
---

## Short answer

Tell it in the order you did it, with results: look at the diagram, run it locally, trace one request, fix a small bug, write things down for the next person.

```mermaid
flowchart TD
  B["Big picture: docs, diagrams"] --> L["Run it locally"]
  L --> R["Trace one request"]
  R --> F["Small bug with a test"]
  F --> P["Full review, CI, deploy"]
  P --> W["Write it down for others"]
```

**3 points to say:**

1. Don't read all the code.
2. Trace one real request.
3. A small bug through the whole process.

## 1. Get the system diagram and run locally

You clone the repo, follow the README, and the app still exits because of an environment variable nobody wrote down. Note the error and how you got past it; the next newcomer will hit the same one.

Before running anything, ask for the system diagram: which services, which DBs, who owns what.

## 2. Trace one request with a debugger

Put a breakpoint in the controller that receives "place order" and step through the service down to the DB, watching the logs as you go.

When it's unclear what the code should return, read the tests. When something looks odd, `git blame` leads you to the commit and the reason. Still stuck after 30 minutes? Ask, and say what you tried.

## 3. Take a small bug fix to production

Pick a small one, write a test for it, and take it through review, CI and deploy. The bug is minor, but it shows you who approves PRs, what CI checks and how code reaches production.

## 4. A sample answer: ramping up on an existing codebase

Put in your own work and numbers:

> "I joined a live payments project. In week one I ran it locally and traced the order-creation flow with a debugger. On day 4 I fixed a money-rounding bug with a test, and the PR reached production on day 6. I rewrote the setup guide, which cut the next newcomer's setup from 2 days to half a day."

## Follow-up questions

- **No documentation at all?** Draw your own diagram while tracing, then ask someone who knows the system to check it.
- **You spot ugly code in week one?** Write it down for now. A big refactor before you know why it's like that tends to break things.
- **Trap:** Saying you read the code from start to finish. The interviewer still doesn't know what you got done.
