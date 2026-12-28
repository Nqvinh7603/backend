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
  question: "You are given a feature you do not know how to build. What should you do first?"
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

Ask what "done" means, experiment for a day or two, propose an approach for a senior to review, then split the work and report progress.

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

## 1. Clarify the requirement with acceptance criteria

The ticket only says "Add PDF export". That one line doesn't tell you how long the report is, how long people can wait, or how they get the file. Rewrite it as acceptance criteria in Given/When/Then form and send it back for confirmation:

```text
Given  a report of up to 10,000 rows
When   the user clicks "Export PDF"
Then   the file is emailed within 30 seconds
```

If the answer is "some reports have 200,000 rows", you have just avoided picking the wrong approach.

## 2. Run a timeboxed spike of 1–2 days

A spike is time spent experimenting before the real build, and it needs a deadline (a timebox), usually 1–2 days. The criteria above tell you what to try: take one or two libraries, export exactly 10,000 rows, and see whether 30 seconds is enough.

If time runs out and you're still stuck, ask, and explain what you tried and where it stops. If it works, write half a page: the approach you chose, the ones you dropped and why, the remaining risks. Have a senior read it before you build the real thing.

## 3. Report early when over plan by 30%

You planned 5 days and now it looks like 7, which is 40% over. Past roughly 30%, say so the same day and bring options: ship a direct download this week and add email later, or move the date. You only notice this early if the work is split into pieces of 1–2 days.

## Follow-up questions

- **How long should you be stuck before asking?** For a small obstacle, try for 30–60 minutes, then ask and say what you tried.
- **Nobody on the team knows the technology?** Ask for a longer spike and prepare a simple fallback.
- **Trap:** Picking the most popular library and coding right away. When the real requirement surfaces, you may have to throw the work out.
