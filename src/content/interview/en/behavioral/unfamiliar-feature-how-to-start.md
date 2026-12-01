---
title: "You are given a feature you do not know how to build yet. How do you handle it?"
level: junior
access: pro
order: 110
subtopic: new-work
tags: [behavioral, learning, spike]
posts: [uoc-luong-va-chia-viec]
related: [estimating-feature-work, ramp-up-on-existing-codebase, deadline-pressure-estimate-communication]
quiz:
  question: "You are given a feature you do not know how to build. What first step does the page recommend?"
  options:
    - "Ask a senior right away how to do it, to save time"
    - "Figure it out quietly and report only when done"
    - "Pick the most popular library and start coding"
    - "Clarify what done means with acceptance criteria and confirm them"
  answer: 3
  why: "Clarify what done means before looking for technology, then do a timeboxed spike. Asking before trying anything and silently sitting on the work are the two extremes interviewers want you to avoid."
---

## Short answer

The interviewer wants to see that you **don't silently sit on the task** and also **don't ask before trying**: **clarify what "done" means** → **a time-boxed spike** → **propose an approach** for an experienced person to review → **break it down and report progress early**.

```mermaid
flowchart TD
  D["Clarify what done means"] --> S["Time-boxed spike"]
  S --> P["Small working prototype"]
  P --> R["Propose, ask for review"]
  R --> C["Split up, report progress"]
  C -->|"off by over 30%"| B["Report now, cut scope"]
```

**3 points to say:**

1. **Clarify "done"** before picking technology: write Given / When / Then acceptance criteria and send them back for confirmation.
2. **A time-boxed spike** (half a day to a day): similar code in the repo first, official docs next, ending in **a working prototype**.
3. Stuck for 30–60 minutes → **ask with what you tried**; for hard-to-reverse decisions, **get a review before coding**.

## 1. Where do you start?

- **Ask what "done" means**: input, output, error cases, who uses it, the real deadline.
- **Rewrite the requirement** as a few acceptance criteria (Given / When / Then) and send it back for confirmation.
- Misunderstanding the requirement costs far more than not knowing the technology.

## 2. How do you research quickly without drifting?

- **Set a timebox**: say half a day to a day for the spike; when time is up, report what you have even if it is unfinished.
- Source order: **similar code in the repo** → **official documentation** → the library's issue tracker → blogs.
- **Build a small prototype** that runs (one test, a fake endpoint) to find where the real difficulty is.

## 3. When do you ask someone?

| Situation | What to do |
|---|---|
| Searched alone for 30–60 minutes, still stuck | Ask, with **what you tried** and **your hypothesis** |
| A hard-to-reverse decision (schema, public API, new library) | Write a short proposal, get it reviewed **before coding** |
| The estimate is off by more than 30% | Say so right away, with options to cut scope |

## 4. Sample answer

> "I was asked to integrate electronic contract signing, which I had never done. On day one I clarified the business flow with the PM and wrote 5 acceptance criteria that I sent back for confirmation. I spent one day on a spike: read the provider's API docs and wrote a test that signed a PDF against their sandbox. That showed me the hard part was the asynchronous callback, so I wrote a one-page proposal on a status table and handling duplicate callbacks for the tech lead to review. I split it into 4 small PRs and reported progress daily at standup. The feature shipped after 8 days, against an estimate of 7 made after the spike."

## Follow-up questions

- **How do you estimate when you know nothing?** Estimate the spike on its own; commit to a number for the rest only after the spike.
- **Trap:** "I'll research until I can do it." It sounds like you will disappear for a week; the interviewer wants to hear a timebox and when you speak up.

::::deep[A one-page proposal template before coding]
1. **Context**: the business problem, acceptance criteria.
2. **Options**: 2–3 approaches, one paragraph each: pros, cons, cost.
3. **Recommendation**: which one, why, remaining risks.
4. **Plan**: small PRs in order, which ones can run in parallel.
5. **Open questions**: what others need to decide.

A page like this takes an hour or two to write but saves a week in the wrong direction, and leaves documentation for whoever comes next.
::::
