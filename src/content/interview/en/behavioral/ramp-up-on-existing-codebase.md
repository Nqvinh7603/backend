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
  question: "Joining a running project, you describe how you learned the codebase. Which order does the page recommend?"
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

The interviewer wants **an ordered approach** and **concrete results**, not "I read the code": **the big picture**, **run it locally**, **trace one request**, **fix a small bug**, then **write it down** for the next person.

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

## 1. In what order?

Like arriving in a new city: look at the map first, ride one bus route end to end, then explore the side streets on your own.
1. **Big picture**: the system diagram, services, DBs, who owns what.
2. **Run it locally**: note whatever gets in the way.
3. **Trace one request**, e.g. "place order": from controller through service to DB, with a debugger and logs.
4. **A small bug with a test**, through review, CI and deploy.

## 2. A sample story?

"I joined a live payments project. In week one I ran it locally and traced the order-creation flow with a debugger. On day 4 I fixed a money-rounding bug with a test, and the PR reached production on day 6. I rewrote the setup guide, cutting the next newcomer's setup from 2 days to half a day."

## 3. What makes you learn fast?

- Read the **tests** to understand expected behaviour.
- `git log` and `git blame` to see why code ended up this way.
- Ask the right person, after trying for 30 minutes and noting what you tried.

## Follow-up questions

- **No documentation at all?** Draw your own diagram while tracing, and have an old hand review it for 15 minutes.
- **You spot ugly code in week one?** Note it; no big refactor before you understand why it's like that.
- **Trap:** "I read the entire codebase from start to finish"; no order and no result.
