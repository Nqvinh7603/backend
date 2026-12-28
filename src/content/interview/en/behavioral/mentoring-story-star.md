---
title: "Tell me about a time you mentored someone. How do you know your mentoring works?"
level: senior
access: pro_only
order: 640
subtopic: people
tier: extended
tags: [mentoring, star, growth]
posts: [mentoring-cho-senior-engineer]
related: [onboarding-new-developer, giving-critical-feedback-engineer, handling-technical-disagreement]
quiz:
  question: "Telling a mentoring story, how do you show the mentoring worked?"
  options:
    - "Count the 1:1 sessions you held with them"
    - "Say they liked you and thanked you"
    - "List the documents you sent them to read"
    - "Measured results: fewer review rounds, handling new work alone"
  answer: 3
  why: "Effective mentoring shows in the mentee's results: fewer review rounds, handling new work alone, and how soon. Number of 1:1s or documents sent only measures effort spent."
  wrong:
    - "The number of 1:1s measures the time you spent, not whether they improved."
    - "Being liked is goodwill, not proof that they work better."
    - "Sending documents is what you did. The interviewer wants to know what the other person could do afterwards."
---

## Short answer

Use STAR and end with what the person could do on their own, and after how long. Good signs are fewer review rounds and starting to help others.

```mermaid
flowchart TD
  S["Junior: 4–5 review rounds"] --> P["Pair twice a week"]
  P --> G["Gradually harder tasks"]
  G --> D["Short design note first"]
  D --> R["3 months: 1–2 rounds"]
```

**3 points to say:**

1. Measure the mentee's results.
2. Make tasks harder step by step.
3. Ask guiding questions instead of doing it for them.

## 1. A STAR outline for a mentoring story

This is a template, so replace it with your own story and numbers:

- Situation: a new junior whose PRs each took 4–5 review rounds.
- Task: you were asked to mentor them for 3 months.
- Action: pair twice a week, give gradually harder tasks, and have them write a half-page design for comments before each one.
- Result: down to 1–2 review rounds, one small feature delivered entirely on their own, and they began guiding the next newcomer.

Go deepest on the Action part, because that is what you did.

## 2. Comment on the half-page design

A PR that comes back five times often started in the wrong direction. Changing course on half a page of design is much cheaper than reworking the PR. When they get stuck, ask "where do you think the bug is?" before giving a hint. Hand over the answer and they will need you again next time.

## 3. Measure mentoring by review rounds and independent work

Note the number of review rounds at the start so you have a baseline. Then go over it together each month: review rounds, time spent on similar tasks, new kinds of work they handled alone. Review rounds aren't enough by themselves, since they also drop when the tasks get easier.

## Follow-up questions

- **What if the mentee isn't improving?** Find out why and change your approach. If that fails, talk to the manager.
- **How do you mentor several people at once?** Write shared docs and have them ask each other first.
- **Trap:** Offering the number of 1:1s and documents sent as proof. The interviewer will just ask "and what could they do afterwards?".
