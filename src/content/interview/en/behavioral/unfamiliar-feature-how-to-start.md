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
  wrong:
    - "Asking before any research of your own costs the senior time and shows you did not try to frame the problem."
    - "Working in silence means nobody notices a wrong turn until the end reveals it missed the requirement."
    - "Without knowing what done means you cannot tell which library fits. Picking by popularity solves before understanding."
---

## Short answer

Don't **silently sit on it**, and don't **ask before trying**: **clarify what "done" means**, run a **timeboxed spike**, **propose an approach** for someone experienced to review, then **split it up and report progress early**.

```mermaid
flowchart TD
  D["Clarify what done means"] --> S["Time-boxed spike"]
  S --> P["Small working prototype"]
  P --> R["Propose, ask for review"]
  R --> C["Split up, report progress"]
  C -->|"off by over 30%"| B["Report now, cut scope"]
```

**3 points to say:**

1. Clarify "done" first.
2. Experiment within a time limit.
3. Off plan: say so early.

## 1. How do you clarify "done"?

Like agreeing to cook a dish you've never made: first ask "how many people, any allergies, what time", then look for a recipe.

Write **acceptance criteria** as Given/When/Then and send them back for confirmation: "Export the report as PDF, up to 10,000 rows, within 30 seconds, sent by email."

## 2. How do you spike and propose?

- **A timeboxed spike** of 1–2 days: read docs, try 1–2 libraries, build a small working prototype.
- Still stuck when time's up: ask, with **what you tried and where you're stuck**.
- Write **a short proposal**: the approach, the alternatives you rejected and why, the risks. Get a senior to review before building it for real.

## 3. And while building?

- Split into 1–2 day tasks and report progress at stand-up.
- If you drift more than about 30% from plan: say so immediately and propose cutting scope or moving the date.

## Follow-up questions

- **When is the right time to ask?** After a time-limited attempt (e.g. 30–60 minutes), noting what you tried.
- **Nobody knows the technology?** A longer spike, plus a simple fallback option in the proposal.
- **Trap:** grabbing the most popular library and coding straight away, without asking what "done" means.
